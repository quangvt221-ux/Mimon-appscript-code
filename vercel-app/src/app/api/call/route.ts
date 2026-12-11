import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { loadGameCatalog } from '@/lib/google-sheets';

export const runtime = 'nodejs';

const GAME_TZ = 'Asia/Ho_Chi_Minh';
function localDayBounds(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: GAME_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0);
  const start = Date.UTC(get('year'), get('month') - 1, get('day')) - 7 * 60 * 60 * 1000;
  return { start: new Date(start).toISOString(), end: new Date(start + 86400_000).toISOString() };
}

function growStats(base: Record<string, any>, level: number, growCfg: Record<string, number>) {
  const growth = Number(base.grow || 0) * Math.max(0, level - 1);
  const up = (value: number, flat: number, group: string) => growCfg[group] > 0 ? value * (1 + growCfg[group] * growth) : value + flat * growth;
  return { hp: Math.round(up(Number(base.hp || 0), 10, 'hp')), atk: up(Number(base.atk || 0), .6, 'off'),
    def: up(Number(base.def || 0), .6, 'off'), satk: up(Number(base.satk ?? base.atk ?? 0), .6, 'off'),
    sdef: up(Number(base.sdef ?? base.def ?? 0), .6, 'off'), spe: up(Number(base.spe || 0), .2, 'spe'), crit: Number(base.crit ?? 5) };
}

function dungeonCoins(cfg: Record<string, number>, cleared: number, kills: number) {
  let total = 0;
  for (let floor = 1; floor <= cleared; floor++) total += cfg.coinFloor * (1 + .08 * (floor - 1));
  return Math.round(total + kills * cfg.coinKill);
}

export async function POST(request: NextRequest) {
  try {
    const { fn, args = [] } = await request.json();
    if (!['bootstrap', 'dungeonInfo', 'dungeonStart', 'dungeonFinish'].includes(fn)) {
      return NextResponse.json({ success: false, message: `Chức năng “${String(fn)}” chưa được chuyển sang máy chủ Vercel.` }, { status: 501 });
    }

    const token = request.cookies.get('minimon_session')?.value || '';
    if (!token) return NextResponse.json({ success: false, code: 'SESSION', message: 'Phiên đăng nhập đã hết hạn.' });
    const db = supabaseAdmin();
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const { data: session } = await db.from('player_sessions').select('player_id,expires_at').eq('token_hash', tokenHash).maybeSingle();
    if (!session || new Date(session.expires_at).getTime() <= Date.now()) return NextResponse.json({ success: false, code: 'SESSION', message: 'Phiên đăng nhập đã hết hạn.' });
    if (fn.startsWith('dungeon')) {
      const now = new Date();
      const day = localDayBounds(now);
      const [catalog, { data: player, error: playerError }, { data: runs, error: runsError }, { data: endedToday, error: endedError }, { data: allRuns, error: allRunsError }] = await Promise.all([
        loadGameCatalog(),
        db.from('players').select('id,display_name,gold').eq('id', session.player_id).single(),
        db.from('dungeon_runs').select('run_id,instance_id,started_at,ended_at,status,floor,kills,coins').eq('player_id', session.player_id)
          .gte('started_at', day.start).lt('started_at', day.end),
        db.from('dungeon_runs').select('coins').eq('player_id', session.player_id).gte('ended_at', day.start).lt('ended_at', day.end),
        db.from('dungeon_runs').select('floor').eq('player_id', session.player_id),
      ]);
      if (playerError || !player) throw new Error(playerError?.message || 'Không tìm thấy người chơi.');
      if (runsError || endedError || allRunsError) throw new Error(runsError?.message || endedError?.message || allRunsError?.message || 'Không đọc được lịch sử Dungeon.');
      const cfg = catalog.dungeonCfg;
      const todayRuns = runs || [];
      const perMinimon = new Map<string, number>();
      todayRuns.forEach((run) => perMinimon.set(run.instance_id, (perMinimon.get(run.instance_id) || 0) + 1));
      const usedIids = [...perMinimon].filter(([, count]) => count >= cfg?.dailyMinimonLimit).map(([id]) => id);
      const todayCoins = (endedToday || []).reduce((sum, run) => sum + Number(run.coins || 0), 0);
      const best = Math.max(0, ...(allRuns || []).map((run) => Number(run.floor || 0)));

      if (fn === 'dungeonInfo') return NextResponse.json({ success: true, on: cfg.on, cfg, best, todayCoins, dayCap: cfg.dayCap,
        todayRuns: todayRuns.length, dailyRunLimit: cfg.dailyRunLimit, usedIids, serverNow: Date.now() });

      if (fn === 'dungeonStart') {
        if (!cfg.on) throw new Error('Dungeon đang tắt.');
        if (todayRuns.length >= cfg.dailyRunLimit) throw new Error(`Bạn đã dùng hết ${cfg.dailyRunLimit} lượt Dungeon hôm nay.`);
        const instanceId = String(args[1] || '');
        if (usedIids.includes(instanceId)) throw new Error('Minimon này đã tham gia Dungeon hôm nay.');
        const [{ data: mon, error: monError }, { data: catalogRows, error: catalogError }] = await Promise.all([
          db.from('player_minimon').select('*').eq('player_id', session.player_id).eq('instance_id', instanceId).maybeSingle(),
          db.from('player_minimon').select('instance_id,minimon_id,level,experience,nickname,state').eq('player_id', session.player_id),
        ]);
        if (monError || catalogError) throw new Error(monError?.message || catalogError?.message || 'Không đọc được Minimon.');
        if (!mon) throw new Error('Minimon không có trong kho của bạn.');
        const species = new Map<string, Record<string, any>>((catalog.minimon || []).map((item: Record<string, any>) => [String(item.id), item]));
        const sp: Record<string, any> = species.get(mon.minimon_id) || {};
        const state = mon.state || {};
        const base = { hp: state.hp ?? sp.hp_base, atk: state.atk ?? sp.atk_base, def: state.def ?? sp.def_base,
          satk: state.satk ?? sp.satk_base, sdef: state.sdef ?? sp.sdef_base, spe: state.spe ?? sp.spe_base,
          crit: state.crit ?? sp.crit_base, grow: state.grow ?? sp.grow };
        const stats: Record<string, number> = growStats(base, Number(mon.level || 1), cfg.grow || {});
        const held = (catalog.items || []).find((item: Record<string, any>) => item.id === state.holdItem && item.hold?.k === 'stat')?.hold;
        if (held && stats[held.stat] !== undefined) stats[held.stat] *= 1 + Number(held.pct || 0) / 100;
        const restUntil = Date.parse(state.restUntil || '');
        const restMultiplier = restUntil > now.getTime() ? (Number(state.restSev || 1) >= 2 ? .25 : .5) : 1;
        const unit = { iid: instanceId, sid: mon.minimon_id, name: mon.nickname || sp.ten || instanceId, level: mon.level,
          he: sp.he || '', he2: sp.he2 || '', hp: Math.max(1, Math.round(stats.hp * restMultiplier)),
          atk: Math.max(1, Math.round(stats.atk * restMultiplier)), satk: Math.max(1, Math.round(stats.satk * restMultiplier)),
          def: Math.max(0, Math.round(stats.def * restMultiplier)), sdef: Math.max(0, Math.round(stats.sdef * restMultiplier)),
          spe: Math.max(1, Math.round(stats.spe)), crit: stats.crit, moves: [state.move1, state.move2].filter(Boolean) };
        await db.from('dungeon_runs').update({ status: 'Abandoned', ended_at: now.toISOString() }).eq('player_id', session.player_id).eq('status', 'Active');
        const { data: created, error: createError } = await db.from('dungeon_runs').insert({ player_id: session.player_id,
          instance_id: instanceId, started_at: now.toISOString(), status: 'Active' }).select('run_id').single();
        if (createError || !created) throw new Error(createError?.message || 'Không tạo được lượt Dungeon.');
        return NextResponse.json({ success: true, runId: created.run_id, seed: crypto.randomUUID(), unit, cfg, best, todayCoins,
          todayRuns: todayRuns.length + 1, dailyRunLimit: cfg.dailyRunLimit, usedIids: [...usedIids, instanceId], serverNow: now.getTime() });
      }

      const runId = String(args[1] || '');
      const { data: activeRun, error: runError } = await db.from('dungeon_runs').select('*').eq('player_id', session.player_id)
        .eq('run_id', runId).eq('status', 'Active').maybeSingle();
      if (runError || !activeRun) throw new Error(runError?.message || 'Ván Dungeon này đã kết thúc hoặc không tồn tại.');
      const elapsedSeconds = Math.max(0, (now.getTime() - new Date(activeRun.started_at).getTime()) / 1000);
      let floor = Math.min(cfg.maxFloor, Math.max(1, Math.round(Number(args[2]) || 1)));
      let kills = Math.max(0, Math.round(Number(args[3]) || 0));
      let capped = false;
      const timeFloor = 1 + Math.floor(elapsedSeconds / cfg.minFloorSec);
      if (floor > timeFloor) { floor = timeFloor; capped = true; }
      if (kills > floor * 9) { kills = floor * 9; capped = true; }
      const dead = String(args[4]) === 'dead';
      const cleared = Math.max(0, floor - 1);
      const rawCoins = dungeonCoins(cfg, cleared, kills);
      let coins = Math.round(rawCoins * (dead ? cfg.deathKeep : 1));
      const available = Math.max(0, cfg.dayCap - todayCoins);
      const dayLimited = coins > available;
      coins = Math.min(coins, available);
      const newGold = Number(player.gold || 0) + coins;
      const { error: updateRunError } = await db.from('dungeon_runs').update({ status: dead ? 'Dead' : 'Quit', ended_at: now.toISOString(), floor, kills, coins })
        .eq('player_id', session.player_id).eq('run_id', runId).eq('status', 'Active');
      if (updateRunError) throw new Error(updateRunError.message);
      const { error: goldError } = await db.from('players').update({ gold: newGold }).eq('id', session.player_id);
      if (goldError) throw new Error(goldError.message);
      const newBest = Math.max(best, floor);
      return NextResponse.json({ success: true, coins, rawCoins, floor, kills, dead, cleared, newGold, best: newBest,
        newBest: floor > best, todayCoins: todayCoins + coins, dayCap: cfg.dayCap, dayLimited, capped, serverNow: now.getTime() });
    }
    const [{ data: player }, catalog, { data: owned, error: ownedError }, { data: items }] = await Promise.all([
      db.from('players').select('id,player_id,display_name,gold,created_at').eq('id', session.player_id).single(),
      loadGameCatalog(),
      db.from('player_minimon').select('*').eq('player_id', session.player_id).order('acquired_at'),
      db.from('player_items').select('item_id,quantity').eq('player_id', session.player_id),
    ]);
    if (!player) throw new Error('Không tìm thấy người chơi.');
    if (ownedError) throw new Error(ownedError.message);

    const species = new Map<string, Record<string, any>>((catalog.minimon || []).map((mon: Record<string, any>) => [String(mon.id), mon]));
    const inventory = (owned || []).map((entry) => {
      const mon = species.get(entry.minimon_id) || {};
      const state = entry.state || {};
      return { instanceId: entry.instance_id, playerId: player.id, minimonId: entry.minimon_id, level: entry.level, exp: entry.experience, nickname: entry.nickname,
        hp: state.hp ?? mon.hp_base, atk: state.atk ?? mon.atk_base, def: state.def ?? mon.def_base,
        satk: state.satk ?? mon.satk_base, sdef: state.sdef ?? mon.sdef_base, spe: state.spe ?? mon.spe_base,
        crit: state.crit ?? mon.crit_base, move1: state.move1 || '', move2: state.move2 || '', grow: state.grow || '', evoLev: state.evoLev || 0,
        iv: state.iv || '', ability: state.ability || '', dan: state.dan || '', restUntil: 0 };
    });
    const team = inventory.slice(0, 3).map((mon) => mon.instanceId);
    return NextResponse.json({ success: true, player: { id: player.id, ten: player.display_name, vang: player.gold, admin: false },
      minimon: catalog.minimon || [], moves: catalog.moves || [], typeChart: catalog.typeChart || {}, stages: catalog.stages || [],
      inventory, team, items: catalog.items || [], myItems: Object.fromEntries((items || []).map((row) => [row.item_id, row.quantity])),
      evolutions: catalog.evolutions || [], movePool: catalog.movePool || {},
      serverNow: Date.now(), assets: catalog.assets || {}, assetDuo: catalog.assetDuo || [], assetCfg: catalog.assetCfg || {},
      typeIcons: catalog.typeIcons || null, abilities: catalog.abilities || [], weather: catalog.weather || null,
      cfg: { maxLevel: 50, startLevel: 5 } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi máy chủ.';
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
