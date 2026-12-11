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

async function changeGold(db: ReturnType<typeof supabaseAdmin>, playerId: string, delta: number, reason: string) {
  const { data: player, error: readError } = await db.from('players').select('gold').eq('id', playerId).single();
  if (readError || !player) throw new Error(readError?.message || 'Không tìm thấy người chơi.');
  const gold = Number(player.gold || 0) + delta;
  if (gold < 0) throw new Error('Không đủ vàng.');
  const { error: updateError } = await db.from('players').update({ gold }).eq('id', playerId);
  if (updateError) throw new Error(updateError.message);
  if (delta) {
    const { error: logError } = await db.from('player_gold_log').insert({ player_id: playerId, delta, balance: gold, reason: reason.slice(0, 60) });
    if (logError) console.error('Không ghi được lịch sử vàng:', logError.message);
  }
  return gold;
}

async function setItemCount(db: ReturnType<typeof supabaseAdmin>, playerId: string, itemId: string, quantity: number) {
  if (quantity <= 0) {
    const { error } = await db.from('player_items').delete().eq('player_id', playerId).eq('item_id', itemId);
    if (error) throw new Error(error.message);
    return;
  }
  const { error } = await db.from('player_items').upsert({ player_id: playerId, item_id: itemId, quantity }, { onConflict: 'player_id,item_id' });
  if (error) throw new Error(error.message);
}

function mapInventory(owned: any[], playerId: string, catalog: Record<string, any>) {
  const species = new Map<string, Record<string, any>>((catalog.minimon || []).map((mon: Record<string, any>) => [String(mon.id), mon]));
  return owned.map((entry) => {
    const mon = species.get(entry.minimon_id) || {};
    const state = entry.state || {};
    return { instanceId: entry.instance_id, playerId, minimonId: entry.minimon_id, level: entry.level, exp: entry.experience, nickname: entry.nickname,
      hp: state.hp ?? mon.hp_base, atk: state.atk ?? mon.atk_base, def: state.def ?? mon.def_base,
      satk: state.satk ?? mon.satk_base, sdef: state.sdef ?? mon.sdef_base, spe: state.spe ?? mon.spe_base,
      crit: state.crit ?? mon.crit_base, move1: state.move1 || mon.move1 || '', move2: state.move2 || mon.move2 || '',
      grow: state.grow ?? mon.grow ?? '', evoLev: state.evoLev || mon.evoLev || 0, iv: state.iv || '', holdItem: state.holdItem || '',
      ability: state.ability || '', dan: state.dan || '', restUntil: state.restUntil || 0, restSev: state.restSev || 1,
      curHp: state.curHp ?? null, curHpAt: state.curHpAt || 0, curPp1: state.curPp1 ?? null, curPp2: state.curPp2 ?? null,
      curPpAt: state.curPpAt || 0, learned: state.learned || '', trainBuff: state.trainBuff || '' };
  });
}

const STAT_KEYS = ['hp', 'atk', 'def', 'satk', 'sdef', 'spe', 'crit'];
const STAT_COLUMNS: Record<string, string> = { hp: 'hp', atk: 'atk', def: 'def', satk: 'satk', sdef: 'sdef', spe: 'spe', crit: 'crit' };
function parseDan(raw: unknown) {
  const values: Record<string, number> = Object.fromEntries(STAT_KEYS.map((key) => [key, 0]));
  String(raw || '').split(',').forEach((part) => { const match = /^\s*(\w+)\s*:\s*(\d+)\s*$/.exec(part); if (match && values[match[1]] !== undefined) values[match[1]] = Number(match[2]); });
  return values;
}
function formatDan(dan: Record<string, number>) {
  return STAT_KEYS.filter((key) => dan[key] > 0).map((key) => `${key}:${dan[key]}`).join(',');
}
function randomPair(excluded: string[] = []) {
  return STAT_KEYS.filter((key) => !excluded.includes(key)).sort(() => Math.random() - .5).slice(0, 2);
}
function applyIv(value: number, key: string, direction: 1 | -1) {
  return key === 'crit' ? value + 10 * direction : direction > 0 ? value * 1.2 : value / 1.2;
}
function abilityAllowed(rule: string, mon: Record<string, any>) {
  if (!rule) return true;
  return rule.split('|').every((part) => {
    const [key, raw = ''] = part.split(':');
    const allowed = raw.split(';').map((value) => value.trim().toLowerCase()).filter(Boolean);
    const id = String(mon.id || '').toLowerCase();
    const hasType = [mon.he, mon.he2].filter(Boolean).some((type) => allowed.includes(String(type).toLowerCase()));
    if (key.trim().toUpperCase() === 'OA') return allowed.includes(id);
    if (key.trim().toUpperCase() === 'BAN') return !allowed.includes(id);
    if (key.trim().toUpperCase() === 'OAT') return hasType;
    if (key.trim().toUpperCase() === 'BANT') return !hasType;
    return true;
  });
}
function swappedIvState(state: Record<string, any>, mon: Record<string, any>, training: Record<string, any>, nextPair: string[]) {
  const oldPair = String(state.iv || '').split(',').filter(Boolean);
  if (oldPair.length !== 2) throw new Error('Minimon này chưa có đặc tính để đổi.');
  const dan = parseDan(state.dan);
  const updated = { ...state };
  STAT_KEYS.forEach((key) => {
    const base = Number(mon[`${key}_base`] || 0);
    const step = base > 0 ? Math.max(1, Math.ceil(base * training.danPct / 100 - 1e-9)) : 0;
    const danBonus = dan[key] * step;
    let value = Number(state[key] ?? base) - danBonus;
    oldPair.forEach((oldKey) => { if (key === oldKey) value = applyIv(value, key, -1); });
    nextPair.forEach((newKey) => { if (key === newKey) value = applyIv(value, key, 1); });
    value += danBonus;
    updated[key] = key === 'hp' ? Math.round(value) : Math.round(value * 1e6) / 1e6;
  });
  updated.iv = nextPair.join(',');
  return updated;
}

export async function POST(request: NextRequest) {
  try {
    const { fn, args = [] } = await request.json();
    if (!['bootstrap', 'dungeonInfo', 'dungeonStart', 'dungeonFinish', 'saveTeam', 'goldLog', 'renameMinimon', 'releaseMinimon', 'buyMinimon', 'buyItem', 'expandInventory', 'holdSet', 'learnMove', 'changeIv', 'useConsumable', 'evolve', 'gachaStatus', 'gachaRoll'].includes(fn)) {
      return NextResponse.json({ success: false, message: `Chức năng “${String(fn)}” chưa được chuyển sang máy chủ Vercel.` }, { status: 501 });
    }

    const token = request.cookies.get('minimon_session')?.value || '';
    if (!token) return NextResponse.json({ success: false, code: 'SESSION', message: 'Phiên đăng nhập đã hết hạn.' });
    const db = supabaseAdmin();
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const { data: session } = await db.from('player_sessions').select('player_id,expires_at').eq('token_hash', tokenHash).maybeSingle();
    if (!session || new Date(session.expires_at).getTime() <= Date.now()) return NextResponse.json({ success: false, code: 'SESSION', message: 'Phiên đăng nhập đã hết hạn.' });
    if (fn === 'saveTeam') {
      const ids = Array.isArray(args[1]) ? args[1].map(String) : [];
      if (!ids.length || ids.length > 3) throw new Error('Đội hình cần 1 đến 3 Minimon.');
      if (new Set(ids).size !== ids.length) throw new Error('Đội hình bị trùng Minimon.');
      const { data: owned, error: ownedError } = await db.from('player_minimon').select('instance_id').eq('player_id', session.player_id).in('instance_id', ids);
      if (ownedError) throw new Error(ownedError.message);
      if ((owned || []).length !== ids.length) throw new Error('Có Minimon không thuộc kho của bạn.');
      const { error: clearError } = await db.from('player_team').delete().eq('player_id', session.player_id);
      if (clearError) throw new Error(clearError.message);
      const { error: saveError } = await db.from('player_team').insert(ids.map((instance_id: string, index: number) => ({ player_id: session.player_id, instance_id, slot: index + 1 })));
      if (saveError) throw new Error(saveError.message);
      return NextResponse.json({ success: true, team: ids });
    }
    if (fn === 'gachaStatus' || fn === 'gachaRoll') {
      const catalog = await loadGameCatalog(), cfg = catalog.gachaCfg || { level: 3, zeroWeight: 500, power: 1, ticketId: 'GachaTicket' };
      const ticket = (catalog.items || []).find((item: Record<string, any>) => String(item.id).toLowerCase() === String(cfg.ticketId).toLowerCase());
      if (!ticket) throw new Error(`Chưa có vật phẩm "${cfg.ticketId}" trong sheet Item.`);
      const { data: ticketRow, error: ticketError } = await db.from('player_items').select('quantity').eq('player_id', session.player_id).eq('item_id', ticket.id).maybeSingle();
      if (ticketError) throw new Error(ticketError.message);
      const pool = (catalog.minimon || []).filter((mon: Record<string, any>) => String(mon.doHiem || '').toLowerCase() === 'common')
        .map((mon: Record<string, any>) => ({ mon, w: Number(mon.gia) > 0 ? Number(mon.gia) : cfg.zeroWeight, q: 1 / Math.pow(Number(mon.gia) > 0 ? Number(mon.gia) : cfg.zeroWeight, cfg.power) }))
        .filter((entry: Record<string, any>) => Number.isFinite(entry.q) && entry.q > 0);
      const weightTotal = pool.reduce((sum: number, entry: Record<string, any>) => sum + entry.q, 0);
      const rates = pool.map((entry: Record<string, any>) => ({ id: entry.mon.id, w: entry.w, p: entry.q / weightTotal }));
      const tickets = Number(ticketRow?.quantity || 0);
      if (fn === 'gachaStatus') return NextResponse.json({ success: true, ticketId: ticket.id, tickets, level: cfg.level, pool: rates, serverNow: Date.now() });
      if (!pool.length || !weightTotal) throw new Error('Pool gacha đang trống.');
      const requestId = String(args[1] || '');
      if (!/^[A-Za-z0-9_-]{1,80}$/.test(requestId)) throw new Error('Mã lượt quay không hợp lệ.');
      let random = Math.random(), picked = pool[pool.length - 1];
      for (const candidate of pool) { random -= candidate.q / weightTotal; if (random < 0) { picked = candidate; break; } }
      const mon = picked.mon as Record<string, any>, chance = picked.q / weightTotal;
      const iv = randomPair();
      const base: Record<string, number> = { hp: mon.hp_base, atk: mon.atk_base, def: mon.def_base, satk: mon.satk_base, sdef: mon.sdef_base, spe: mon.spe_base, crit: mon.crit_base };
      iv.forEach((key) => { base[key] = key === 'crit' ? base[key] + 10 : Math.round(base[key] * 1.2 * 10) / 10; });
      base.hp = Math.round(base.hp);
      const abilities = (catalog.abilities || []).filter((ability: Record<string, any>) => ability.weight > 0 && abilityAllowed(ability.rule, mon));
      const abilityWeight = abilities.reduce((sum: number, ability: Record<string, any>) => sum + Number(ability.weight), 0);
      let abilityId = '';
      if (abilityWeight > 0) {
        let roll = Math.random() * abilityWeight;
        for (const ability of abilities) { roll -= Number(ability.weight); if (roll < 0) { abilityId = ability.id; break; } }
        if (!abilityId) abilityId = abilities[abilities.length - 1].id;
      }
      const instanceId = crypto.randomUUID(), level = Number(cfg.level || 3);
      const instance = { instanceId, playerId: session.player_id, minimonId: mon.id, level, exp: 0, nickname: mon.ten,
        hp: base.hp, atk: base.atk, def: base.def, satk: base.satk, sdef: base.sdef, spe: base.spe, crit: base.crit,
        grow: mon.grow, evoLev: mon.evoLev, move1: mon.move1, move2: mon.move2, holdItem: '', iv: iv.join(','), ability: abilityId };
      const state = { hp: base.hp, atk: base.atk, def: base.def, satk: base.satk, sdef: base.sdef, spe: base.spe, crit: base.crit,
        grow: mon.grow, evoLev: mon.evoLev, move1: mon.move1, move2: mon.move2, holdItem: '', iv: iv.join(','), ability: abilityId };
      const response = { success: true, instance, chance, w: picked.w, ability: abilityId };
      const { data: result, error: rollError } = await db.rpc('gacha_roll_once', { p_player_id: session.player_id, p_request_id: requestId,
        p_ticket_id: ticket.id, p_instance_id: instanceId, p_minimon_id: mon.id, p_level: level, p_state: state, p_nickname: mon.ten, p_response: response });
      if (rollError || !result) throw new Error(rollError?.message || 'Không quay được.');
      return NextResponse.json(result);
    }
    if (fn === 'goldLog') {
      const [{ data: player, error: playerError }, { data: log, error: logError }] = await Promise.all([
        db.from('players').select('gold').eq('id', session.player_id).single(),
        db.from('player_gold_log').select('created_at,delta,balance,reason').eq('player_id', session.player_id).order('created_at', { ascending: false }).limit(50),
      ]);
      if (playerError || logError) throw new Error(playerError?.message || logError?.message);
      return NextResponse.json({ success: true, gold: player.gold, serverNow: Date.now(), log: (log || []).map((row) => ({ t: new Date(row.created_at).getTime(), d: row.delta, b: row.balance, r: row.reason })) });
    }
    if (fn === 'renameMinimon') {
      const instanceId = String(args[1] || ''), nickname = String(args[2] || '');
      if (/\s/.test(nickname)) throw new Error('Biệt danh không được có khoảng trắng.');
      if (Array.from(nickname).length > 10) throw new Error('Biệt danh tối đa 10 ký tự.');
      if (/^[=+\-@]/.test(nickname) || /[<>&"'`\\]/.test(nickname)) throw new Error('Biệt danh chứa ký tự không hợp lệ.');
      const { data, error } = await db.from('player_minimon').update({ nickname: nickname || null }).eq('player_id', session.player_id).eq('instance_id', instanceId).select('instance_id').maybeSingle();
      if (error || !data) throw new Error(error?.message || 'Không tìm thấy Minimon này.');
      return NextResponse.json({ success: true, nickname, message: nickname ? `Đã đặt biệt danh "${nickname}".` : 'Đã xoá biệt danh.' });
    }
    if (fn === 'learnMove') {
      const instanceId = String(args[1] || ''), moveId = String(args[2] || ''), slot = Math.floor(Number(args[3]));
      if (slot !== 1 && slot !== 2) throw new Error('Ô chiêu không hợp lệ.');
      const catalog = await loadGameCatalog();
      const { data: entry, error } = await db.from('player_minimon').select('*').eq('player_id', session.player_id).eq('instance_id', instanceId).maybeSingle();
      if (error || !entry) throw new Error(error?.message || 'Không tìm thấy Minimon trong kho.');
      const state = entry.state || {}, species = (catalog.minimon || []).find((mon: Record<string, any>) => mon.id === entry.minimon_id);
      const move = (catalog.moves || []).find((item: Record<string, any>) => item.id === moveId);
      if (!species || !move) throw new Error('Không tìm thấy Minimon hoặc chiêu thức trong catalog.');
      const currentMoves = [state.move1 || species.move1, state.move2 || species.move2];
      if (currentMoves.includes(moveId)) throw new Error('Minimon đang dùng chiêu này rồi.');
      const freeMoves = new Set<string>();
      let currentSpeciesId = entry.minimon_id;
      for (let step = 0; currentSpeciesId && step < 10; step++) {
        const previous = (catalog.minimon || []).find((mon: Record<string, any>) => mon.id === currentSpeciesId);
        if (previous) [previous.move1, previous.move2].filter(Boolean).forEach((id: string) => freeMoves.add(id));
        currentSpeciesId = (catalog.evolutions || []).find((evolution: Record<string, any>) => evolution.to === currentSpeciesId)?.from || '';
      }
      const learned = new Set(String(state.learned || '').split(/[,;\s]+/).filter(Boolean));
      const inPool = (catalog.movePool?.[entry.minimon_id] || []).includes(moveId);
      if (!freeMoves.has(moveId) && !learned.has(moveId) && !inPool) throw new Error(`${species.ten} không thể học ${move.ten}.`);
      if (!freeMoves.has(moveId) && !learned.has(moveId) && Number(entry.level) < Number(move.lvr || 0)) throw new Error(`Cần đạt Lv${move.lvr} để học ${move.ten}.`);
      const training = catalog.trainingCfg || { learnCost: { MV: 200 } };
      const prefix = moveId.slice(0, 2).toUpperCase();
      const cost = freeMoves.has(moveId) || learned.has(moveId) ? 0 : Number(training.learnCost?.[prefix] ?? training.learnCost?.MV ?? 200);
      const newGold = cost ? await changeGold(db, session.player_id, -cost, 'Học chiêu') : null;
      if (cost) learned.add(moveId);
      const updatedState = { ...state, [slot === 1 ? 'move1' : 'move2']: moveId, learned: [...learned].join(','), curPp1: null, curPp2: null, curPpAt: 0 };
      const { error: updateError } = await db.from('player_minimon').update({ state: updatedState }).eq('player_id', session.player_id).eq('instance_id', instanceId);
      if (updateError) throw new Error(updateError.message);
      const updated = { ...entry, state: updatedState };
      return NextResponse.json({ success: true, instance: mapInventory([updated], session.player_id, catalog)[0], gold: newGold, cost,
        message: `${species.ten} đã học ${move.ten}${cost ? ` (-${cost} xu)` : ' (miễn phí)'}.` });
    }
    if (fn === 'evolve') {
      const instanceId = String(args[1] || ''), targetId = String(args[2] || ''), selectedMoves = Array.isArray(args[3]) ? args[3].map(String) : [];
      const catalog = await loadGameCatalog();
      const { data: entry, error } = await db.from('player_minimon').select('*').eq('player_id', session.player_id).eq('instance_id', instanceId).maybeSingle();
      if (error || !entry) throw new Error(error?.message || 'Không tìm thấy Minimon trong kho.');
      const current = (catalog.minimon || []).find((mon: Record<string, any>) => mon.id === entry.minimon_id);
      const next = (catalog.minimon || []).find((mon: Record<string, any>) => mon.id === targetId);
      const rule = (catalog.evolutions || []).find((evolution: Record<string, any>) => evolution.from === entry.minimon_id && evolution.to === targetId);
      if (!current || !(current.evoLev > 0)) throw new Error(`${current?.ten || 'Minimon'} không thể tiến hóa.`);
      if (Number(entry.level) < Number(current.evoLev)) throw new Error(`Cần đạt Lv${current.evoLev} để tiến hóa (đang Lv${entry.level}).`);
      if (!rule || !next) throw new Error('Không có nhánh tiến hóa này.');
      const state = entry.state || {}, oldMoves = [state.move1 || current.move1, state.move2 || current.move2];
      const movePool = [...new Set([...oldMoves, next.move1, next.move2].filter(Boolean))];
      const chosen = [...new Set(selectedMoves.filter((moveId: string) => moveId))];
      if (movePool.length >= 2) {
        if (chosen.length !== 2 || chosen.some((moveId: string) => !movePool.includes(moveId))) throw new Error('Hãy chọn đúng 2 chiêu trong danh sách.');
      } else chosen.splice(0, chosen.length, ...movePool);
      if (rule.item && !(catalog.items || []).some((item: Record<string, any>) => item.id === rule.item)) throw new Error(`Vật phẩm tiến hóa "${rule.item}" chưa có trong sheet Item.`);
      let itemCount = 0;
      if (rule.item) {
        const { data: itemRow, error: itemError } = await db.from('player_items').select('quantity').eq('player_id', session.player_id).eq('item_id', rule.item).maybeSingle();
        if (itemError) throw new Error(itemError.message);
        itemCount = Number(itemRow?.quantity || 0);
        if (!itemCount) throw new Error(`Cần 1 ${(catalog.items || []).find((item: Record<string, any>) => item.id === rule.item)?.ten || rule.item} để tiến hóa.`);
      }
      const training = catalog.trainingCfg || { danPct: 10 }, evoCfg = catalog.evolutionCfg || { bonus: .1, recover: .5, recoverSpe: .75, recoverCrit: 1 };
      const dan = parseDan(state.dan), oldGrow = Number(state.grow ?? current.grow), level = Number(entry.level || 5);
      const danBonus = (mon: Record<string, any>, key: string) => {
        const base = Number(mon[`${key}_base`] || 0), step = base > 0 ? Math.max(1, Math.ceil(base * training.danPct / 100 - 1e-9)) : 0;
        return dan[key] * step;
      };
      const ratio = (key: string) => {
        const oldBase = Number(current[`${key}_base`] || 0), newBase = Number(next[`${key}_base`] || 0);
        if (!(oldBase > 0)) return 1;
        const quotient = newBase / oldBase;
        const recover = key === 'spe' ? evoCfg.recoverSpe : evoCfg.recover;
        return quotient >= 1 ? quotient : quotient + recover * (1 - quotient);
      };
      const statValue = (key: string) => {
        const oldValue = Number(state[key] ?? current[`${key}_base`] ?? 0) - danBonus(current, key);
        const evolved = oldValue * ratio(key) * (1 + evoCfg.bonus) + danBonus(next, key);
        return key === 'hp' ? Math.round(evolved) : Math.round(evolved * 10) / 10;
      };
      const oldIv = String(state.iv || '').split(',').filter(Boolean);
      const critOld = Number(state.crit ?? current.crit_base) - danBonus(current, 'crit');
      const critNew = Number(next.crit_base || 0) + (oldIv.includes('crit') ? 10 : 0);
      const crit = Math.round((critNew + evoCfg.recoverCrit * Math.max(0, critOld - critNew) + danBonus(next, 'crit')) * 10) / 10;
      let nickname = entry.nickname || current.ten;
      if (!entry.nickname || nickname === current.ten) nickname = next.ten;
      const before = { minimonId: current.id, hp: state.hp ?? current.hp_base, atk: state.atk ?? current.atk_base, def: state.def ?? current.def_base,
        satk: state.satk ?? current.satk_base, sdef: state.sdef ?? current.sdef_base, spe: state.spe ?? current.spe_base, crit: state.crit ?? current.crit_base, grow: oldGrow };
      const stateNext = { ...state, hp: statValue('hp'), atk: statValue('atk'), def: statValue('def'), satk: statValue('satk'), sdef: statValue('sdef'),
        spe: statValue('spe'), crit, move1: chosen[0] || '', move2: chosen[1] || chosen[0] || '', nickname,
        grow: next.grow, evoLev: next.evoLev, gd: Math.round((Number(state.gd || 0) + (Number(next.grow) - oldGrow) * (level - 1)) * 10000) / 10000,
        curPp1: null, curPp2: null, curPpAt: 0 };
      let abilityNote = '';
      const currentAbility = String(state.ability || '');
      const ability = (catalog.abilities || []).find((item: Record<string, any>) => item.id === currentAbility);
      if (currentAbility && (!ability || !abilityAllowed(ability.rule, next))) {
        const options = (catalog.abilities || []).filter((item: Record<string, any>) => item.weight > 0 && item.id !== currentAbility && abilityAllowed(item.rule, next));
        const weight = options.reduce((sum: number, item: Record<string, any>) => sum + Number(item.weight), 0);
        if (weight) {
          let roll = Math.random() * weight, selected = options[options.length - 1];
          for (const option of options) { roll -= Number(option.weight); if (roll < 0) { selected = option; break; } }
          stateNext.ability = selected.id;
          abilityNote = ` Ability cũ không hợp loài mới nên đã đổi thành "${selected.ten}".`;
        }
      }
      if (rule.item) await setItemCount(db, session.player_id, rule.item, itemCount - 1);
      const { error: saveError } = await db.from('player_minimon').update({ minimon_id: next.id, nickname, state: stateNext }).eq('player_id', session.player_id).eq('instance_id', instanceId);
      if (saveError) throw new Error(saveError.message);
      const [{ data: owned, error: ownedError }, { data: itemRows }] = await Promise.all([
        db.from('player_minimon').select('*').eq('player_id', session.player_id).eq('instance_id', instanceId).single(),
        db.from('player_items').select('item_id,quantity').eq('player_id', session.player_id),
      ]);
      if (ownedError || !owned) throw new Error(ownedError?.message || 'Không tải được Minimon sau tiến hóa.');
      return NextResponse.json({ success: true, instance: mapInventory([owned], session.player_id, catalog)[0], before, level, bonus: evoCfg.bonus,
        usedItem: rule.item || '', myItems: Object.fromEntries((itemRows || []).map((row) => [row.item_id, row.quantity])),
        message: `${current.ten} đã tiến hóa thành ${next.ten}!${rule.item ? ` (dùng 1 ${(catalog.items || []).find((item: Record<string, any>) => item.id === rule.item)?.ten || rule.item})` : ''}${abilityNote}` });
    }
    if (fn === 'changeIv') {
      const instanceId = String(args[1] || ''), catalog = await loadGameCatalog();
      const { data: entry, error } = await db.from('player_minimon').select('*').eq('player_id', session.player_id).eq('instance_id', instanceId).maybeSingle();
      if (error || !entry) throw new Error(error?.message || 'Không tìm thấy Minimon trong kho.');
      const species = (catalog.minimon || []).find((mon: Record<string, any>) => mon.id === entry.minimon_id);
      if (!species) throw new Error('Không tìm thấy loài Minimon trong catalog.');
      const newPair = randomPair();
      const updatedState = swappedIvState(entry.state || {}, species, catalog.trainingCfg, newPair);
      const cost = Number(catalog.trainingCfg?.ivCost ?? 500);
      const gold = await changeGold(db, session.player_id, -cost, 'Đổi đặc tính');
      const { error: updateError } = await db.from('player_minimon').update({ state: updatedState }).eq('player_id', session.player_id).eq('instance_id', instanceId);
      if (updateError) throw new Error(updateError.message);
      return NextResponse.json({ success: true, instance: mapInventory([{ ...entry, state: updatedState }], session.player_id, catalog)[0], gold,
        iv: newPair, message: `Đặc tính mới: ${newPair.join(', ').toUpperCase()}.` });
    }
    if (fn === 'useConsumable') {
      const itemId = String(args[1] || ''), instanceId = String(args[2] || ''), stat = String(args[3] || '').toLowerCase();
      const requestedQty = Math.max(1, Math.floor(Number(args[4]) || 1)), catalog = await loadGameCatalog();
      const item = (catalog.items || []).find((entry: Record<string, any>) => entry.id === itemId);
      if (!item || !['hp', 'rest', 'restall', 'iv', 'dan', 'triet', 'abreroll'].includes(item.kind)) throw new Error('Vật phẩm này không dùng được ở đây.');
      const [{ data: ownedItem, error: itemError }, { data: entry, error: entryError }] = await Promise.all([
        db.from('player_items').select('quantity').eq('player_id', session.player_id).eq('item_id', itemId).maybeSingle(),
        db.from('player_minimon').select('*').eq('player_id', session.player_id).eq('instance_id', instanceId).maybeSingle(),
      ]);
      if (itemError || entryError) throw new Error(itemError?.message || entryError?.message);
      const have = Number(ownedItem?.quantity || 0);
      if (have < 1) throw new Error(`Bạn không còn ${item.ten}.`);
      const now = Date.now(), training = catalog.trainingCfg || { danPct: 10, danPerStat: 10, danTotal: 20, hpMinMinutes: 1 };
      const state = { ...(entry?.state || {}) };
      let used = 1, message = '';
      if (item.kind === 'restall') {
        const { data: resting, error: restingError } = await db.from('player_minimon').select('instance_id,state').eq('player_id', session.player_id);
        if (restingError) throw new Error(restingError.message);
        const updated = (resting || []).filter((mon) => Number(mon.state?.restUntil || 0) > now);
        if (!updated.length) throw new Error('Không có Minimon nào đang nghỉ.');
        for (const mon of updated) {
          const s = mon.state || {}, left = (Number(s.restUntil) - now) * (1 - Number(item.pct || 0) / 100);
          const { error: saveError } = await db.from('player_minimon').update({ state: { ...s, restUntil: left > 1000 ? now + left : 0, restSev: left > 1000 ? Number(s.restSev || 1) : 1 } })
            .eq('player_id', session.player_id).eq('instance_id', mon.instance_id);
          if (saveError) throw new Error(saveError.message);
        }
        message = `Đã giảm ${item.pct}% thời gian nghỉ của ${updated.length} Minimon.`;
      } else {
        if (!entry) throw new Error('Không tìm thấy Minimon trong kho.');
        const species = (catalog.minimon || []).find((mon: Record<string, any>) => mon.id === entry.minimon_id);
        if (!species) throw new Error('Không tìm thấy loài Minimon trong catalog.');
        if (item.kind === 'rest') {
          const until = Number(state.restUntil || 0);
          if (until <= now) throw new Error('Minimon này không đang nghỉ.');
          const left = (until - now) * (1 - Number(item.pct || 0) / 100);
          state.restUntil = left > 1000 ? now + left : 0;
          state.restSev = left > 1000 ? Number(state.restSev || 1) : 1;
          message = item.pct >= 100 ? 'Minimon đã hết trạng thái nghỉ.' : `Đã giảm ${item.pct}% thời gian nghỉ.`;
        } else if (item.kind === 'iv') {
          const oldPair = String(state.iv || '').split(',').filter(Boolean);
          const newPair = randomPair(oldPair);
          const updatedState = swappedIvState(state, species, training, newPair);
          Object.assign(state, updatedState);
          message = `Đặc tính mới: ${newPair.join(', ').toUpperCase()}.`;
        } else if (item.kind === 'hp') {
          const stats = growStats({ hp: state.hp ?? species.hp_base, atk: state.atk ?? species.atk_base, def: state.def ?? species.def_base,
            satk: state.satk ?? species.satk_base, sdef: state.sdef ?? species.sdef_base, spe: state.spe ?? species.spe_base,
            crit: state.crit ?? species.crit_base, grow: state.grow ?? species.grow }, Number(entry.level || 5), catalog.dungeonCfg?.grow || {});
          const hold = (catalog.items || []).find((candidate: Record<string, any>) => candidate.id === state.holdItem && candidate.hold?.k === 'stat')?.hold;
          if (hold?.stat === 'hp') stats.hp = Math.round(stats.hp * (1 + Number(hold.pct || 0) / 100));
          const current = state.curHp == null ? stats.hp : Math.min(stats.hp, Number(state.curHp) + Math.floor(Math.max(0, now - Number(state.curHpAt || now)) / (Number(training.hpMinMinutes || 1) * 60000)));
          if (current >= stats.hp) throw new Error('Máu của Minimon đã đầy.');
          const nextHp = Math.min(stats.hp, current + Math.round(stats.hp * Number(item.pct || 100) / 100));
          state.curHp = nextHp; state.curHpAt = now;
          message = `Hồi ${nextHp - current} HP (${nextHp}/${stats.hp}).`;
        } else if (item.kind === 'dan' || item.kind === 'triet') {
          if (!STAT_KEYS.includes(stat)) throw new Error('Hãy chọn chỉ số.');
          const dan = parseDan(state.dan), base = Number(species[`${stat}_base`] || 0), step = base > 0 ? Math.max(1, Math.ceil(base * Number(training.danPct || 10) / 100 - 1e-9)) : 0;
          if (item.kind === 'dan') {
            used = Math.max(1, Math.min(requestedQty, have, Number(training.danPerStat || 10) - dan[stat], Number(training.danTotal || 20) - Object.values(dan).reduce((sum, n) => sum + n, 0)));
            if (dan[stat] >= Number(training.danPerStat || 10) || Object.values(dan).reduce((sum, n) => sum + n, 0) >= Number(training.danTotal || 20)) throw new Error('Minimon đã đạt giới hạn đan dược.');
            dan[stat] += used;
          } else {
            if (!dan[stat]) throw new Error(`Chưa có đan dược nào ở ${stat.toUpperCase()}.`);
            used = 1; dan[stat] = 0;
          }
          state[STAT_COLUMNS[stat]] = Math.max(0, Number(state[stat] ?? base) + (item.kind === 'dan' ? step * used : -step * Number(parseDan(entry.state?.dan)[stat])));
          state.dan = formatDan(dan);
          message = item.kind === 'dan' ? `${stat.toUpperCase()} +${step * used} (${used} viên).` : `Đã triệt đan ở ${stat.toUpperCase()}.`;
        } else {
          const abilities = (catalog.abilities || []).filter((ability: Record<string, any>) => ability.weight > 0 && ability.id !== state.ability && abilityAllowed(ability.rule, species));
          const totalWeight = abilities.reduce((sum: number, ability: Record<string, any>) => sum + Number(ability.weight), 0);
          if (!abilities.length || !totalWeight) throw new Error('Không có Ability phù hợp để đổi.');
          let roll = Math.random() * totalWeight, selected = abilities[abilities.length - 1];
          for (const ability of abilities) { roll -= Number(ability.weight); if (roll < 0) { selected = ability; break; } }
          state.ability = selected.id;
          message = `Ability mới: ${selected.ten}${selected.mota ? ` - ${selected.mota}` : ''}`;
        }
        const { error: saveError } = await db.from('player_minimon').update({ state }).eq('player_id', session.player_id).eq('instance_id', instanceId);
        if (saveError) throw new Error(saveError.message);
      }
      await setItemCount(db, session.player_id, itemId, have - used);
      const [{ data: owned, error: ownedError }, { data: itemRows, error: itemRowsError }] = await Promise.all([
        db.from('player_minimon').select('*').eq('player_id', session.player_id).order('acquired_at'),
        db.from('player_items').select('item_id,quantity').eq('player_id', session.player_id),
      ]);
      if (ownedError || itemRowsError) throw new Error(ownedError?.message || itemRowsError?.message);
      return NextResponse.json({ success: true, message, myItems: Object.fromEntries((itemRows || []).map((row) => [row.item_id, row.quantity])),
        inventory: mapInventory(owned || [], session.player_id, catalog), serverNow: now });
    }
    if (fn === 'holdSet') {
      const instanceId = String(args[1] || ''), itemId = String(args[2] || ''), catalog = await loadGameCatalog();
      const { data: mon, error } = await db.from('player_minimon').select('instance_id,state').eq('player_id', session.player_id).eq('instance_id', instanceId).maybeSingle();
      if (error || !mon) throw new Error(error?.message || 'Không tìm thấy Minimon trong kho.');
      const state = mon.state || {}, previous = String(state.holdItem || '');
      if (itemId && !(catalog.items || []).some((item: Record<string, any>) => item.id === itemId && item.kind === 'hold')) throw new Error('Đây không phải vật phẩm cầm.');
      const { data: itemRows, error: itemsError } = await db.from('player_items').select('item_id,quantity').eq('player_id', session.player_id);
      if (itemsError) throw new Error(itemsError.message);
      const counts = Object.fromEntries((itemRows || []).map((row) => [row.item_id, Number(row.quantity || 0)]));
      if (itemId !== previous && itemId && !(counts[itemId] > 0)) throw new Error('Bạn không còn vật phẩm này.');
      if (itemId !== previous) {
        if (itemId) await setItemCount(db, session.player_id, itemId, counts[itemId] - 1);
        if (previous) await setItemCount(db, session.player_id, previous, (counts[previous] || 0) + 1);
        const { error: updateError } = await db.from('player_minimon').update({ state: { ...state, holdItem: itemId } }).eq('player_id', session.player_id).eq('instance_id', instanceId);
        if (updateError) throw new Error(updateError.message);
      }
      const [{ data: owned, error: ownedError }, { data: items }] = await Promise.all([
        db.from('player_minimon').select('*').eq('player_id', session.player_id).order('acquired_at'),
        db.from('player_items').select('item_id,quantity').eq('player_id', session.player_id),
      ]);
      if (ownedError) throw new Error(ownedError.message);
      return NextResponse.json({ success: true, inventory: mapInventory(owned || [], session.player_id, catalog),
        myItems: Object.fromEntries((items || []).map((row) => [row.item_id, row.quantity])),
        message: itemId === previous ? 'Không thay đổi.' : itemId ? 'Đã cho cầm vật phẩm.' : 'Đã gỡ vật phẩm cầm về túi.' });
    }
    if (fn === 'buyItem') {
      const itemId = String(args[1] || ''), quantity = Math.floor(Number(args[2] ?? 1));
      if (quantity < 1 || quantity > 99) throw new Error('Số lượng từ 1 đến 99.');
      const catalog = await loadGameCatalog();
      const item = (catalog.items || []).find((entry: Record<string, any>) => entry.id === itemId && entry.gia > 0);
      if (!item) throw new Error('Vật phẩm này không bán.');
      const cost = item.gia * quantity;
      const { data: existing, error: itemError } = await db.from('player_items').select('quantity').eq('player_id', session.player_id).eq('item_id', itemId).maybeSingle();
      if (itemError) throw new Error(itemError.message);
      const gold = await changeGold(db, session.player_id, -cost, `Mua ${item.ten} ×${quantity}`);
      await setItemCount(db, session.player_id, itemId, Number(existing?.quantity || 0) + quantity);
      const { data: rows } = await db.from('player_items').select('item_id,quantity').eq('player_id', session.player_id);
      return NextResponse.json({ success: true, newGold: gold, myItems: Object.fromEntries((rows || []).map((row) => [row.item_id, row.quantity])), message: `Đã mua ${quantity} × ${item.ten}` });
    }
    if (fn === 'expandInventory') {
      const { data: player, error } = await db.from('players').select('gold,inventory_capacity').eq('id', session.player_id).single();
      if (error || !player) throw new Error(error?.message || 'Không tìm thấy người chơi.');
      const cap = Math.max(16, Number(player.inventory_capacity || 16)), max = 2000, box = 16;
      if (cap >= max) throw new Error(`Kho đã đạt sức chứa tối đa (${max} ô).`);
      const cost = 500 + 250 * Math.max(0, Math.round((cap - 16) / box));
      const nextCap = Math.min(max, cap + box);
      const gold = await changeGold(db, session.player_id, -cost, 'Mở rộng kho');
      const { error: saveError } = await db.from('players').update({ inventory_capacity: nextCap }).eq('id', session.player_id);
      if (saveError) throw new Error(saveError.message);
      return NextResponse.json({ success: true, newGold: gold, invCap: nextCap, cost, nextCost: nextCap >= max ? 0 : cost + 250, message: `Mở thêm hộp: kho ${nextCap} ô (-${cost} xu).` });
    }
    if (fn === 'releaseMinimon') {
      const instanceId = String(args[1] || ''), catalog = await loadGameCatalog();
      const { data: mon, error } = await db.from('player_minimon').select('instance_id,minimon_id,state').eq('player_id', session.player_id).eq('instance_id', instanceId).maybeSingle();
      if (error || !mon) throw new Error(error?.message || 'Không tìm thấy Minimon trong kho.');
      const species = (catalog.minimon || []).find((entry: Record<string, any>) => entry.id === mon.minimon_id);
      const refund = species?.gia > 0 ? Math.floor(species.gia / 2) : Number(catalog.evolutionCfg?.zeroRefund || 0);
      const heldItem = String(mon.state?.holdItem || '');
      const { error: deleteTeamError } = await db.from('player_team').delete().eq('player_id', session.player_id).eq('instance_id', instanceId);
      if (deleteTeamError) throw new Error(deleteTeamError.message);
      const { error: deleteError } = await db.from('player_minimon').delete().eq('player_id', session.player_id).eq('instance_id', instanceId);
      if (deleteError) throw new Error(deleteError.message);
      if (heldItem) {
        const { data: held } = await db.from('player_items').select('quantity').eq('player_id', session.player_id).eq('item_id', heldItem).maybeSingle();
        await setItemCount(db, session.player_id, heldItem, Number(held?.quantity || 0) + 1);
      }
      const newGold = await changeGold(db, session.player_id, refund, 'Thả Minimon');
      const { data: teamRows } = await db.from('player_team').select('instance_id').eq('player_id', session.player_id).order('slot');
      return NextResponse.json({ success: true, refund, newGold, team: (teamRows || []).map((row) => row.instance_id) });
    }
    if (fn === 'buyMinimon') {
      const minimonId = String(args[1] || ''), catalog = await loadGameCatalog();
      const mon = (catalog.minimon || []).find((entry: Record<string, any>) => entry.id === minimonId && entry.gia > 0 && entry.doHiem !== 'Creep');
      if (!mon) throw new Error('Minimon này không bán trong cửa hàng.');
      const [{ data: player, error: playerError }, { count, error: countError }, { data: currentTeam }] = await Promise.all([
        db.from('players').select('gold,inventory_capacity').eq('id', session.player_id).single(),
        db.from('player_minimon').select('instance_id', { count: 'exact', head: true }).eq('player_id', session.player_id),
        db.from('player_team').select('instance_id,slot').eq('player_id', session.player_id).order('slot'),
      ]);
      if (playerError || countError || !player) throw new Error(playerError?.message || countError?.message || 'Không tải được kho.');
      if ((count || 0) >= Number(player.inventory_capacity || 16)) throw new Error(`Kho đã đầy (${count}/${player.inventory_capacity}). Hãy thả bớt hoặc mở rộng kho.`);
      if (Number(player.gold) < mon.gia) throw new Error(`Không đủ vàng (cần ${mon.gia}).`);
      const statKeys = ['hp', 'atk', 'def', 'satk', 'sdef', 'spe', 'crit'];
      const ivStats = [...statKeys].sort(() => Math.random() - .5).slice(0, 2);
      const base: Record<string, number> = { hp: mon.hp_base, atk: mon.atk_base, def: mon.def_base, satk: mon.satk_base, sdef: mon.sdef_base, spe: mon.spe_base, crit: mon.crit_base };
      ivStats.forEach((key) => { base[key] = key === 'crit' ? base[key] + 10 : Math.round(base[key] * 1.2 * 10) / 10; });
      base.hp = Math.round(base.hp);
      const instance = { instanceId: crypto.randomUUID(), playerId: session.player_id, minimonId, level: 5, exp: 0,
        nickname: mon.ten, hp: base.hp, atk: base.atk, def: base.def, satk: base.satk, sdef: base.sdef, spe: base.spe, crit: base.crit,
        grow: mon.grow, evoLev: mon.evoLev, move1: mon.move1, move2: mon.move2, holdItem: '', iv: ivStats.join(','), ability: '' };
      const { error: insertError } = await db.from('player_minimon').insert({ instance_id: instance.instanceId, player_id: session.player_id,
        minimon_id: minimonId, level: instance.level, state: { ...instance, move1: mon.move1, move2: mon.move2 } });
      if (insertError) throw new Error(insertError.message);
      const gold = await changeGold(db, session.player_id, -mon.gia, `Mua Minimon ${mon.ten}`);
      let team = (currentTeam || []).map((row) => row.instance_id);
      if (!team.length) {
        const { data: first } = await db.from('player_minimon').select('instance_id').eq('player_id', session.player_id).neq('instance_id', instance.instanceId).order('acquired_at').limit(3);
        team = (first || []).map((row) => row.instance_id);
      }
      if (team.length < 3) team.push(instance.instanceId);
      await db.from('player_team').delete().eq('player_id', session.player_id);
      if (team.length) await db.from('player_team').insert(team.map((instance_id: string, index: number) => ({ player_id: session.player_id, instance_id, slot: index + 1 })));
      return NextResponse.json({ success: true, message: `Đã mua ${mon.ten} (đặc tính tăng thêm: ${ivStats.join(' và ').toUpperCase()})`, newGold: gold, instance, team });
    }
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
      const { error: updateRunError } = await db.from('dungeon_runs').update({ status: dead ? 'Dead' : 'Quit', ended_at: now.toISOString(), floor, kills, coins })
        .eq('player_id', session.player_id).eq('run_id', runId).eq('status', 'Active');
      if (updateRunError) throw new Error(updateRunError.message);
      const newGold = await changeGold(db, session.player_id, coins, `Thưởng Dungeon (tầng ${floor})`);
      const newBest = Math.max(best, floor);
      return NextResponse.json({ success: true, coins, rawCoins, floor, kills, dead, cleared, newGold, best: newBest,
        newBest: floor > best, todayCoins: todayCoins + coins, dayCap: cfg.dayCap, dayLimited, capped, serverNow: now.getTime() });
    }
    const [{ data: player }, catalog, { data: owned, error: ownedError }, { data: items }, { data: teamRows }] = await Promise.all([
      db.from('players').select('id,player_id,display_name,gold,inventory_capacity,created_at').eq('id', session.player_id).single(),
      loadGameCatalog(),
      db.from('player_minimon').select('*').eq('player_id', session.player_id).order('acquired_at'),
      db.from('player_items').select('item_id,quantity').eq('player_id', session.player_id),
      db.from('player_team').select('instance_id,slot').eq('player_id', session.player_id).order('slot'),
    ]);
    if (!player) throw new Error('Không tìm thấy người chơi.');
    if (ownedError) throw new Error(ownedError.message);

    const inventory = mapInventory(owned || [], player.id, catalog);
    const savedTeam = (teamRows || []).map((row) => row.instance_id).filter((id) => inventory.some((mon) => mon.instanceId === id));
    const team = savedTeam.length ? savedTeam : inventory.slice(0, 3).map((mon) => mon.instanceId);
    return NextResponse.json({ success: true, player: { id: player.id, ten: player.display_name, vang: player.gold, invCap: player.inventory_capacity || 16, admin: false },
      minimon: catalog.minimon || [], moves: catalog.moves || [], typeChart: catalog.typeChart || {}, stages: catalog.stages || [],
      inventory, team, items: catalog.items || [], myItems: Object.fromEntries((items || []).map((row) => [row.item_id, row.quantity])),
      evolutions: catalog.evolutions || [], movePool: catalog.movePool || {},
      serverNow: Date.now(), assets: catalog.assets || {}, assetDuo: catalog.assetDuo || [], assetCfg: catalog.assetCfg || {},
      typeIcons: catalog.typeIcons || null, abilities: catalog.abilities || [], weather: catalog.weather || null,
      learnCost: catalog.trainingCfg?.learnCost || { MV: 200, SM: 600, UL: 1500 }, ivCost: catalog.trainingCfg?.ivCost ?? 500,
      danCfg: catalog.trainingCfg ? { pct: catalog.trainingCfg.danPct, per: catalog.trainingCfg.danPerStat, total: catalog.trainingCfg.danTotal } : null,
      evoBonus: catalog.evolutionCfg?.bonus ?? 0.1,
      cfg: { maxLevel: 50, startLevel: 5, xpBase: 100, xpGrowth: 30, invCapMax: 2000, invBox: 16, invBoxPrice: 500, invBoxStep: 250, invBase: 16,
        actionTackleSec: catalog.actionCfg?.tackleSec ?? 1.5, actionMoveCdMul: catalog.actionCfg?.moveCdMul ?? 0.35 } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi máy chủ.';
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
