import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { loadGameCatalog } from '@/lib/google-sheets';
import RaidEngine from '@/lib/raid-engine.js';
import * as SharedEngine from '@/lib/game-engines.generated.js';
import { abilityStats, handleGameModeCall } from '@/lib/game-modes';

export const runtime = 'nodejs';

const GAME_TZ = 'Asia/Ho_Chi_Minh';
function epochMillis(value: unknown) {
  const numeric = Number(value);
  if (Number.isFinite(numeric) && numeric > 0) return numeric;
  const parsed = Date.parse(String(value || ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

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

function arenaKillReward(level: number, rarity: string, boss: boolean, cfg: Record<string, any>) {
  const lv = Math.max(1, Math.floor(level)), rarityMul = Number(cfg.rarityMul?.[String(rarity || 'common').toLowerCase()] ?? 1);
  const mult = rarityMul * (boss ? Number(cfg.killBossMul ?? 5) : 1);
  return { xp: Math.round(Number(cfg.killXpBase ?? 20) * Math.pow(1 + Number(cfg.killXpGrowth ?? 25) / 100, Math.max(0, lv - Number(cfg.startLevel ?? 5))) * mult),
    gold: Math.round((Number(cfg.killGoldBase ?? 8) + Number(cfg.killGoldPerLv ?? 2.5) * lv) * mult) };
}

function arenaAbilityGain(ability: Record<string, any> | undefined, kind: 'xp' | 'gold', mode = 'arena') {
  if (!ability) return 1;
  const override = String(ability.modes?.[mode] || ''), values: Record<string, number> = {};
  override.split(/[;,]/).forEach((part) => { const [key, value] = part.split('=').map((text) => text.trim().toLowerCase()); if (key) values[key] = Number(value); });
  if (values.off) return 1;
  const gainScale = Number.isFinite(values.gainx) ? values.gainx : 1;
  let pct = 0;
  String(ability.modeFx?.[mode] || ability.effect || '').split(';').forEach((part) => {
    const match = /^\s*gain\s*:\s*(gold|xp)\s*([+-]\s*[\d.]+)\s*(?:@([a-z]+))?\s*$/i.exec(part);
    if (match && match[1].toLowerCase() === kind && (!match[3] || match[3].toLowerCase() === mode)) pct += Number(match[2].replace(/\s/g, '')) * gainScale;
  });
  return Math.max(0, 1 + pct / 100);
}

function gameDay(now = new Date()) { return new Intl.DateTimeFormat('en-CA', { timeZone: GAME_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now); }

/** Move trong catalog -> dạng RaidCombat cần. */
function raidMoveSnap(m: Record<string, any> | undefined) { return m ? { id: String(m.id), power: m.power, type: m.he, category: m.category, accuracy: m.accuracy } : null; }

/** Ngữ cảnh combat thật của Raid: chép theo raidCombatCtx_ trong minimongame/Raid.js. */
function raidCombatCtx(catalog: Record<string, any>) {
  const { RaidCombat, damageCoreProcessRequest } = SharedEngine as any;
  const moves: Record<string, any> = {};
  (catalog.moves || []).forEach((move: Record<string, any>) => { moves[move.id] = raidMoveSnap(move); });
  const A = RaidCombat.approved, chart = catalog.typeChart || {}, cfg = catalog.arenaCfg || {};
  const stab = 1 + Math.max(0, Number(catalog.rpgCfg?.stab ?? 20)) / 100;
  const hooks = RaidCombat.ownerHooks(chart, stab);
  const base = { stabMultiplier: stab, critChancePct: (unit: any) => A.critBasePct + Number(unit.stats?.crit || 0), critMultiplier: A.critMultiplier,
    varianceMin: A.varianceMin, varianceMax: A.varianceMax, formula: { divisor: Number(cfg.damageFormulaDivisor ?? 3), levelCoefficient: Number(cfg.damageLevelCoefficient ?? 2) },
    pickMove: hooks.pickMove, pickTarget: hooks.pickTarget, order: hooks.order };
  const deps = { processRequest: (request: any, defaults: any, extra: any) => damageCoreProcessRequest(request, defaults, extra) };
  const scale = (sp: Record<string, any>, level: number) => growStats({ hp: sp.hp_base, atk: sp.atk_base, def: sp.def_base, satk: sp.satk_base, sdef: sp.sdef_base, spe: sp.spe_base, crit: sp.crit_base, grow: sp.grow }, level, catalog.dungeonCfg?.grow || {});
  return { postCombatHealPct: A.postCombatHealPct, encounter: (a: Record<string, any>) => RaidCombat.encounter({ party: a.party, species: catalog.minimon || [], moveById: moves,
    tackle: moves.MV000 || null, chart, env: RaidCombat.environmentAt(a.step, a.steps, a.twoLeg), count: a.count, levelOffset: a.levelOffset, statRate: a.statRate,
    maxLevel: 50, scale, policy: { ...base, maxRounds: a.maxRounds }, rng: a.rng, deps }) };
}

function raidRunView(catalog: Record<string, any>, run: Record<string, any>, now: number, since = 0) {
  const started = epochMillis(run.started_at), recallAt = epochMillis(run.recall_at);
  const result = RaidEngine.run(catalog.raidData, { seed: run.seed, squad: run.squad || [], durationSec: run.duration_sec,
    autoRecallHpPct: run.auto_pct, combat: raidCombatCtx(catalog), elapsedSec: Math.max(0, (now - started) / 1000), recallSec: recallAt ? (recallAt - started) / 1000 : null });
  const from = Math.max(0, Math.min(result.log.length, Math.floor(Number(since) || 0)));
  return { id: run.run_id, startAt: started, durationSec: run.duration_sec, autoPct: run.auto_pct, recallAt, serverNow: now,
    status: result.status, endReason: result.endReason, returnAtSec: result.returnAtSec, plannedEndSec: result.plannedEndSec,
    logTotal: result.log.length, logFrom: from, log: result.log.slice(from), lootList: result.lootList,
    squad: result.squad, lostOnWipe: result.lostOnWipe, stats: result.stats,
    members: (run.squad || []).map((unit: Record<string, any>) => ({ id: unit.id, sid: unit.sid, name: unit.name, level: unit.level, maxHp: unit.maxHp })),
    canClaim: result.status === 'ended' && run.status === 'Active' };
}

function dungeonCoins(cfg: Record<string, number>, cleared: number, kills: number) {
  let total = 0;
  for (let floor = 1; floor <= cleared; floor++) total += cfg.coinFloor * (1 + .08 * (floor - 1));
  return Math.round(total + kills * cfg.coinKill);
}

// Trần xu rương hợp lệ: mỗi tầng 2 rương, mỗi rương tối đa 17 + 4*tầng (khớp js_dungeon và Dungeon.gs).
function dungeonChestMax(floor: number) {
  let total = 0;
  for (let f = 1; f <= floor; f++) total += 2 * (17 + 4 * f);
  return total;
}

async function assertNotBusyInRoom(db: ReturnType<typeof supabaseAdmin>, playerId: string, instanceIds: string[]) {
  const { data: rooms, error: roomError } = await db.from('training_rooms').select('slots,transport').eq('player_id', playerId);
  if (roomError) throw new Error(roomError.message);
  const inRoom = new Set<string>(), inTransit = new Set<string>();
  (rooms || []).forEach((room: Record<string, any>) => {
    (Array.isArray(room.slots) ? room.slots : []).forEach((slot: any) => { if (slot?.iid) inRoom.add(String(slot.iid)); });
    (Array.isArray(room.transport) ? room.transport : []).forEach((entry: any) => { if (entry?.i) inTransit.add(String(entry.i)); });
  });
  if (instanceIds.some((id) => inTransit.has(id))) throw new Error('Minimon đang vận chuyển về từ Phòng tập. Hãy nhận thu hoạch trước.');
  if (instanceIds.some((id) => inRoom.has(id))) throw new Error('Minimon đang tập trong Phòng huấn luyện. Hãy cho ra khỏi phòng trước.');
}

const ROOM_FURNITURE = [
  { id: 'F_TA', ten: 'Tạ', icon: '🏋️', stats: ['atk', 'def'] },
  { id: 'F_TV', ten: 'Tivi', icon: '📺', stats: ['satk', 'sdef'] },
  { id: 'F_RUN', ten: 'Máy chạy bộ', icon: '🏃', stats: ['spe', 'hp'] },
];
function roomMul(pct: number, level: number) { return 1 + pct * (Math.max(1, level) - 1) / 100; }
function roomEff(cfg: Record<string, any>, level: number) {
  const lv = Math.max(1, Math.min(Number(cfg.maxLv || 5), Number(level || 1)));
  return { lv, speed: Number(cfg.speed) + Number(cfg.upSpeed) * (lv - 1), itemPct: Math.min(100, Number(cfg.itemPct) + Number(cfg.upItem) * (lv - 1)),
    goldMul: 1 + Number(cfg.upGold) * (lv - 1) / 100, maxHours: Number(cfg.maxHours) + Number(cfg.upHours) * (lv - 1),
    slots: lv >= Number(cfg.slot3Lv) ? 3 : 2 };
}
function roomXpAward(instanceId: string, earned: number, owned: any, species: Record<string, any>, cfg: Record<string, any>) {
  const xp = Math.max(0, Math.floor(earned)), fromLevel = Number(owned.level || 5), fromExp = Number(owned.experience || 0);
  let level = fromLevel, exp = fromExp, gained = 0;
  const maxLevel = Number(cfg.maxLevel || 50);
  if (level >= maxLevel) exp = 0;
  else {
    exp += xp;
    while (level < maxLevel) {
      const need = Math.max(1, Math.round(Number(cfg.xpBase || 100) * Math.pow(1 + Number(cfg.xpGrowth ?? 30) / 100, Math.max(0, level - Number(cfg.startLevel || 5)))));
      if (exp < need) break;
      exp -= need; level++; gained++;
    }
    if (level >= maxLevel) exp = 0;
  }
  const bonus = cfg.levelBonus || {}, keys = ['hp', 'atk', 'def', 'satk', 'sdef', 'spe'];
  const gains: Record<string, number> = Object.fromEntries(keys.map((key) => [key, 0]));
  for (let lv = fromLevel + 1; lv <= level; lv++) {
    const start = Number(bonus.start || 20), step = Math.max(1, Number(bonus.step || 10));
    const high = lv <= start ? 1 : 2 + Math.floor((lv - start - 1) / step);
    keys.forEach((key) => { gains[key] += Math.floor(Math.random() * (high + 1)); });
  }
  gains.hp *= Number(bonus.hpMul ?? 10);
  if (Number(bonus.mul ?? 1) !== 1) keys.forEach((key) => { gains[key] = key === 'hp' ? Math.round(gains[key] * Number(bonus.mul)) : Math.round(gains[key] * Number(bonus.mul) * 10) / 10; });
  const hasBonus = keys.some((key) => gains[key] !== 0), stats: Record<string, number> = {};
  if (hasBonus) keys.forEach((key) => { stats[key] = key === 'hp' ? Math.round(Number(owned.state?.[key] ?? species[key === 'hp' ? 'hp_base' : `${key}_base`] ?? 0) + gains[key])
    : Math.round((Number(owned.state?.[key] ?? species[`${key}_base`] ?? 0) + gains[key]) * 1e6) / 1e6; });
  return { iid: instanceId, xp, from: { level: fromLevel, exp: fromExp }, level, exp, gained,
    gains: gained > 0 ? gains : null, stats: hasBonus ? stats : null };
}
function roomRecover(state: Record<string, any>, species: Record<string, any>, level: number, extraMs: number, leftAt: number,
  catalog: Record<string, any>, cfg: Record<string, any>) {
  const summary: Record<string, any> = { hpGain: 0, hp: null, hpMax: null, ppGain: 0, restCutMs: 0 }, save: Record<string, any> = {};
  if (extraMs > 0) {
    const stats = growStats({ hp: state.hp ?? species.hp_base, atk: state.atk ?? species.atk_base, def: state.def ?? species.def_base,
      satk: state.satk ?? species.satk_base, sdef: state.sdef ?? species.sdef_base, spe: state.spe ?? species.spe_base,
      crit: state.crit ?? species.crit_base, grow: state.grow ?? species.grow }, level, catalog.dungeonCfg?.grow || {});
    const held = (catalog.items || []).find((item: Record<string, any>) => item.id === state.holdItem && item.hold?.k === 'stat' && item.hold?.stat === 'hp');
    if (held) stats.hp = Math.round(stats.hp * (1 + Number(held.hold.pct || 0) / 100));
    const regen = (current: number, at: number, max: number, unit: number, now: number) => {
      const gained = Math.max(0, Math.floor((now - (at || now)) / unit)), value = Math.min(max, current + gained);
      return { value, at: value >= max ? now : (at || now) + gained * unit };
    };
    if (state.curHp != null && Number(state.curHp) < stats.hp) {
      const at = Number(state.curHpAt || leftAt), unit = Number(catalog.trainingCfg?.hpMinMinutes || 1) * 60000;
      const before = regen(Number(state.curHp), at, stats.hp, unit, leftAt), after = regen(Number(state.curHp), at - extraMs, stats.hp, unit, leftAt);
      summary.hpGain = after.value - before.value; summary.hp = after.value; summary.hpMax = stats.hp;
      save.curHp = after.value; save.curHpAt = after.at;
    }
    // PP không còn lưu theo thời gian: không hồi PP ở Phòng tập.
    const restUntil = Number(state.restUntil || 0);
    if (restUntil > leftAt) {
      const cut = Math.min(extraMs, restUntil - leftAt), next = restUntil - extraMs;
      if (cut > 0) {
        summary.restCutMs = cut; save.restUntil = next > leftAt + 1000 ? next : 0;
        save.restSev = next > leftAt + 1000 ? Number(state.restSev || 1) : 1;
      }
    }
  }
  return { summary, save };
}
function roomPowerPerSecond(mon: any, species: Record<string, any>, catalog: Record<string, any>, cfg: Record<string, any>) {
  const state = mon.state || {}, stats: Record<string, number> = growStats({ hp: state.hp ?? species.hp_base, atk: state.atk ?? species.atk_base,
    def: state.def ?? species.def_base, satk: state.satk ?? species.satk_base, sdef: state.sdef ?? species.sdef_base,
    spe: state.spe ?? species.spe_base, crit: state.crit ?? species.crit_base, grow: state.grow ?? species.grow }, Number(mon.level || 5), catalog.dungeonCfg?.grow || {});
  const held = (catalog.items || []).find((item: Record<string, any>) => item.id === state.holdItem && item.hold?.k === 'stat');
  if (held && stats[held.hold.stat] != null) stats[held.hold.stat] *= 1 + Number(held.hold.pct || 0) / 100;
  const speedScale = Math.max(Number(cfg.spdMin || .8), Math.min(Number(cfg.spdMax || 1.25), 50 / Math.max(stats.spe, 10)));
  const moves = new Map<string, Record<string, any>>((catalog.moves || []).map((move: Record<string, any>) => [String(move.id), move]));
  const tacklePower = Number(moves.get('MV000')?.power || 40), tackleCd = Number(cfg.tackleSec || .9) * speedScale;
  let pps = tacklePower / tackleCd;
  [String(state.move1 || species.move1 || ''), String(state.move2 || species.move2 || '')].forEach((id) => {
    const move = moves.get(id);
    if (move && Number(move.power) > 0 && String(move.category || '').toLowerCase() !== 'status')
      pps += Number(move.power) / (Math.max(Number(move.cooldown || 0), .5) * Number(cfg.cdMul || .6) * speedScale);
  });
  return pps;
}
async function syncTrainingRobots(db: ReturnType<typeof supabaseAdmin>, playerId: string, catalog: Record<string, any>) {
  const { data: rooms, error: roomError } = await db.from('training_rooms').select('*').eq('player_id', playerId).order('room_no');
  const { data: owned, error: ownedError } = await db.from('player_minimon').select('*').eq('player_id', playerId);
  if (roomError || ownedError) throw new Error(roomError?.message || ownedError?.message);
  const cfg = catalog.trainingRoomCfg || {}, byId = new Map<string, any>((owned || []).map((mon) => [String(mon.instance_id), mon]));
  const species = new Map<string, Record<string, any>>((catalog.minimon || []).map((mon: Record<string, any>) => [String(mon.id), mon]));
  const events: Record<string, any>[] = [], now = Date.now();
  for (const room of rooms || []) {
    const robot = room.robot;
    if (!robot) continue;
    const cap = roomEff(cfg, Number(room.level || 1)).maxHours * 3600000, slots = Array.isArray(room.slots) ? room.slots : [];
    let totalDamage = 0, rate = 0;
    const parts: { iid: string; damage: number }[] = [], nextSlots = slots.map((slot: any) => slot ? { ...slot } : null);
    nextSlots.forEach((slot: any, index: number) => {
      if (!slot?.iid) return;
      const mon = byId.get(String(slot.iid)), monSpecies = mon && species.get(String(mon.minimon_id));
      if (!(Number(slot.pps) > 0) && mon && monSpecies) slot.pps = roomPowerPerSecond(mon, monSpecies, catalog, cfg);
      const pps = Number(slot.pps || 0), since = Number(slot.since || 0), robotSince = Number(robot.since || 0);
      if (!pps) return;
      if (since + cap > now) rate += pps * Number(cfg.dmgPer || .1);
      const from = Math.max(since, robotSince), until = Math.min(now, since + cap), damage = pps * Number(cfg.dmgPer || .1) * Math.max(0, until - from) / 1000;
      if (damage > 0) { parts.push({ iid: String(slot.iid), damage }); totalDamage += damage; }
    });
    const hp = Number(robot.hp || 0), dealt = Math.min(totalDamage, hp), scale = totalDamage > 0 ? dealt / totalDamage : 0;
    const damageMap: Record<string, number> = { ...(room.damage || {}) };
    parts.forEach((part) => { damageMap[part.iid] = Number(damageMap[part.iid] || 0) + part.damage * scale; });
    const left = Math.max(0, hp - dealt), destroyed = left <= .5;
    if (destroyed) {
      const min = Math.min(Number(cfg.rGMin || 0), Number(cfg.rGMax || 0)), max = Math.max(Number(cfg.rGMin || 0), Number(cfg.rGMax || 0));
      const gold = Math.round((min + Math.floor(Math.random() * (max - min + 1))) * roomMul(Number(cfg.upRGold || 0), Number(robot.lv || room.level || 1)) * Number(cfg.goldMul || 0));
      const xpTotal = Number(cfg.robotXp || 0) * roomMul(Number(cfg.upRXp || 0), Number(robot.lv || room.level || 1)) * Number(cfg.xpMul || 0);
      const awards = Object.entries(damageMap).flatMap(([iid, contribution]) => {
        const mon = byId.get(iid); if (!mon) return [];
        const xp = Math.floor(xpTotal * Number(contribution) / Math.max(1, Number(robot.max || 1)));
        return xp > 0 ? [roomXpAward(iid, xp, mon, species.get(String(mon.minimon_id)) || {}, catalog.battleRewardCfg || {})] : [];
      });
      events.push({ roomNo: room.room_no, expectedSince: Number(robot.since || 0), expectedHp: hp, robot: null, damage: {}, slots: nextSlots,
        gold, awards, report: { room: room.room_no, gold, xp: awards.reduce((sum, award) => sum + award.xp, 0), max: Number(robot.max || 0), minis: awards.length } });
    } else events.push({ roomNo: room.room_no, expectedSince: Number(robot.since || 0), expectedHp: hp,
      robot: { ...robot, hp: left, since: now }, damage: damageMap, slots: nextSlots, rate });
  }
  if (!events.length) return { robotReports: [], awards: [] };
  const { data, error } = await db.rpc('room_robot_sync_once', { p_player_id: playerId, p_events: events });
  if (error) throw new Error(error.message);
  return data || { robotReports: [], awards: [] };
}
async function getTrainingRoomState(db: ReturnType<typeof supabaseAdmin>, playerId: string, catalog: Record<string, any>) {
  const { error: ensureError } = await db.rpc('room_ensure_once', { p_player_id: playerId });
  if (ensureError) throw new Error(ensureError.message);
  const { data: rooms, error } = await db.from('training_rooms').select('*').eq('player_id', playerId).order('room_no');
  if (error) throw new Error(error.message);
  const cfg = catalog.trainingRoomCfg || {}, templates = cfg.templates || [];
  const rows = rooms || [];
  const view = rows.map((room: Record<string, any>, index: number) => {
    const level = Number(room.level || 1), eff = roomEff(cfg, level), cost = level >= cfg.maxLv ? 0 : Math.round(cfg.upBase + cfg.upStep * (level - 1));
    const template = templates[Math.min(index, Math.max(0, templates.length - 1))] || {};
    const slots = Array.isArray(room.slots) ? room.slots : [null, null, null];
    const trans = Array.isArray(room.transport) ? room.transport : [];
    const robotLevel = Number(room.robot?.level || level);
    const robot = room.robot ? { hp: Math.round(Number(room.robot.hp || 0)), max: Number(room.robot.max || 0), lv: robotLevel, done: false,
      rate: slots.reduce((total: number, slot: any) => total + (slot && Number(slot.since || 0) + eff.maxHours * 3600000 > Date.now() ? Number(slot.pps || 0) * Number(cfg.dmgPer || .1) : 0), 0) } : null;
    return { no: room.room_no, trans: trans.map((entry: Record<string, any>) => ({ iid: entry.i, since: entry.s, left: entry.l, ready: entry.sum ? 1 : 0, sum: entry.sum || null })),
      ten: template.ten || `Phòng ${index + 1}`, imageId: template.imageId || '', biaId: template.biaId || '', moTa: template.moTa || '',
      slots: slots.slice(0, eff.slots).map((slot: any) => slot ? { iid: slot.iid, since: slot.since, pps: slot.pps || 0 } : null),
      robot, robotShop: { price: Math.round(cfg.robotPrice * roomMul(cfg.upRPrice, robotLevel)), hp: Math.round(cfg.robotHp * roomMul(cfg.upRHp, robotLevel)),
        goldMin: Math.round(cfg.rGMin * roomMul(cfg.upRGold, robotLevel) * cfg.goldMul), goldMax: Math.round(cfg.rGMax * roomMul(cfg.upRGold, robotLevel) * cfg.goldMul),
        xp: Math.round(cfg.robotXp * roomMul(cfg.upRXp, robotLevel) * cfg.xpMul) },
      furn: room.furniture || [], xpHour: Math.round(cfg.xpHour * roomMul(cfg.upRXp, level) * cfg.xpMul), lv: eff.lv, maxLv: cfg.maxLv,
      speed: eff.speed, itemPct: eff.itemPct, goldMul: eff.goldMul, maxHours: eff.maxHours, nslots: eff.slots, upCost: cost,
      next: cost ? roomEff(cfg, level + 1) : null };
  });
  return { rooms: view, furnCat: ROOM_FURNITURE.map((furniture) => ({ ...furniture, price: cfg.furnPrice, pct: cfg.furnPct })),
    nextCost: Math.round(cfg.base + cfg.step * rows.length), cfg: { speed: cfg.speed, itemPct: cfg.itemPct, maxHours: cfg.maxHours, slots: 2, syncMin: cfg.syncMin }, now: Date.now() };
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
      grow: state.grow ?? mon.grow ?? '', gd: state.gd ?? 0, evoLev: state.evoLev || mon.evoLev || 0, iv: state.iv || '', holdItem: state.holdItem || '',
      ability: state.ability || '', dan: state.dan || '', restUntil: epochMillis(state.restUntil), restSev: state.restSev || 1,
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
// Giống abPool_ (GAS): hợp Rule, Weight > 0, và nằm trong AbilityOnly nếu loài có khai (danh sách sai hết thì bỏ qua).
function abilityPool(catalog: Record<string, any>, mon: Record<string, any>, excludeId = '') {
  let pool: Record<string, any>[] = (catalog.abilities || []).filter((ability: Record<string, any>) =>
    Number(ability.weight) > 0 && abilityAllowed(String(ability.rule || ''), mon));
  const only: string[] | undefined = catalog.abilityOnly?.[String(mon.id || '').toLowerCase()];
  const limited = only ? pool.filter((ability) => only.includes(ability.id)) : [];
  if (limited.length) pool = limited;
  return pool.filter((ability) => ability.id !== excludeId);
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

async function assertRpgUnlocked(db: ReturnType<typeof supabaseAdmin>, playerId: string, instanceId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(instanceId)) return;
  const { data, error } = await db.from('game_mode_runs').select('snapshot,started_at')
    .eq('player_id', playerId).eq('mode', 'rpg').eq('status', 'Active').limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  const snapshot = data?.snapshot || {};
  const rawActivityAt = Number(snapshot.lastActivityAt ?? snapshot.startedAt ?? 0);
  const activityAt = Number.isFinite(rawActivityAt) && rawActivityAt > 0
    ? rawActivityAt : Date.parse(String(data?.started_at || ''));
  const isFresh = !activityAt || Date.now() - activityAt < 6 * 60 * 60 * 1000;
  if (isFresh && snapshot.mode === 'rpg' && String(snapshot.iid) === instanceId) {
    throw new Error('Minimon này đang trong chuyến Phiêu lưu. Hãy kết thúc hoặc rút lui trước khi thay đổi.');
  }
}

async function assertHubUnlocked(db: ReturnType<typeof supabaseAdmin>, playerId: string, instanceId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(instanceId)) return;
  const { data, error } = await db.from('reward_hub').select('id')
    .eq('player_id', playerId).eq('status', 'Pending')
    .contains('xp_instance_ids', [instanceId]).limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  if (data) throw new Error('Minimon này còn thưởng chờ nhận ở Trung tâm vận chuyển. Hãy vào tab Trung tâm bấm Nhận trước.');
}

async function assertGcUnlocked(db: ReturnType<typeof supabaseAdmin>, playerId: string, instanceId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(instanceId)) return;
  const { data, error } = await db.from('gc_pool').select('pool_id')
    .eq('owner_id', playerId).eq('instance_id', instanceId).eq('status', 'Active').limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  if (data) throw new Error('Minimon này đang ở trong pool Global Champion. Hãy gỡ khỏi pool trước.');
}

export async function POST(request: NextRequest) {
  try {
    const { fn, args = [] } = await request.json();
    if (!['bootstrap', 'dungeonInfo', 'dungeonStart', 'dungeonFinish', 'startStage', 'finishStage', 'endlessInfo', 'startEndless', 'finishEndless', 'gcStatus', 'gcJoin', 'gcStart', 'gcFinish', 'gcWithdraw', 'raidInfo', 'raidStart', 'raidRecall', 'raidClaim', 'roomState', 'roomEnter', 'roomLeave', 'roomPrepare', 'roomCollect', 'roomSync', 'roomBuyRobot', 'roomBuy', 'roomUpgrade', 'roomBuyFurn', 'actionInfo', 'actionStart', 'actionFinish', 'saveTeam', 'goldLog', 'renameMinimon', 'releaseMinimon', 'buyMinimon', 'buyItem', 'expandInventory', 'holdSet', 'learnMove', 'changeIv', 'useConsumable', 'evolve', 'gachaStatus', 'gachaRoll', 'hubList', 'hubClaim', 'rpgStart', 'rpgAct', 'tsStatus', 'tsSaveTeam', 'tsAutoTeam', 'tsStart', 'tsFinish', 'tdStatus', 'tdStart', 'tdFinish', 'tdQuit'].includes(fn)) {
      return NextResponse.json({ success: false, message: `Chức năng “${String(fn)}” chưa được chuyển sang máy chủ Vercel.` }, { status: 501 });
    }

    const token = request.cookies.get('minimon_session')?.value || '';
    if (!token) return NextResponse.json({ success: false, code: 'SESSION', message: 'Phiên đăng nhập đã hết hạn.' });
    const db = supabaseAdmin();
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const { data: session } = await db.from('player_sessions').select('player_id,expires_at').eq('token_hash', tokenHash).maybeSingle();
    if (!session || new Date(session.expires_at).getTime() <= Date.now()) return NextResponse.json({ success: false, code: 'SESSION', message: 'Phiên đăng nhập đã hết hạn.' });
    const gameModeFns = ['rpgStart','rpgAct','tsStatus','tsSaveTeam','tsAutoTeam','tsStart','tsFinish','tdStatus','tdStart','tdFinish','tdQuit'];
    if (gameModeFns.includes(fn)) {
      const result = await handleGameModeCall(db, session.player_id, fn, args);
      return NextResponse.json(result, { status: result?.success === false && result?.code !== 'NORUN' ? 400 : 200 });
    }

    if (['actionStart','dungeonStart','gcJoin','gcStart','releaseMinimon','holdSet','learnMove','changeIv','useConsumable','evolve'].includes(fn)) {
      const instanceId = String(fn === 'useConsumable' ? args[2] || '' : args[1] || '');
      if (instanceId) await assertNotBusyInRoom(db, session.player_id, [instanceId]);
    }
    if (['releaseMinimon','holdSet','learnMove','changeIv','evolve'].includes(fn)) {
      const instanceId = String(args[1] || '');
      if (instanceId) await assertRpgUnlocked(db, session.player_id, instanceId);
    }
    if (['releaseMinimon','holdSet','learnMove','changeIv','useConsumable','evolve'].includes(fn)) {
      const instanceId = String(fn === 'useConsumable' ? args[2] || '' : args[1] || '');
      if (instanceId) await assertHubUnlocked(db, session.player_id, instanceId);
    }
    if (['releaseMinimon','useConsumable','evolve'].includes(fn)) {
      const instanceId = String(fn === 'useConsumable' ? args[2] || '' : args[1] || '');
      if (instanceId) await assertGcUnlocked(db, session.player_id, instanceId);
    }
    if (fn === 'dungeonStart') {
      const instanceId = String(args[1] || '');
      if (instanceId) {
        await assertHubUnlocked(db, session.player_id, instanceId);
      }
    }
    if (fn === 'gcJoin') {
      const instanceId = String(args[1] || '');
      if (instanceId) await assertHubUnlocked(db, session.player_id, instanceId);
    }
    if (fn === 'saveTeam' && Array.isArray(args[1])) {
      const teamIds = args[1].map(String);
      await assertNotBusyInRoom(db, session.player_id, teamIds);
      await Promise.all(teamIds.map((id) => assertHubUnlocked(db, session.player_id, id)));
    }
    if (fn === 'hubList') {
      const [catalog, { data: pendingRows, error: pendingError }, { data: claimedRows, error: claimedError }] = await Promise.all([
        loadGameCatalog(),
        db.from('reward_hub').select('id,mode,created_at,status,title,bundle,view,claimed_at')
          .eq('player_id', session.player_id).eq('status', 'Pending').order('created_at', { ascending: false }),
        db.from('reward_hub').select('id,mode,created_at,status,title,bundle,view,claimed_at')
          .eq('player_id', session.player_id).eq('status', 'Claimed').order('claimed_at', { ascending: false }).limit(20),
      ]);
      if (pendingError || claimedError) throw new Error(pendingError?.message || claimedError?.message);
      const mapHubRow = (row: any) => ({
        id: String(row.id), mode: String(row.mode), at: new Date(row.created_at).getTime(),
        status: String(row.status), title: String(row.title || row.mode),
        claimedAt: row.claimed_at ? new Date(row.claimed_at).getTime() : 0,
        view: row.view || null, gold: Number(row.bundle?.gold || 0),
      });
      const pending = pendingRows || [], claimed = claimedRows || [];
      return NextResponse.json({
        success: true, pending: pending.length,
        items: [...pending.map(mapHubRow), ...claimed.map(mapHubRow)],
        enabled: catalog.hubEnabled !== false, serverNow: Date.now(),
      });
    }
    if (fn === 'hubClaim') {
      const requested = args[1];
      let ids: string[] | null = null;
      if (Array.isArray(requested)) {
        ids = [...new Set(requested.map((id: unknown) => String(id || '')).filter(Boolean))];
        if (ids.some((id) => !/^[0-9a-f-]{36}$/i.test(id))) throw new Error('Mã phần thưởng không hợp lệ.');
      }
      const [catalog, { data: owned, error: ownedError }] = await Promise.all([
        loadGameCatalog(),
        db.from('player_minimon').select('instance_id,minimon_id').eq('player_id', session.player_id),
      ]);
      if (ownedError) throw new Error(ownedError.message);
      const species = new Map<string, Record<string, any>>((catalog.minimon || []).map((mon: Record<string, any>) => [String(mon.id), mon]));
      const baseStats: Record<string, Record<string, number>> = {};
      (owned || []).forEach((entry: any) => {
        const sp = species.get(String(entry.minimon_id));
        if (!sp) return;
        baseStats[String(entry.instance_id)] = {
          hp: Number(sp.hp_base || 0), atk: Number(sp.atk_base || 0), def: Number(sp.def_base || 0),
          satk: Number(sp.satk_base ?? sp.atk_base ?? 0), sdef: Number(sp.sdef_base ?? sp.def_base ?? 0),
          spe: Number(sp.spe_base || 0),
        };
      });
      const cfg = catalog.battleRewardCfg || {};
      const candy = (catalog.items || []).find((item: Record<string, any>) => item.kind === 'lvup');
      const { data: claimed, error: claimError } = await db.rpc('hub_claim_once', {
        p_player_id: session.player_id,
        p_ids: ids,
        p_xp_config: {
          startLevel: Number(cfg.startLevel || 5), maxLevel: Number(cfg.maxLevel || 50),
          xpBase: Number(cfg.xpBase || 100), xpGrowth: Number(cfg.xpGrowth || 30),
          levelBonus: cfg.levelBonus || { start: 20, step: 10, hpMul: 10, mul: 1 },
        },
        p_base_stats: baseStats,
        p_xp_charge: Number(cfg.xpCharge || 200),
        p_candy_id: candy?.id || 'LVUP',
      });
      if (claimError || !claimed) throw new Error(claimError?.message || 'Không nhận được thưởng Trung tâm.');
      return NextResponse.json(claimed);
    }
    if (fn === 'roomState') {
      const catalog = await loadGameCatalog(), robotSync = await syncTrainingRobots(db, session.player_id, catalog), state = await getTrainingRoomState(db, session.player_id, catalog);
      return NextResponse.json({ success: true, ...state, ...robotSync });
    }
    if (fn === 'roomEnter') {
      const roomNo = Math.floor(Number(args[1])), instanceId = String(args[2] || ''), catalog = await loadGameCatalog(), robotSync = await syncTrainingRobots(db, session.player_id, catalog);
      if (instanceId) {
        await assertNotBusyInRoom(db, session.player_id, [instanceId]);
        await assertHubUnlocked(db, session.player_id, instanceId);
      }
      const cfg = catalog.trainingRoomCfg || {};
      const [{ data: mon, error: monError }, { data: room, error: roomError }] = await Promise.all([
        db.from('player_minimon').select('*').eq('player_id', session.player_id).eq('instance_id', instanceId).maybeSingle(),
        db.from('training_rooms').select('level').eq('player_id', session.player_id).eq('room_no', roomNo).maybeSingle(),
      ]);
      if (monError || roomError) throw new Error(monError?.message || roomError?.message);
      const species = (catalog.minimon || []).find((item: Record<string, any>) => item.id === mon?.minimon_id);
      if (!mon || !species || !room) throw new Error('Không tìm thấy Minimon hoặc phòng.');
      const pps = roomPowerPerSecond(mon, species, catalog, cfg);
      const { error } = await db.rpc('room_enter_once', { p_player_id: session.player_id, p_room_no: roomNo, p_instance_id: instanceId, p_slot3_level: Number(cfg.slot3Lv || 3), p_pps: pps });
      if (error) throw new Error(error.message);
      return NextResponse.json({ success: true, ...await getTrainingRoomState(db, session.player_id, catalog), ...robotSync, message: 'Đã cho Minimon vào phòng.' });
    }
    if (fn === 'roomLeave') {
      const instanceId = String(args[1] || ''), catalog = await loadGameCatalog(), robotSync = await syncTrainingRobots(db, session.player_id, catalog);
      const { error } = await db.rpc('room_leave_once', { p_player_id: session.player_id, p_instance_id: instanceId });
      if (error) throw new Error(error.message);
      return NextResponse.json({ success: true, ...await getTrainingRoomState(db, session.player_id, catalog), ...robotSync, message: 'Minimon đang vận chuyển về. Bấm “Nhận thu hoạch” để nhận kết quả.' });
    }
    if (fn === 'roomSync') {
      const catalog = await loadGameCatalog(), robotSync = await syncTrainingRobots(db, session.player_id, catalog), state = await getTrainingRoomState(db, session.player_id, catalog);
      return NextResponse.json({ success: true, ...state, ...robotSync });
    }
    if (fn === 'roomBuyRobot') {
      const roomNo = Math.floor(Number(args[1])), catalog = await loadGameCatalog(), cfg = catalog.trainingRoomCfg || {};
      const { data: room, error: roomError } = await db.from('training_rooms').select('level').eq('player_id', session.player_id).eq('room_no', roomNo).maybeSingle();
      if (roomError || !room) throw new Error(roomError?.message || 'Không tìm thấy phòng.');
      const level = Math.min(Number(room.level || 1), Number(cfg.maxLv || 5));
      const price = Math.round(Number(cfg.robotPrice || 100) * roomMul(Number(cfg.upRPrice || 0), level));
      const hp = Math.round(Number(cfg.robotHp || 195000) * roomMul(Number(cfg.upRHp || 0), level));
      const { data, error } = await db.rpc('room_buy_robot_once', { p_player_id: session.player_id, p_room_no: roomNo, p_price: price, p_hp: hp, p_level: level });
      if (error || !data) throw new Error(error?.message || 'Không lắp được Robot luyện tập.');
      return NextResponse.json({ success: true, ...await getTrainingRoomState(db, session.player_id, catalog), gold: data.gold,
        message: `Đã lắp Robot luyện tập (${hp} máu) vào phòng ${roomNo} (-${price} xu).` });
    }
    if (fn === 'roomPrepare') {
      const catalog = await loadGameCatalog(), cfg = catalog.trainingRoomCfg || {};
      const { data: rooms, error } = await db.from('training_rooms').select('room_no,level,transport,furniture').eq('player_id', session.player_id);
      if (error) throw new Error(error.message);
      const [{ data: owned, error: ownedError }, { data: player, error: playerError }] = await Promise.all([
        db.from('player_minimon').select('*').eq('player_id', session.player_id),
        db.from('players').select('gold').eq('id', session.player_id).single(),
      ]);
      if (ownedError || playerError) throw new Error(ownedError?.message || playerError?.message);
      const ownedById = new Map<string, any>((owned || []).map((entry) => [String(entry.instance_id), entry]));
      const speciesById = new Map<string, Record<string, any>>((catalog.minimon || []).map((mon: Record<string, any>) => [String(mon.id), mon]));
      const prepared: Record<string, any>[] = [], now = Date.now(); let expectedGold = Number(player?.gold || 0);
      for (const room of rooms || []) {
        const effect = roomEff(cfg, Number(room.level || 1));
        for (const entry of Array.isArray(room.transport) ? room.transport : []) {
          if (entry.sum) { expectedGold += Number(entry.sum.gold || 0); continue; }
          const elapsedMs = Math.max(0, Number(entry.l || now) - Number(entry.s || now));
          const effectiveMs = Math.min(elapsedMs, effect.maxHours * 3600000), rolls = Math.floor(effectiveMs / 3600000);
          const mon = ownedById.get(String(entry.i)), species = mon ? speciesById.get(String(mon.minimon_id)) || {} : {};
          const recovered = mon ? roomRecover(mon.state || {}, species, Number(mon.level || 5), effectiveMs * (effect.speed - 1), Number(entry.l || now), catalog, cfg) : { summary: {}, save: {} };
          const sum: Record<string, any> = { elapsedMs, effectiveMs, capped: elapsedMs > effectiveMs, speed: effect.speed,
            ...recovered.summary, rolls, pct: effect.itemPct, items: [], gold: Number(entry.rg || 0), goldTotal: null, awards: [], iid: String(entry.i) };
          if (Object.keys(recovered.save).length) sum.recovery = recovered.save;
          if (rolls > 0 && effect.itemPct > 0) {
            const pool = (catalog.items || []).filter((item: Record<string, any>) => Number(item.tyLe || 0) > 0), total = pool.reduce((n: number, item: Record<string, any>) => n + Number(item.tyLe), 0), got = new Map<string, any>();
            for (let i = 0; i < rolls; i++) if (Math.random() * 100 < effect.itemPct && total > 0) {
              let pick = Math.random() * total, chosen = pool[pool.length - 1];
              for (const item of pool) { pick -= Number(item.tyLe); if (pick < 0) { chosen = item; break; } }
              const previous = got.get(String(chosen.id)) || { id: String(chosen.id), ten: chosen.ten || chosen.id, n: 0 };
              previous.n++; got.set(previous.id, previous);
            }
            sum.items = [...got.values()];
          }
          if (rolls > 0 && Number(cfg.goldMax || 0) > 0) {
            const low = Math.min(Number(cfg.goldMin || 0), Number(cfg.goldMax)), high = Math.max(Number(cfg.goldMin || 0), Number(cfg.goldMax));
            for (let i = 0; i < rolls; i++) sum.gold += Math.round((low + Math.floor(Math.random() * (high - low + 1))) * effect.goldMul * Number(cfg.goldMul || 0));
          }
          if (rolls > 0 && Number(cfg.xpHour || 0) > 0) sum.xpHour = Math.round(Number(cfg.xpHour) * roomMul(Number(cfg.upRXp || 0), Number(entry.lv || room.level || 1)) * Number(cfg.xpMul || 0)) * rolls;
          if (sum.xpHour > 0 && mon) sum.awards = [roomXpAward(String(entry.i), sum.xpHour, mon, species, catalog.battleRewardCfg || {})];
          if (effectiveMs >= 3600000 && Array.isArray(room.furniture) && room.furniture.length) {
            const furniture = room.furniture.map((id: string) => ROOM_FURNITURE.find((item) => item.id === id)).filter(Boolean) as typeof ROOM_FURNITURE;
            sum.furn = furniture.map((item) => ({ ten: item.ten, icon: item.icon, stats: item.stats })); sum.furnPct = Number(cfg.furnPct || 0);
          }
          sum.goldTotal = expectedGold + sum.gold; expectedGold = sum.goldTotal;
          prepared.push({ i: String(entry.i), sum });
        }
      }
      const { error: saveError } = await db.rpc('room_prepare_once', { p_player_id: session.player_id, p_sums: prepared });
      if (saveError) throw new Error(saveError.message);
      return NextResponse.json({ success: true, ...await getTrainingRoomState(db, session.player_id, catalog) });
    }
    if (fn === 'roomCollect') {
      const catalog = await loadGameCatalog(), rewardCfg = catalog.battleRewardCfg || {};
      const { data, error } = await db.rpc('room_collect_once', { p_player_id: session.player_id,
        p_xp_base: Number(rewardCfg.xpBase || 100), p_xp_growth: Number(rewardCfg.xpGrowth || 30),
        p_start_level: Number(rewardCfg.startLevel || 5), p_max_level: Number(rewardCfg.maxLevel || 50),
        p_bonus: rewardCfg.levelBonus || { start: 20, step: 10, hpMul: 10, mul: 1 },
        p_base_stats: Object.fromEntries((catalog.minimon || []).map((mon: Record<string, any>) => [String(mon.id), { hp: mon.hp_base, atk: mon.atk_base,
          def: mon.def_base, satk: mon.satk_base, sdef: mon.sdef_base, spe: mon.spe_base }])) });
      if (error || !data) throw new Error(error?.message || 'Không nhận được thu hoạch.');
      const [{ data: player }, { data: owned, error: ownedError }, { data: items, error: itemsError }] = await Promise.all([
        db.from('players').select('gold').eq('id', session.player_id).single(),
        db.from('player_minimon').select('*').eq('player_id', session.player_id).order('acquired_at'),
        db.from('player_items').select('item_id,quantity').eq('player_id', session.player_id),
      ]);
      if (ownedError || itemsError) throw new Error(ownedError?.message || itemsError?.message);
      return NextResponse.json({ success: true, ...data, inventory: mapInventory(owned || [], session.player_id, catalog),
        myItems: Object.fromEntries((items || []).map((item) => [item.item_id, item.quantity])), gold: player?.gold ?? 0,
        ...await getTrainingRoomState(db, session.player_id, catalog) });
    }
    if (fn === 'roomBuy') {
      const catalog = await loadGameCatalog(), cfg = catalog.trainingRoomCfg || {};
      const { data, error } = await db.rpc('room_buy_once', { p_player_id: session.player_id, p_base: Number(cfg.base || 500), p_step: Number(cfg.step || 200) });
      if (error || !data) throw new Error(error?.message || 'Không mua được phòng tập.');
      const state = await getTrainingRoomState(db, session.player_id, catalog);
      return NextResponse.json({ success: true, ...state, gold: data.gold, message: `Đã mua phòng thứ ${data.roomNo} (-${data.cost} xu).` });
    }
    if (fn === 'roomUpgrade') {
      const roomNo = Math.floor(Number(args[1])), catalog = await loadGameCatalog(), cfg = catalog.trainingRoomCfg || {};
      const { data, error } = await db.rpc('room_upgrade_once', { p_player_id: session.player_id, p_room_no: roomNo,
        p_up_base: Number(cfg.upBase || 400), p_up_step: Number(cfg.upStep || 400), p_max_level: Number(cfg.maxLv || 5) });
      if (error || !data) throw new Error(error?.message || 'Không nâng cấp được phòng.');
      const state = await getTrainingRoomState(db, session.player_id, catalog);
      return NextResponse.json({ success: true, ...state, gold: data.gold, message: `Phòng ${roomNo} lên cấp ${data.level} (-${data.cost} xu).` });
    }
    if (fn === 'roomBuyFurn') {
      const roomNo = Math.floor(Number(args[1])), furnitureId = String(args[2] || ''), catalog = await loadGameCatalog();
      const furniture = ROOM_FURNITURE.find((entry) => entry.id === furnitureId);
      if (!furniture) throw new Error('Nội thất không hợp lệ.');
      const { data, error } = await db.rpc('room_buy_furn_once', { p_player_id: session.player_id, p_room_no: roomNo,
        p_furn_id: furnitureId, p_price: Number(catalog.trainingRoomCfg?.furnPrice || 1500) });
      if (error || !data) throw new Error(error?.message || 'Không lắp được nội thất.');
      const state = await getTrainingRoomState(db, session.player_id, catalog);
      return NextResponse.json({ success: true, ...state, gold: data.gold, message: `Đã lắp ${furniture.ten} vào phòng ${roomNo} (-${catalog.trainingRoomCfg?.furnPrice || 1500} xu).` });
    }
    if (fn.startsWith('action')) {
      const now = new Date();
      const tierInfo: Record<string, { rarity: string; reward: number }> = {
        easy: { rarity: 'Common', reward: 20 }, medium: { rarity: 'Rare', reward: 50 },
        hard: { rarity: 'Ultra', reward: 100 }, terror: { rarity: 'Legend', reward: 150 },
      };
      // Khoá 24 giờ theo từng Minimon, suy ra từ các trận đã kết thúc (giống sheet ActionLock bên Apps Script).
      const actionCooldowns = async () => {
        const { data, error } = await db.from('action_battles').select('instance_id,ended_at')
          .eq('player_id', session.player_id).neq('status', 'active')
          .gt('ended_at', new Date(now.getTime() - 86_400_000).toISOString());
        if (error) throw new Error(error.message);
        const until: Record<string, number> = {};
        for (const row of data || []) {
          const at = Date.parse(row.ended_at) + 86_400_000, id = String(row.instance_id);
          if (at > (until[id] || 0)) until[id] = at;
        }
        return Object.entries(until).map(([iid, at]) => ({ iid, until: at }));
      };
      const actionTickets = async () => {
        const { data: player, error } = await db.from('players').select('action_tickets,action_ticket_at').eq('id', session.player_id).single();
        if (error || !player) throw new Error(error?.message || 'Không tìm thấy người chơi.');
        const stored = Math.max(0, Math.min(5, Number(player.action_tickets ?? 5)));
        let tickets = stored;
        let anchor = Date.parse(player.action_ticket_at || '') || now.getTime();
        if (tickets < 5) {
          const gained = Math.floor(Math.max(0, now.getTime() - anchor) / 7200_000);
          tickets = Math.min(5, tickets + gained);
          anchor = tickets === 5 ? now.getTime() : anchor + gained * 7200_000;
        } else anchor = now.getTime();
        return { stored, state: { tickets, maxTickets: 5, regenMs: 7200_000,
          nextAt: tickets < 5 ? anchor + 7200_000 : 0, serverNow: now.getTime() } };
      };
      if (fn === 'actionInfo') {
        const { state } = await actionTickets();
        return NextResponse.json({ success: true, ...state, cooldowns: await actionCooldowns() });
      }
      if (fn === 'actionStart') {
        const instanceId = String(args[1] || ''), tierKey = String(args[2] || ''), tier = tierInfo[tierKey];
        const requestId = String(args[3] || '');
        if (!tier) throw new Error('Mức đấu không hợp lệ.');
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
          throw new Error('Mã yêu cầu bắt đầu trận không hợp lệ. Vui lòng thử lại.');
        }
        const catalog = await loadGameCatalog();
        const pool = (catalog.minimon || []).filter((mon: Record<string, any>) => String(mon.doHiem || '').toLowerCase() === tier.rarity.toLowerCase());
        if (!pool.length) throw new Error(`Chưa có đối thủ hạng ${tier.rarity} trong catalog.`);
        const foe = pool[Math.floor(Math.random() * pool.length)];
        // Gửi lặp cùng mã yêu cầu thì để RPC trả lại đúng trận cũ; trận mới phải qua kiểm tra trận dở và khoá 24 giờ.
        const { data: repeat, error: repeatError } = await db.from('action_battles').select('run_id')
          .eq('player_id', session.player_id).eq('request_id', requestId).maybeSingle();
        if (repeatError) throw new Error(repeatError.message);
        if (!repeat) {
          const { data: open, error: openError } = await db.from('action_battles').select('run_id,started_at')
            .eq('player_id', session.player_id).eq('status', 'active');
          if (openError) throw new Error(openError.message);
          if ((open || []).some((run: Record<string, any>) => now.getTime() - Date.parse(run.started_at) < 600_000)) {
            throw new Error('Bạn đang có trận 1vs1 chưa kết thúc.');
          }
          if (open?.length) {
            const { error: closeError } = await db.from('action_battles').update({ status: 'quit', ended_at: now.toISOString() })
              .eq('player_id', session.player_id).eq('status', 'active');
            if (closeError) throw new Error(closeError.message);
          }
          const locked = (await actionCooldowns()).find((item) => item.iid === instanceId);
          if (locked) throw new Error(`Minimon đang hồi sau trận 1vs1. Có thể đấu lại sau ${Math.ceil((locked.until - now.getTime()) / 60_000)} phút.`);
        }
        const { data, error } = await db.rpc('action_battle_start', {
          p_player_id: session.player_id,
          p_instance_id: instanceId,
          p_tier: tierKey,
          p_foe_minimon_id: String(foe.id),
          p_request_id: requestId,
        });
        if (error || !data) throw new Error(error?.message || 'Không thể bắt đầu trận 1vs1.');
        return NextResponse.json({ ...data, foeId: data.foeId || foe.id, cooldowns: await actionCooldowns() });
      }
      const runId = String(args[1] || ''), outcome = String(args[2] || '').toLowerCase();
      // Hòa: RPC ghi trận là 'quit' (không cần migration), sau đó hoàn lại lượt đúng một lần.
      const draw = outcome === 'draw';
      const { data, error } = await db.rpc('action_battle_finish', { p_player_id: session.player_id, p_run_id: runId, p_outcome: draw ? 'quit' : outcome });
      if (error || !data) throw new Error(error?.message || 'Không thể kết thúc trận 1vs1.');
      let refunded = false;
      if (draw && !data.duplicate) {
        const { stored } = await actionTickets();
        if (stored < 5) {
          const { error: refundError } = await db.from('players').update({ action_tickets: stored + 1 })
            .eq('id', session.player_id).eq('action_tickets', stored);
          if (refundError) throw new Error(refundError.message);
          refunded = true;
        }
      }
      const { state } = await actionTickets();
      return NextResponse.json({ ...data, ...state, result: draw ? 'draw' : data.result, refunded, cooldowns: await actionCooldowns() });
    }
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
      const abilities = abilityPool(catalog, mon);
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
    if (fn === 'endlessInfo') {
      const catalog = await loadGameCatalog(), cfg = catalog.endlessCfg || { on: true, cdMin: 60 };
      const { data: profile, error } = await db.from('endless_profiles').select('last_start,best_wave,runs').eq('player_id', session.player_id).maybeSingle();
      if (error) throw new Error(error.message);
      const now = Date.now(), cdLeft = Math.max(0, epochMillis(profile?.last_start) + Number(cfg.cdMin || 0) * 60000 - now);
      return NextResponse.json({ success: true, on: cfg.on, serverNow: now, cdLeft, best: Number(profile?.best_wave || 0), runs: Number(profile?.runs || 0), cfg });
    }
    if (fn === 'gcStatus') {
      const catalog = await loadGameCatalog(), cfg = catalog.globalChampionCfg || {};
      const [{ data: pool, error: poolError }, { data: latestFight, error: fightError }, { data: itemRows, error: itemError }] = await Promise.all([
        db.from('gc_pool').select('*').eq('status', 'Active').order('joined_at'),
        db.from('gc_fights').select('started_at').eq('player_id', session.player_id).order('started_at', { ascending: false }).limit(1).maybeSingle(),
        db.from('player_items').select('item_id,quantity').eq('player_id', session.player_id),
      ]);
      if (poolError || fightError || itemError) throw new Error(poolError?.message || fightError?.message || itemError?.message);
      const mine = (pool || []).filter((entry) => entry.owner_id === session.player_id).map((entry) => ({ id: entry.pool_id, iid: entry.instance_id,
        sid: entry.minimon_id, lv: entry.level, style: entry.style, buff: entry.buff_item_id || '', buffUsed: entry.buff_used ? 1 : 0,
        joinedAt: new Date(entry.joined_at).getTime(), fights: entry.fights, wins: entry.wins, losses: entry.losses,
        gold: entry.gold_acc, xp: entry.xp_acc, hourFights: entry.hour_fights, nick: entry.nickname || '' }));
      const itemCounts = Object.fromEntries((itemRows || []).map((row) => [row.item_id, Number(row.quantity)]));
      const buffs = (catalog.items || []).filter((item: Record<string, any>) => item.kind === 'buff' && /^(hp|atk|def|satk|sdef|spe|crit)$/.test(item.chiSo) && Number(itemCounts[item.id] || 0) > 0)
        .map((item: Record<string, any>) => ({ id: item.id, ten: item.ten, n: itemCounts[item.id], k: item.chiSo, m: item.giaTri }));
      const cdMin = Number(cfg.cdMin || 60), readyAt = epochMillis(latestFight?.started_at) + cdMin * 60000;
      return NextResponse.json({ success: true, enabled: cfg.on !== false, cfg: { maxPool: cfg.maxPool || 3, cdMin, gap: cfg.gap || 3, hourCap: cfg.hourCap || 6 },
        mine, poolSize: (pool || []).length, readyAt, buffs, styles: { atk: 'Tấn công toàn lực', run: 'Đánh rồi rút', spell: 'Pháp sư' }, serverNow: Date.now() });
    }
    if (fn === 'gcJoin') {
      const instanceId = String(args[1] || ''), styleRaw = String(args[2] || 'atk'), buffId = String(args[3] || '');
      const style = ['atk', 'run', 'spell'].includes(styleRaw) ? styleRaw : 'atk';
      const catalog = await loadGameCatalog(), cfg = catalog.globalChampionCfg || { on: true, maxPool: 3 };
      if (!cfg.on) throw new Error('Global Champion đang tắt.');
      const [{ data: minimon, error: monError }, { data: pool, error: poolError }] = await Promise.all([
        db.from('player_minimon').select('instance_id,minimon_id,level,nickname').eq('player_id', session.player_id).eq('instance_id', instanceId).maybeSingle(),
        db.from('gc_pool').select('instance_id').eq('owner_id', session.player_id).eq('status', 'Active'),
      ]);
      if (monError || poolError) throw new Error(monError?.message || poolError?.message);
      if (!minimon) throw new Error('Không tìm thấy Minimon.');
      if ((pool || []).length >= cfg.maxPool) throw new Error(`Mỗi người chỉ đưa tối đa ${cfg.maxPool} Minimon vào Global Champion.`);
      if ((pool || []).some((entry) => entry.instance_id === instanceId)) throw new Error('Minimon này đã ở trong pool.');
      if (buffId) {
        const buff = (catalog.items || []).find((entry: Record<string, any>) => entry.id === buffId && entry.kind === 'buff');
        if (!buff) throw new Error('Vật phẩm BUFF không hợp lệ.');
      }
      const poolId = crypto.randomUUID();
      const { error: joinError } = await db.rpc('gc_join_once', { p_pool_id: poolId, p_player_id: session.player_id, p_instance_id: instanceId,
        p_minimon_id: minimon.minimon_id, p_level: minimon.level, p_style: style, p_buff_id: buffId, p_nickname: minimon.nickname || '', p_max_pool: cfg.maxPool });
      if (joinError) throw new Error(joinError.message);
      const { data: itemRows, error: itemsError } = await db.from('player_items').select('item_id,quantity').eq('player_id', session.player_id);
      if (itemsError) throw new Error(itemsError.message);
      return NextResponse.json({ success: true, id: poolId, myItems: Object.fromEntries((itemRows || []).map((row) => [row.item_id, Number(row.quantity)])) });
    }
    if (fn === 'gcStart') {
      const instanceId = String(args[1] || ''), catalog = await loadGameCatalog(), cfg = catalog.globalChampionCfg || {};
      if (!cfg.on) throw new Error('Global Champion đang tắt.');
      const [{ data: challenger, error: challengerError }, { data: allPool, error: poolError }] = await Promise.all([
        db.from('player_minimon').select('*').eq('player_id', session.player_id).eq('instance_id', instanceId).maybeSingle(),
        db.from('gc_pool').select('*').eq('status', 'Active').neq('owner_id', session.player_id),
      ]);
      if (challengerError || poolError) throw new Error(challengerError?.message || poolError?.message);
      if (!challenger) throw new Error('Không tìm thấy Minimon.');
      const ownPool = await db.from('gc_pool').select('pool_id').eq('owner_id', session.player_id).eq('instance_id', instanceId).eq('status', 'Active').maybeSingle();
      if (ownPool.error) throw new Error(ownPool.error.message);
      if (ownPool.data) throw new Error('Minimon này đang ở trong pool Global Champion.');
      const level = Number(challenger.level || 1), candidates = (allPool || []).filter((entry) => Number(entry.level || 1) >= level - Number(cfg.gap || 0));
      const record = candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : null;
      let opponent: any, lv = level, style = 'atk', poolId: string | null = null, buffInfo: any = null, owner = '';
      const species = new Map<string, Record<string, any>>((catalog.minimon || []).map((mon: Record<string, any>) => [String(mon.id), mon]));
      if (record) {
        const { data: enemy, error: enemyError } = await db.from('player_minimon').select('*').eq('player_id', record.owner_id).eq('instance_id', record.instance_id).maybeSingle();
        if (enemyError) throw new Error(enemyError.message);
        if (!enemy) throw new Error('Đối thủ vừa rời pool. Hãy thử lại.');
        const sp = species.get(enemy.minimon_id) || {};
        const mapped = mapInventory([enemy], record.owner_id, catalog)[0];
        opponent = { ...mapped, nickname: enemy.nickname || sp.ten || enemy.minimon_id };
        lv = Math.min(Number(enemy.level || record.level), level + Number(cfg.gap || 0));
        style = record.style; poolId = record.pool_id; owner = record.owner_id;
        if (record.buff_item_id && !record.buff_used) {
          const buff = (catalog.items || []).find((item: Record<string, any>) => item.id === record.buff_item_id && item.kind === 'buff');
          if (buff) buffInfo = { stat: buff.chiSo, mult: buff.giaTri, ten: buff.ten };
        }
      } else {
        const eligible = (catalog.minimon || []).filter((mon: Record<string, any>) => mon.id && mon.hp_base);
        if (!eligible.length) throw new Error('Chưa có Minimon nào để tạo đối thủ NPC.');
        const sp = eligible[Math.floor(Math.random() * eligible.length)];
        style = ['atk', 'run', 'spell'][Math.floor(Math.random() * 3)];
        opponent = { instanceId: 'gc-npc', playerId: '', minimonId: sp.id, level, exp: 0, nickname: sp.ten,
          hp: sp.hp_base, atk: sp.atk_base, def: sp.def_base, satk: sp.satk_base, sdef: sp.sdef_base, spe: sp.spe_base,
          crit: sp.crit_base, grow: sp.grow, evoLev: sp.evoLev, move1: sp.move1, move2: sp.move2, holdItem: '', ability: '' };
      }
      const runId = crypto.randomUUID(), snapshot = { opponent: { poolId, instanceId: opponent.instanceId, minimonId: opponent.minimonId, level: lv, poolLevel: Number(record?.level || lv), style, owner, buff: buffInfo },
        challengerLevel: level, instanceId };
      const { data: started, error: startError } = await db.rpc('gc_start_once', { p_player_id: session.player_id, p_run_id: runId,
        p_instance_id: instanceId, p_pool_id: poolId, p_snapshot: snapshot, p_cd_min: Number(cfg.cdMin || 60),
        p_limit_sec: Number(cfg.limitSec || 150), p_use_buff: Boolean(buffInfo) });
      if (startError || !started) throw new Error(startError?.message || 'Không thể bắt đầu trận Global Champion.');
      return NextResponse.json({ ...started, phaseSec: Number(cfg.phaseSec || 10), dmgMul: Number(cfg.dmgMul || 1), opp: { inst: opponent, lv, realLv: Number(opponent.level || lv), style,
        styleName: ({ atk: 'Tấn công toàn lực', run: 'Đánh rồi rút', spell: 'Pháp sư' } as Record<string, string>)[style],
        npc: !record, buff: buffInfo, owner } });
    }
    if (fn === 'gcFinish') {
      const report = args[1] || {}, runId = String(args[2] || '');
      if (!/^[0-9a-f-]{36}$/i.test(runId)) throw new Error('Không tìm thấy mã lượt Global Champion.');
      const { data: run, error: runError } = await db.from('arena_runs').select('*').eq('player_id', session.player_id).eq('run_id', runId).maybeSingle();
      if (runError || !run || run.stage_id !== 'GC') throw new Error(runError?.message || 'Lượt Global Champion không tồn tại.');
      if (run.status !== 'Active' && run.finish_response) return NextResponse.json({ ...run.finish_response, duplicate: true });
      if (run.status !== 'Active') throw new Error('Lượt Global Champion đã kết thúc.');
      let result = ['win', 'quit'].includes(String(report.result)) ? String(report.result) : 'lose';
      const now = new Date(), elapsed = (now.getTime() - new Date(run.started_at).getTime()) / 1000;
      const [catalog, { data: mon, error: monError }] = await Promise.all([
        loadGameCatalog(), db.from('player_minimon').select('*').eq('player_id', session.player_id).eq('instance_id', run.snapshot?.instanceId).maybeSingle(),
      ]);
      if (monError || !mon) throw new Error(monError?.message || 'Không tìm thấy Minimon thách đấu.');
      const gcCfg = catalog.globalChampionCfg || {}, opponent = run.snapshot?.opponent || {};
      if (result === 'win' && elapsed < Number(gcCfg.minSec ?? 6) / 2) result = 'lose';
      const won = result === 'win', level = Math.max(1, Number(mon.level || 1));
      const gold = Math.round(Number(won ? gcCfg.atkGW : gcCfg.atkGL) * level);
      const ability = (catalog.abilities || []).find((item: Record<string, any>) => item.id === mon.state?.ability);
      const xpGain = Math.round((Number(won ? gcCfg.atkXW : gcCfg.atkXL) + level) * arenaAbilityGain(ability, 'xp', 'ts'));
      const rewardCfg = catalog.battleRewardCfg || {}, species = (catalog.minimon || []).find((item: Record<string, any>) => item.id === mon.minimon_id) || {};
      const fromLevel = Number(mon.level || 1), fromExp = Number(mon.experience || 0);
      let newLevel = fromLevel, exp = fromExp + xpGain, levelsGained = 0;
      while (newLevel < Number(rewardCfg.maxLevel || 50)) {
        const need = Math.max(1, Math.round(Number(rewardCfg.xpBase || 100) * Math.pow(1 + Number(rewardCfg.xpGrowth || 30) / 100, Math.max(0, newLevel - Number(rewardCfg.startLevel || 5)))));
        if (exp < need) break;
        exp -= need; newLevel++; levelsGained++;
      }
      if (newLevel >= Number(rewardCfg.maxLevel || 50)) exp = 0;
      const bonusCfg = rewardCfg.levelBonus || { start: 20, step: 10, hpMul: 10, mul: 1 };
      const gains: Record<string, number> = { hp: 0, atk: 0, def: 0, satk: 0, sdef: 0, spe: 0 };
      for (let lv = fromLevel + 1; lv <= newLevel; lv++) {
        const max = lv <= bonusCfg.start ? 1 : 1 + Math.floor((lv - bonusCfg.start - 1) / bonusCfg.step) + 1;
        Object.keys(gains).forEach((key) => { gains[key] += Math.floor(Math.random() * (max + 1)); });
      }
      gains.hp *= Number(bonusCfg.hpMul || 10);
      if (Number(bonusCfg.mul ?? 1) !== 1) Object.keys(gains).forEach((key) => { gains[key] = key === 'hp' ? Math.round(gains[key] * Number(bonusCfg.mul)) : Math.round(gains[key] * Number(bonusCfg.mul) * 10) / 10; });
      const state = { ...(mon.state || {}) }, stats: Record<string, number> = {};
      for (const key of Object.keys(gains)) {
        const base = Number(state[key] ?? species[`${key}_base`] ?? 0);
        stats[key] = key === 'hp' ? Math.round(base + gains[key]) : Math.round((base + gains[key]) * 1e6) / 1e6;
        if (gains[key]) state[key] = stats[key];
      }
      const units = [{ iid: mon.instance_id, kills: won ? 1 : 0, dealt: 0, taken: 0, xpGain, level: newLevel, exp,
        from: { level: fromLevel, exp: fromExp }, levelsGained, gains, stats, state }];
      const poolLevel = Math.max(1, Number(opponent.poolLevel || opponent.level || 1));
      const ownerWon = !won;
      const ownerGold = opponent.poolId ? Math.round(Number(ownerWon ? gcCfg.ownGW : gcCfg.ownGL) * poolLevel) : 0;
      const ownerXp = opponent.poolId ? Math.round(Number(ownerWon ? gcCfg.ownXW : gcCfg.ownXL) + poolLevel) : 0;
      const candy = (catalog.items || []).find((item: Record<string, any>) => item.kind === 'lvup');
      if (catalog.hubEnabled) {
        const queuedUnits = [{ iid: mon.instance_id, kills: won ? 1 : 0, dealt: 0, taken: 0, xpGain }];
        const response = {
          success: true, pending: true, result, reward: gold, killGold: gold, winGold: 0, abGold: 0,
          kills: won ? 1 : 0, units: queuedUnits, serverNow: now.getTime(), xpTotal: xpGain,
          xpCharge: Number(rewardCfg.xpCharge || 200), drop: null, turns: Math.round(elapsed), gc: true,
          gcHourCap: Number(gcCfg.hourCap || 6), ownerGold, ownerXp,
        };
        const view = {
          result, reward: gold, killGold: gold, winGold: 0, abGold: 0, kills: won ? 1 : 0,
          xpTotal: xpGain, turns: Math.round(elapsed), drop: null, units: queuedUnits, gc: 1,
        };
        const { data: queued, error: queueError } = await db.rpc('arena_finish_hub_once', {
          p_player_id: session.player_id, p_run_id: runId, p_mode: 'gc',
          p_title: 'Global Champion: ' + (won ? 'thắng' : 'thua'),
          p_units: [], p_bundle: { gold, xp: { [mon.instance_id]: xpGain }, drops: [] },
          p_view: view, p_response: response,
        });
        if (queueError || !queued) throw new Error(queueError?.message || 'Không gửi được phần thưởng về Trung tâm.');
        return NextResponse.json(queued);
      }
      const { data: settled, error: settleError } = await db.rpc('arena_finish_once', { p_player_id: session.player_id, p_run_id: runId,
        p_gold_delta: gold, p_xp_total: xpGain, p_xp_charge: Number(rewardCfg.xpCharge || 200), p_candy_id: candy?.id || 'LVUP', p_drop_id: '',
        p_response: { success: true, result, reward: gold, killGold: gold, winGold: 0, abGold: 0, kills: won ? 1 : 0, units,
          serverNow: now.getTime(), xpTotal: xpGain, xpCharge: Number(rewardCfg.xpCharge || 200), drop: null, turns: Math.round(elapsed), gc: true,
          gcHourCap: Number(gcCfg.hourCap || 6), ownerGold, ownerXp } });
      if (settleError || !settled) throw new Error(settleError?.message || 'Không chốt được kết quả Global Champion.');
      return NextResponse.json(settled);
    }
    if (fn === 'gcWithdraw') {
      const poolId = String(args[1] || '');
      if (!/^[0-9a-f-]{36}$/i.test(poolId)) throw new Error('Không tìm thấy Minimon trong pool.');
      const [catalog, { data: pool, error: poolError }] = await Promise.all([
        loadGameCatalog(), db.from('gc_pool').select('minimon_id').eq('pool_id', poolId).eq('owner_id', session.player_id).eq('status', 'Active').maybeSingle(),
      ]);
      if (poolError || !pool) throw new Error(poolError?.message || 'Không thấy Minimon này trong pool hoặc đã được gỡ.');
      if (catalog.hubEnabled) {
        const { data: pendingResult, error: pendingError } = await db.rpc('gc_withdraw_hub_once', {
          p_player_id: session.player_id, p_pool_id: poolId,
        });
        if (pendingError || !pendingResult) throw new Error(pendingError?.message || 'Không gỡ được Minimon khỏi pool.');
        return NextResponse.json(pendingResult);
      }
      const species = (catalog.minimon || []).find((item: Record<string, any>) => item.id === pool.minimon_id) || {};
      const rewardCfg = catalog.battleRewardCfg || {}, candy = (catalog.items || []).find((item: Record<string, any>) => item.kind === 'lvup');
      const { data: result, error: withdrawError } = await db.rpc('gc_withdraw_once', { p_player_id: session.player_id, p_pool_id: poolId,
        p_xp_base: Number(rewardCfg.xpBase || 100), p_xp_growth: Number(rewardCfg.xpGrowth || 30),
        p_start_level: Number(rewardCfg.startLevel || 5), p_max_level: Number(rewardCfg.maxLevel || 50),
        p_bonus: rewardCfg.levelBonus || {}, p_base_stats: { hp: species.hp_base, atk: species.atk_base, def: species.def_base,
          satk: species.satk_base, sdef: species.sdef_base, spe: species.spe_base },
        p_xp_charge: Number(rewardCfg.xpCharge || 200), p_candy_id: candy?.id || 'LVUP' });
      if (withdrawError || !result) throw new Error(withdrawError?.message || 'Không gỡ được Minimon khỏi pool.');
      return NextResponse.json(result);
    }
    if (fn === 'raidInfo') {
      const catalog = await loadGameCatalog(), cfg = catalog.raidCfg || {};
      const { data: run, error } = await db.from('raid_runs').select('*').eq('player_id', session.player_id).eq('status', 'Active').maybeSingle();
      if (error) throw new Error(error.message);
      const day = gameDay();
      const { data: usedRows, error: usedError } = await db.from('raid_mon_daily').select('instance_id').eq('player_id', session.player_id).eq('game_day', day);
      if (usedError) throw new Error(usedError.message);
      const now = Date.now();
      return NextResponse.json({ success: true, on: cfg.on !== false, cfg, serverNow: now,
        active: run ? raidRunView(catalog, run, now, args[1]) : null, probs: null, day, usedToday: (usedRows || []).map((row) => String(row.instance_id)) });
    }
    if (fn === 'raidStart') {
      const [catalog, { data: owned, error: ownedError }] = await Promise.all([
        loadGameCatalog(), db.from('player_minimon').select('*').eq('player_id', session.player_id),
      ]);
      if (ownedError) throw new Error(ownedError.message);
      const cfg = catalog.raidCfg || {};
      if (!cfg.on) throw new Error('Raid đang tắt.');
      const ids = Array.isArray(args[1]) ? [...new Set(args[1].map(String).filter(Boolean))] : [];
      const needed = Math.min(Number(cfg.squad || 3), (owned || []).length);
      if (ids.length !== needed) throw new Error(`Hãy chọn đúng ${needed} Minimon cho chuyến raid.`);
      const ownedById = new Map<string, any>((owned || []).map((entry) => [String(entry.instance_id), entry]));
      const day = gameDay();
      const { data: usedRows, error: usedError } = await db.from('raid_mon_daily').select('instance_id').eq('player_id', session.player_id).eq('game_day', day);
      if (usedError) throw new Error(usedError.message);
      const usedToday = new Set((usedRows || []).map((row) => String(row.instance_id)));
      const spent = ids.find((id) => usedToday.has(id));
      if (spent) { const e0 = ownedById.get(spent); throw new Error(`${e0?.nickname || 'Minimon'} đã raid hôm nay, hãy chọn Minimon khác.`); }
      const species = new Map<string, Record<string, any>>((catalog.minimon || []).map((entry: Record<string, any>) => [String(entry.id), entry]));
      const items = new Map<string, Record<string, any>>((catalog.items || []).map((entry: Record<string, any>) => [String(entry.id), entry]));
      const now = Date.now();
      const squad = ids.map((id) => {
        const entry = ownedById.get(id);
        if (!entry) throw new Error('Minimon không có trong kho của bạn.');
        const state = entry.state || {}, sp = species.get(entry.minimon_id) || {};
        const stats: Record<string, any> = growStats({ hp: state.hp ?? sp.hp_base, atk: state.atk ?? sp.atk_base, def: state.def ?? sp.def_base,
          satk: state.satk ?? sp.satk_base, sdef: state.sdef ?? sp.sdef_base, spe: state.spe ?? sp.spe_base,
          crit: state.crit ?? sp.crit_base, grow: sp.grow }, Number(entry.level || 1), catalog.dungeonCfg?.grow || {});
        const held = items.get(String(state.holdItem || ''))?.hold;
        if (held?.k === 'stat' && stats[held.stat] !== undefined) {
          stats[held.stat] *= 1 + Number(held.pct || 0) / 100;
          if (held.stat === 'hp') stats.hp = Math.round(stats.hp);
        }
        abilityStats(stats, { ability: state.ability }, 'raid', catalog);
        /* Snapshot chiêu cho combat: 2 chiêu đang mang, không có thì dùng Tackle MV000 */
        const moveById = new Map<string, any>((catalog.moves || []).map((move: Record<string, any>) => [String(move.id), move]));
        const carried = [state.move1 || sp.move1, state.move2 || sp.move2].filter(Boolean)
          .map((moveId) => raidMoveSnap(moveById.get(String(moveId)))).filter((move: any) => move && move.power >= 0 && move.type);
        const tackle = raidMoveSnap(moveById.get('MV000'));
        if (!carried.length && tackle && tackle.power > 0) carried.push(tackle);
        return { id, sid: entry.minimon_id, name: entry.nickname || sp.ten || id, level: Number(entry.level || 1),
          types: [sp.he, sp.he2].filter(Boolean), stats: { atk: stats.atk, def: stats.def, satk: stats.satk, sdef: stats.sdef, spe: stats.spe, crit: stats.crit }, moves: carried,
          maxHp: Math.max(1, Math.round(stats.hp * Number(cfg.hpMul || 1))),
          atk: Math.max(1, Math.round((stats.atk + stats.satk) / 2 * Number(cfg.atkMul || 1))),
          def: Math.max(0, Math.round((stats.def + stats.sdef) / 2 * Number(cfg.defMul || 1))) };
      });
      let durationSec: number;
      if (cfg.twoLeg) {   // RAID-06: chỉ nhận mốc lượt đi trong danh sách; tổng = đi + về (về = đi)
        durationSec = Math.round(Number(args[2]) || 0);
        if (!(cfg.outboundMin || []).map((m: number) => m * 120).includes(durationSec)) throw new Error('Thời lượng không hợp lệ. Chọn một trong: ' + (cfg.outboundMin || []).join(', ') + ' phút (lượt đi).');
      } else durationSec = Math.round(Math.max(Number(cfg.minSec || 600), Math.min(Number(cfg.maxSec || 28800), Number(args[2]) || Number(cfg.minSec || 600))));
      const autoPct = Math.round(Math.max(0, Math.min(90, Number(args[3]) || 0)));
      const runId = crypto.randomUUID(), seed = crypto.randomUUID();
      const { error: startError } = await db.rpc('raid_start_once', { p_player_id: session.player_id, p_run_id: runId, p_seed: seed,
        p_duration_sec: durationSec, p_auto_pct: autoPct, p_squad: squad, p_game_day: day });
      if (startError) throw new Error(startError.message);
      const { data: run, error: runError } = await db.from('raid_runs').select('*').eq('player_id', session.player_id).eq('run_id', runId).single();
      if (runError || !run) throw new Error(runError?.message || 'Không thể đọc chuyến Raid vừa tạo.');
      const startedAtNow = Date.now();
      return NextResponse.json({ success: true, serverNow: startedAtNow, active: raidRunView(catalog, run, startedAtNow), cfg });
    }
    if (fn === 'raidRecall') {
      const catalog = await loadGameCatalog();
      const { data: run, error: runError } = await db.from('raid_runs').select('*').eq('player_id', session.player_id).eq('status', 'Active').maybeSingle();
      if (runError || !run) throw new Error(runError?.message || 'Không có chuyến raid nào đang chạy.');
      const now = Date.now(), before = raidRunView(catalog, run, now);
      if (before.status === 'running' && !run.recall_at) {
        const { error: recallError } = await db.rpc('raid_recall_once', { p_player_id: session.player_id, p_run_id: run.run_id });
        if (recallError) throw new Error(recallError.message);
      }
      const { data: updated, error: updatedError } = await db.from('raid_runs').select('*').eq('player_id', session.player_id).eq('run_id', run.run_id).single();
      if (updatedError || !updated) throw new Error(updatedError?.message || 'Không thể đọc chuyến Raid.');
      const current = Date.now();
      return NextResponse.json({ success: true, serverNow: current, active: raidRunView(catalog, updated, current) });
    }
    if (fn === 'raidClaim') {
      const [catalog, { data: run, error: runError }] = await Promise.all([
        loadGameCatalog(), db.from('raid_runs').select('*').eq('player_id', session.player_id).eq('status', 'Active').maybeSingle(),
      ]);
      if (runError) throw new Error(runError.message);
      if (!run) {
        const { data: previous, error: previousError } = await db.from('raid_runs').select('finish_response').eq('player_id', session.player_id).eq('status', 'Claimed').order('started_at', { ascending: false }).limit(1).maybeSingle();
        if (previousError || !previous?.finish_response) throw new Error(previousError?.message || 'Không có chuyến raid nào để nhận.');
        return NextResponse.json({ ...previous.finish_response, duplicate: true });
      }
      const now = Date.now(), raid = raidRunView(catalog, run, now);
      if (!raid.canClaim) throw new Error('Chuyến raid chưa kết thúc. Hãy bấm Gọi về hoặc chờ hết giờ.');
      /* RAID-03: chỉ Xu + vật phẩm. Không đọc/ghi dữ liệu Minimon: không XP, không level, không chỉ số, không trạng thái nghỉ. */
      const caps: Record<string, number> = {};
      Object.values(catalog.raidData?.items || {}).flat().forEach((item: any) => { if (Number(item.cap) > 0 && caps[item.id] === undefined) caps[item.id] = Number(item.cap); });
      const gold = (raid.lootList || []).filter((item: Record<string, any>) => item.id === 'GOLD').reduce((sum: number, item: Record<string, any>) => sum + Number(item.qty || 0), 0);
      const response = { reason: raid.endReason, lostOnWipe: raid.lostOnWipe, gold, lootList: raid.lootList, squad: raid.squad, stats: raid.stats };
      const { data: settled, error: claimError } = await db.rpc('raid_claim_once', { p_player_id: session.player_id, p_run_id: run.run_id,
        p_gold: gold, p_game_day: gameDay(), p_caps: caps, p_response: response });
      if (claimError || !settled) throw new Error(claimError?.message || 'Không nhận được thưởng Raid.');
      return NextResponse.json(settled);
    }
    if (fn === 'startStage' || fn === 'startEndless') {
      const endless = fn === 'startEndless', stageId = endless ? 'ENDLESS' : String(args[1] || ''), buffs = Array.isArray(args[endless ? 1 : 2]) ? args[endless ? 1 : 2] : [];
      const [catalog, { data: teamRows, error: teamError }, { data: owned, error: ownedError }, { data: itemRows, error: itemError }] = await Promise.all([
        loadGameCatalog(),
        db.from('player_team').select('instance_id,slot').eq('player_id', session.player_id).order('slot'),
        db.from('player_minimon').select('*').eq('player_id', session.player_id).order('acquired_at'),
        db.from('player_items').select('item_id,quantity').eq('player_id', session.player_id),
      ]);
      if (teamError || ownedError || itemError) throw new Error(teamError?.message || ownedError?.message || itemError?.message);
      const stage = endless ? null : (catalog.stages || []).find((entry: Record<string, any>) => entry.id === stageId);
      if (!endless && !stage) throw new Error('Không tìm thấy màn chơi.');
      const endlessCfg = catalog.endlessCfg || {};
      let profile: any = null;
      if (endless) {
        if (!endlessCfg.on) throw new Error('Endless đang tắt.');
        const { data, error } = await db.from('endless_profiles').select('last_start,best_wave,runs').eq('player_id', session.player_id).maybeSingle();
        if (error) throw new Error(error.message);
        profile = data;
        const left = epochMillis(profile?.last_start) + Number(endlessCfg.cdMin || 0) * 60000 - Date.now();
        if (left > 0) throw new Error(`Endless đang hồi: còn ${Math.ceil(left / 60000)} phút.`);
      }
      const team = (teamRows?.length ? teamRows : (owned || []).slice(0, 3).map((entry) => ({ instance_id: entry.instance_id })))
        .slice(0, 3).map((row) => String(row.instance_id));
      if (!team.length) throw new Error('Đội hình trống, hãy chọn Minimon trong Kho.');
      await assertNotBusyInRoom(db, session.player_id, team);
      const ownedById = new Map<string, any>((owned || []).map((entry) => [String(entry.instance_id), entry]));
      if (team.some((id) => !ownedById.has(id))) throw new Error('Đội hình có Minimon không thuộc kho của bạn.');
      const speciesById = new Map<string, Record<string, any>>((catalog.minimon || []).map((mon: Record<string, any>) => [String(mon.id), mon]));
      const itemsById = new Map<string, Record<string, any>>((catalog.items || []).map((item: Record<string, any>) => [String(item.id), item]));
      const itemCounts: Record<string, number> = Object.fromEntries((itemRows || []).map((row) => [row.item_id, Number(row.quantity)]));
      const now = Date.now(), prev: Record<string, any> = {}, mods: Record<string, any> = {}, restUpdates: Record<string, any> = {}, itemUse: Record<string, number> = {};
      for (const iid of team) {
        const entry = ownedById.get(iid), state = entry.state || {}, until = epochMillis(state.restUntil), sev = Number(state.restSev || 1), resting = until > now;
        prev[iid] = { until, sev };
        mods[iid] = { mult: resting ? (sev >= 2 ? .25 : .5) : 1, resting, restLeft: resting ? until - now : 0, buffs: [] };
      }
      for (const buff of buffs) {
        const iid = String(buff?.iid || ''), itemId = String(buff?.itemId || ''), item = itemsById.get(itemId);
        if (!mods[iid]) throw new Error('Buff gán cho Minimon không có trong đội.');
        if (!item || item.kind !== 'buff' || !(item.modes || []).includes('arena')) throw new Error('Vật phẩm buff không hợp lệ cho Đấu trường.');
        if (mods[iid].buffs.length >= 2) throw new Error('Mỗi Minimon tối đa 2 buff.');
        itemUse[itemId] = (itemUse[itemId] || 0) + 1;
        if ((itemCounts[itemId] || 0) < itemUse[itemId]) throw new Error(`Không đủ ${item.ten || itemId}.`);
        mods[iid].buffs.push({ itemId, ten: item.ten, stat: item.chiSo, mult: Number(item.giaTri || 1) });
      }
      for (const iid of team) {
        const state = ownedById.get(iid).state || {}, trainBuff = state.trainBuff;
        if (!trainBuff?.s || Number(trainBuff.a || 0) <= 0) continue;
        Object.entries(trainBuff.s).forEach(([stat, pct]) => {
          if (/^(hp|atk|def|satk|sdef|spe)$/.test(stat)) mods[iid].buffs.push({ itemId: 'TRAIN', ten: 'Nội thất phòng tập', stat, mult: 1 + Number(pct || 0) / 100 });
        });
        restUpdates[iid] = { ...(restUpdates[iid] || {}), trainBuff: Number(trainBuff.r || 0) > 0 ? { ...trainBuff, a: 0 } : '' };
      }
      const arenaCfg = catalog.arenaCfg || {};
      const levels = team.map((iid) => Number(ownedById.get(iid).level || 1));
      const lvAdd = Math.max(0, Math.ceil((levels.reduce((sum, level) => sum + level, 0) / levels.length - Number(arenaCfg.stageLvBase ?? 5)) * Number(arenaCfg.stageLvRate ?? .6)));
      const stageIndex = endless ? 0 : (catalog.stages || []).findIndex((entry: Record<string, any>) => entry.id === stageId);
      const sorted = [...levels].sort((a, b) => b - a), bossTop = sorted.slice(0, Math.min(Number(arenaCfg.bossTop || 2), sorted.length));
      const stageStep = Math.max(0, stageIndex) * Number(arenaCfg.stageStep ?? 1);
      const arenaLv = { creep: Math.max(1, Math.round(levels.reduce((sum, level) => sum + level, 0) / levels.length + Number(arenaCfg.creepOff ?? -3) + stageStep)),
        boss: Math.max(1, Math.round(bossTop.reduce((sum, level) => sum + level, 0) / bossTop.length + Number(arenaCfg.bossOff || 0) + stageStep)), ramp: Number(arenaCfg.ramp || 0) };
      team.forEach((iid) => {
        const state = ownedById.get(iid).state || {}, until = epochMillis(state.restUntil);
        if (until <= now + Number(arenaCfg.rest1Ms ?? 3600000)) restUpdates[iid] = { restUntil: Math.max(until, now + Number(arenaCfg.rest1Ms ?? 3600000)), restSev: until > now ? Number(state.restSev || 1) : 1 };
      });
      const runId = crypto.randomUUID();
      const { error: startError } = await db.rpc('arena_start_once', { p_player_id: session.player_id, p_run_id: runId, p_stage_id: stageId,
        p_snapshot: { team, prev, lvAdd, arenaLv }, p_item_use: itemUse, p_rest_updates: restUpdates });
      if (startError) throw new Error(startError.message);
      Object.entries(itemUse).forEach(([itemId, count]) => { itemCounts[itemId] -= count; });
      return NextResponse.json({ success: true, runId, serverNow: now, team, mods, myItems: itemCounts, lvAdd, arenaLv,
        ...(endless ? { cfg: endlessCfg, best: Number(profile?.best_wave || 0), cdLeft: Number(endlessCfg.cdMin || 0) * 60000 } : {}) });
    }
    if (fn === 'finishStage' || fn === 'finishEndless') {
      const endless = fn === 'finishEndless', stageId = endless ? 'ENDLESS' : String(args[1] || ''), report = args[endless ? 1 : 2] || {}, runId = String(args[endless ? 2 : 3] || '');
      if (!/^[0-9a-f-]{36}$/i.test(runId)) throw new Error('Không tìm thấy mã lượt trận. Hãy bắt đầu ván mới.');
      const { data: run, error: runError } = await db.from('arena_runs').select('*').eq('player_id', session.player_id).eq('run_id', runId).maybeSingle();
      if (runError || !run) throw new Error(runError?.message || 'Lượt Đấu trường không tồn tại.');
      if (run.stage_id !== stageId) throw new Error('Lượt chơi không khớp với màn này.');
      if (run.status !== 'Active' && run.finish_response) return NextResponse.json({ ...run.finish_response, duplicate: true });
      if (run.status !== 'Active') throw new Error('Lượt Đấu trường đã kết thúc.');
      const result = String(report.result || ''), now = new Date(), elapsed = (now.getTime() - new Date(run.started_at).getTime()) / 1000;
      if (!(endless ? ['lose', 'quit'].includes(result) : ['win', 'lose', 'quit'].includes(result))) throw new Error('Kết quả không hợp lệ.');
      const catalog = await loadGameCatalog(), stage = endless ? null : (catalog.stages || []).find((entry: Record<string, any>) => entry.id === stageId);
      const endlessCfg = catalog.endlessCfg || {};
      if (!endless && !stage) throw new Error('Không tìm thấy màn chơi.');
      if (!endless && result === 'win' && elapsed < Number(catalog.arenaCfg?.minStageSeconds ?? 15)) throw new Error('Kết quả không hợp lệ (hoàn thành quá nhanh).');
      const snapshot = run.snapshot || {}, team: string[] = Array.isArray(snapshot.team) ? snapshot.team.map(String) : [];
      if (!team.length) throw new Error('Lượt Đấu trường bị thiếu đội hình.');
      const [{ data: owned, error: ownedError }] = await Promise.all([
        db.from('player_minimon').select('*').eq('player_id', session.player_id).in('instance_id', team),
      ]);
      if (ownedError) throw new Error(ownedError.message);
      const byIid = new Map<string, any>((owned || []).map((entry) => [String(entry.instance_id), entry]));
      if (team.some((iid) => !byIid.has(iid))) throw new Error('Đội hình trong lượt không còn đủ Minimon.');
      const species = new Map<string, Record<string, any>>((catalog.minimon || []).map((mon: Record<string, any>) => [String(mon.id), mon]));
      const abilityMap = new Map<string, Record<string, any>>((catalog.abilities || []).map((ability: Record<string, any>) => [String(ability.id), ability]));
      const reportByIid = new Map<string, any>();
      (Array.isArray(report.units) ? report.units : []).forEach((unit: any) => { if (unit && team.includes(String(unit.iid))) reportByIid.set(String(unit.iid), unit); });
      const arenaLv = snapshot.arenaLv || { creep: 1, boss: 1, ramp: 0 };
      const cleared = endless ? Math.max(0, Math.min(Math.floor(Number(report.cleared || 0)), endlessCfg.minWaveSec > 0 ? Math.floor(elapsed / endlessCfg.minWaveSec) : 500)) : 0;
      let maxKills = 0, maxBoss = 1, maxEnemyLv = 1, waveGold = 0;
      if (endless) {
        maxBoss = Math.floor((cleared + 1) / Math.max(1, endlessCfg.bossEvery)); maxKills = 1;
        for (let wave = 1; wave <= cleared + 1; wave++) maxKills += Math.min(endlessCfg.maxCreep, endlessCfg.base + Math.floor((wave - 1) * endlessCfg.grow)) + (wave % endlessCfg.bossEvery === 0 ? 1 : 0);
        maxEnemyLv = Math.max(Number(arenaLv.creep || 1), Number(arenaLv.boss || 1)) + Math.ceil(cleared * Number(endlessCfg.lvPer || 0)) + 4;
        for (let wave = 1; wave <= cleared; wave++) waveGold += Number(endlessCfg.waveGold || 0) * (1 + (wave - 1) * Number(endlessCfg.waveGoldGrow || 0));
      } else {
        maxKills = Number(stage!.w1_count || 0) + Number(stage!.w2_count || 0) + Number(stage!.w3_count || 0) + 1;
        const rampTop = Math.max(0, Math.max(Number(stage!.w1_lv || 1), Number(stage!.w2_lv || 1), Number(stage!.w3_lv || 1)) - Number(stage!.w1_lv || 1)) * Number(arenaLv.ramp || 0);
        maxEnemyLv = Math.max(Number(arenaLv.creep || 1) + Math.ceil(rampTop), Number(arenaLv.boss || 1)) + 3;
      }
      const cfg = catalog.battleRewardCfg || {}, units: Record<string, any>[] = [];
      let totalKills = 0, killGold = 0, bossUsed = 0, xpTotal = 0;
      const share = endless ? Math.floor(Number(endlessCfg.waveXp || 0) * cleared / team.length) : result === 'win' ? Math.floor(120 * Number(stage!.doKho || 1) / team.length) : 0;
      for (const iid of team) {
        const entry = byIid.get(iid), state = entry.state || {}, unit = reportByIid.get(iid) || {};
        let killXp = 0, acceptedKills = 0;
        for (const kill of Array.isArray(unit.kills) ? unit.kills : []) {
          if (totalKills >= maxKills) break;
          const boss = Boolean(kill?.boss);
          if (boss && (endless ? bossUsed >= maxBoss : bossUsed >= 1)) continue;
          if (boss) bossUsed++;
          totalKills++; acceptedKills++;
          const lv = Math.max(1, Math.min(maxEnemyLv, Math.floor(Number(kill?.lv) || 1)));
          const enemy = species.get(String(kill?.sid || ''));
          const reward = arenaKillReward(lv, String(enemy?.doHiem || 'Common'), boss, cfg);
          killXp += reward.xp; killGold += reward.gold;
        }
        const ability = abilityMap.get(String(state.ability || ''));
        const xpMultiplier = arenaAbilityGain(ability, 'xp'), xpGain = Math.round((killXp + share) * xpMultiplier);
        xpTotal += xpGain;
        const fromLevel = Number(entry.level || 1), fromExp = Number(entry.experience || 0);
        let level = fromLevel, exp = fromExp + xpGain, levelsGained = 0;
        while (level < Number(cfg.maxLevel || 50)) {
          const need = Math.max(1, Math.round(Number(cfg.xpBase || 100) * Math.pow(1 + Number(cfg.xpGrowth || 30) / 100, Math.max(0, level - Number(cfg.startLevel || 5)))));
          if (exp < need) break;
          exp -= need; level++; levelsGained++;
        }
        if (level >= Number(cfg.maxLevel || 50)) exp = 0;
        const bonusCfg = cfg.levelBonus || { start: 20, step: 10, hpMul: 10, mul: 1 };
        const gains: Record<string, number> = { hp: 0, atk: 0, def: 0, satk: 0, sdef: 0, spe: 0 };
        for (let lv = fromLevel + 1; lv <= level; lv++) {
          const max = lv <= bonusCfg.start ? 1 : 1 + Math.floor((lv - bonusCfg.start - 1) / bonusCfg.step) + 1;
          Object.keys(gains).forEach((key) => { gains[key] += Math.floor(Math.random() * (max + 1)); });
        }
        gains.hp *= Number(bonusCfg.hpMul || 10);
        if (Number(bonusCfg.mul ?? 1) !== 1) Object.keys(gains).forEach((key) => { gains[key] = key === 'hp' ? Math.round(gains[key] * Number(bonusCfg.mul)) : Math.round(gains[key] * Number(bonusCfg.mul) * 10) / 10; });
        const updatedState = { ...state }, stats: Record<string, number> = {};
        for (const key of Object.keys(gains)) {
          const base = Number(state[key] ?? species.get(entry.minimon_id)?.[`${key}_base`] ?? 0);
          stats[key] = key === 'hp' ? Math.round(base + gains[key]) : Math.round((base + gains[key]) * 1e6) / 1e6;
          if (gains[key]) updatedState[key] = stats[key];
        }
        const died = Boolean(unit.died), prev = snapshot.prev?.[iid] || { until: 0, sev: 1 };
        const restDuration = Number(died ? catalog.arenaCfg?.rest2Ms ?? 7200000 : catalog.arenaCfg?.rest1Ms ?? 3600000);
        const proposedRest = now.getTime() + restDuration, restUntil = Math.max(Number(prev.until || 0), proposedRest);
        const restSev = Number(prev.until || 0) > proposedRest ? Number(prev.sev || 1) : died ? 2 : 1;
        updatedState.restUntil = restUntil; updatedState.restSev = restSev;
        units.push({ iid, kills: acceptedKills, killXp, bonusXp: share, xpGain, abXp: xpMultiplier > 1 ? Math.round((xpMultiplier - 1) * 100) : 0,
          level, exp, from: { level: fromLevel, exp: fromExp }, levelsGained, gains, stats, died, restUntil, restSev, state: updatedState });
      }
      const goldMultiplier = Math.max(0, 1 + Math.min(team.reduce((sum, iid) => sum + arenaAbilityGain(abilityMap.get(String(byIid.get(iid).state?.ability || '')), 'gold') - 1, 0), Number(catalog.abilityGoldCap ?? 100) / 100));
      const killPool = endless ? 0 : Math.round(Number(stage!.vangThuong || 0) * Number(cfg.goldKillShare ?? .8));
      const winGold = endless ? waveGold : result === 'win' ? Number(stage!.vangThuong || 0) - killPool : 0;
      const winGoldDisplay = endless ? Math.round(waveGold) : winGold;
      const reward = Math.round((killGold + winGold) * goldMultiplier), dropFactor = result === 'win' ? 1 : .5;
      const drops: Record<string, any>[] = [], dropRolls = endless ? Math.min(endlessCfg.dropMax, Math.floor(cleared / endlessCfg.dropEvery) + (cleared > 0 ? 1 : 0)) : 1;
      for (let rollIndex = 0; rollIndex < dropRolls; rollIndex++) {
        let roll = Math.random() * 100, cumulative = 0;
        for (const item of catalog.items || []) {
          if (Number(item.tyLe || 0) <= 0) continue;
          cumulative += Number(item.tyLe) * (endless ? 1 : dropFactor);
          if (roll < cumulative) { drops.push({ id: item.id, ten: item.ten }); break; }
        }
      }
      const drop = drops[0] || null;
      const candyItem = (catalog.items || []).find((item: Record<string, any>) => item.kind === 'lvup');
      if (catalog.hubEnabled) {
        const queuedUnits = units.map((unit) => ({
          iid: unit.iid, kills: unit.kills, killXp: unit.killXp, bonusXp: unit.bonusXp, xpGain: unit.xpGain,
          abXp: unit.abXp, level: null, exp: null, from: null, levelsGained: 0, gains: null, stats: null,
          died: unit.died, restUntil: unit.restUntil, restSev: unit.restSev,
        }));
        const stateUnits = units.map((unit) => ({
          iid: unit.iid, state: { restUntil: unit.restUntil, restSev: unit.restSev },
        }));
        const xpBundle: Record<string, number> = {};
        units.forEach((unit) => { xpBundle[unit.iid] = unit.xpGain; });
        const view = {
          result, reward, abGold: goldMultiplier > 1 ? Math.round((goldMultiplier - 1) * 100) : 0,
          killGold, winGold: winGoldDisplay, kills: totalKills, xpTotal,
          drop, ...(endless ? { endless: 1, cleared, drops } : {}),
          units: queuedUnits.map((unit) => ({ iid: unit.iid, kills: unit.kills, xpGain: unit.xpGain, died: unit.died })),
        };
        const title = endless ? `Endless: wave ${cleared}`
          : `Đấu trường: ${stage!.ten || stageId}${result === 'win' ? ' (thắng)' : ' (thua)'}`;
        const response = {
          success: true, pending: true, result, reward,
          abGold: goldMultiplier > 1 ? Math.round((goldMultiplier - 1) * 100) : 0,
          killGold, winGold: winGoldDisplay, kills: totalKills, units: queuedUnits,
          serverNow: now.getTime(), xpTotal, drop, ...(endless ? { endless: true, drops, cleared } : {}),
        };
        const { data: queued, error: queueError } = await db.rpc('arena_finish_hub_once', {
          p_player_id: session.player_id, p_run_id: runId, p_mode: 'arena', p_title: title,
          p_units: stateUnits, p_bundle: { gold: reward, xp: xpBundle, drops },
          p_view: view, p_response: response,
        });
        if (queueError || !queued) throw new Error(queueError?.message || 'Không gửi được phần thưởng về Trung tâm.');
        return NextResponse.json(queued);
      }
      const { data: settled, error: settleError } = await db.rpc('arena_finish_once', { p_player_id: session.player_id, p_run_id: runId,
        p_gold_delta: reward, p_xp_total: xpTotal, p_xp_charge: Number(cfg.xpCharge || 200), p_candy_id: candyItem?.id || 'LVUP', p_drop_id: drop?.id || '',
        p_response: { success: true, result, reward, abGold: goldMultiplier > 1 ? Math.round((goldMultiplier - 1) * 100) : 0,
          killGold, winGold: winGoldDisplay, kills: totalKills, units, serverNow: now.getTime(), xpTotal, xpCharge: Number(cfg.xpCharge || 200), drop,
          ...(endless ? { endless: true, cleared, drops } : {}) } });
      if (settleError || !settled) throw new Error(settleError?.message || 'Không chốt được kết quả Đấu trường.');
      return NextResponse.json(settled);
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
      const needLevel = catalog.hasMovesheet
        ? Number(catalog.moveLearnLevels?.[entry.minimon_id]?.[moveId] || 0)
        : Number(move.lvr || 0);
      if (!freeMoves.has(moveId) && !learned.has(moveId) && Number(entry.level) < needLevel) throw new Error(`Cần đạt Lv${needLevel} để học ${move.ten}.`);
      const training = catalog.trainingCfg || { learnCost: { MV: 200 } };
      const prefix = moveId.slice(0, 2).toUpperCase();
      let cost = 0;
      if (!freeMoves.has(moveId) && !learned.has(moveId)) {
        if (catalog.hasMovesheet && needLevel > 0) {
          const rate = Number(training.learnCost?.perLevel || 0);
          if (!(Number.isFinite(rate) && rate > 0)) throw new Error('Chưa cấu hình Movecostperlevel trong sheet Config.');
          cost = Math.round(needLevel * rate);
        } else cost = Number(training.learnCost?.[prefix] ?? training.learnCost?.MV ?? 200);
      }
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
        const options = abilityPool(catalog, next, currentAbility);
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
      if (['hp','dan','triet','abreroll','iv'].includes(item.kind)) await assertRpgUnlocked(db, session.player_id, instanceId);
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
          const abilities = abilityPool(catalog, species, state.ability);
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

      // Sinh Ability theo đúng Weight và Rule như GAS/Gacha.
      const validAbilities = abilityPool(catalog, mon);
      const abilityWeight = validAbilities.reduce((sum: number, ability: Record<string, any>) => sum + Number(ability.weight), 0);
      if (!validAbilities.length || !Number.isFinite(abilityWeight) || abilityWeight <= 0) {
        throw new Error(`Không tìm thấy Ability hợp lệ cho ${mon.ten}. Kiểm tra Sheet Ability và Rule.`);
      }
      let abilityRoll = Math.random() * abilityWeight;
      let abilityId = '';
      for (const ability of validAbilities) {
        abilityRoll -= Number(ability.weight);
        if (abilityRoll < 0) { abilityId = String(ability.id); break; }
      }
      if (!abilityId) abilityId = String(validAbilities[validAbilities.length - 1].id);

      const instance = { instanceId: crypto.randomUUID(), playerId: session.player_id, minimonId, level: 5, exp: 0,
        nickname: mon.ten, hp: base.hp, atk: base.atk, def: base.def, satk: base.satk, sdef: base.sdef, spe: base.spe, crit: base.crit,
        grow: mon.grow, evoLev: mon.evoLev, move1: mon.move1, move2: mon.move2, holdItem: '', iv: ivStats.join(','), ability: abilityId };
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

      if (fn === 'dungeonInfo') {
        const { data: openRuns, error: openError } = await db.from('dungeon_runs').select('run_id').eq('player_id', session.player_id)
          .eq('status', 'Active').order('started_at', { ascending: false }).limit(1);
        if (openError) throw new Error(openError.message);
        return NextResponse.json({ success: true, on: cfg.on, cfg, best, todayCoins, dayCap: cfg.dayCap,
          todayRuns: todayRuns.length, dailyRunLimit: cfg.dailyRunLimit, usedIids, activeRunId: openRuns?.[0]?.run_id || '', serverNow: Date.now() });
      }

      if (fn === 'dungeonStart') {
        if (!cfg.on) throw new Error('Dungeon đang tắt.');
        if (todayRuns.length >= cfg.dailyRunLimit) throw new Error(`Bạn đã dùng hết ${cfg.dailyRunLimit} lượt Dungeon hôm nay.`);
        const instanceId = String(args[1] || '');
        await assertHubUnlocked(db, session.player_id, instanceId);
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
        abilityStats(stats, { ability: state.ability }, 'dungeon', catalog);
        const restUntil = Date.parse(state.restUntil || '');
        const restMultiplier = restUntil > now.getTime() ? (Number(state.restSev || 1) >= 2 ? .25 : .5) : 1;
        const unit = { iid: instanceId, sid: mon.minimon_id, name: mon.nickname || sp.ten || instanceId, level: mon.level,
          he: sp.he || '', he2: sp.he2 || '', hp: Math.max(1, Math.round(stats.hp * restMultiplier)),
          atk: Math.max(1, Math.round(stats.atk * restMultiplier)), satk: Math.max(1, Math.round(stats.satk * restMultiplier)),
          def: Math.max(0, Math.round(stats.def * restMultiplier)), sdef: Math.max(0, Math.round(stats.sdef * restMultiplier)),
          spe: Math.max(1, Math.round(stats.spe)), crit: stats.crit, moves: [state.move1 || sp.move1, state.move2 || sp.move2].filter(Boolean) };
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
      const chest = Math.min(dungeonChestMax(floor), Math.max(0, Math.round(Number(args[5]) || 0)));
      const rawCoins = dungeonCoins(cfg, cleared, kills) + chest;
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
    const [{ data: player }, catalog, { data: owned, error: ownedError }, { data: items }, { data: teamRows }, { data: roomRows, error: roomError },
      { data: activeRpgRun, error: activeRpgError }, { data: gcLocksRows, error: gcLocksError }, { data: hubLockRows, error: hubLockError }] = await Promise.all([
      db.from('players').select('id,player_id,display_name,gold,inventory_capacity,created_at').eq('id', session.player_id).single(),
      loadGameCatalog(),
      db.from('player_minimon').select('*').eq('player_id', session.player_id).order('acquired_at'),
      db.from('player_items').select('item_id,quantity').eq('player_id', session.player_id),
      db.from('player_team').select('instance_id,slot').eq('player_id', session.player_id).order('slot'),
      db.from('training_rooms').select('slots,transport').eq('player_id', session.player_id),
      db.from('game_mode_runs').select('snapshot,started_at').eq('player_id', session.player_id)
        .eq('mode', 'rpg').eq('status', 'Active').maybeSingle(),
      db.from('gc_pool').select('instance_id').eq('owner_id', session.player_id).eq('status', 'Active'),
      db.from('reward_hub').select('xp_instance_ids').eq('player_id', session.player_id).eq('status', 'Pending'),
    ]);
    if (!player) throw new Error('Không tìm thấy người chơi.');
    if (ownedError) throw new Error(ownedError.message);
    if (roomError || activeRpgError || gcLocksError || hubLockError) throw new Error(roomError?.message || activeRpgError?.message || gcLocksError?.message || hubLockError?.message);

    const inventory = mapInventory(owned || [], player.id, catalog);
    const savedTeam = (teamRows || []).map((row) => row.instance_id).filter((id) => inventory.some((mon) => mon.instanceId === id));
    const team = savedTeam.length ? savedTeam : inventory.slice(0, 3).map((mon) => mon.instanceId);
    const gcLocks = (gcLocksRows || []).map((row: Record<string, any>) => String(row.instance_id));
    const hubLocks = [...new Set<string>((hubLockRows || []).flatMap((row: Record<string, any>) => Array.isArray(row.xp_instance_ids) ? row.xp_instance_ids.map(String) : []))];
    const rpgSnapshot = activeRpgRun?.snapshot || {};
    const rawRpgActivityAt = Number(rpgSnapshot.lastActivityAt ?? rpgSnapshot.startedAt ?? 0);
    const rpgActivityAt = Number.isFinite(rawRpgActivityAt) && rawRpgActivityAt > 0
      ? rawRpgActivityAt : Date.parse(String(activeRpgRun?.started_at || ''));
    const rpgActive = activeRpgRun && (!rpgActivityAt || Date.now() - rpgActivityAt < 6 * 60 * 60 * 1000)
      ? String(rpgSnapshot.iid || '') : null;
    const roomLocks = (roomRows || []).flatMap((room) => [
      ...(Array.isArray(room.slots) ? room.slots.filter((slot: any) => slot?.iid).map((slot: any) => String(slot.iid)) : []),
      ...(Array.isArray(room.transport) ? room.transport.filter((entry: any) => entry?.i).map((entry: any) => String(entry.i)) : []),
    ]);
    return NextResponse.json({ success: true, player: { id: player.id, ten: player.display_name, vang: player.gold, invCap: player.inventory_capacity || 16, admin: false },
      minimon: catalog.minimon || [], moves: catalog.moves || [], typeChart: catalog.typeChart || {}, stages: catalog.stages || [],
      inventory, team, roomIids: [...roomLocks, ...gcLocks, ...hubLocks], trainingIids: roomLocks, gcIids: gcLocks, hubIids: hubLocks, items: catalog.items || [], myItems: Object.fromEntries((items || []).map((row) => [row.item_id, row.quantity])),
      evolutions: catalog.evolutions || [], movePool: catalog.movePool || {},
      serverNow: Date.now(), rpgActive, assets: catalog.assets || {}, assetDuo: catalog.assetDuo || [], assetCfg: catalog.assetCfg || {},
      typeIcons: catalog.typeIcons || null, abilities: catalog.abilities || [], weather: catalog.weather || null,
      learnCost: catalog.trainingCfg?.learnCost || { MV: 200, SM: 600, UL: 1500 }, ivCost: catalog.trainingCfg?.ivCost ?? 500,
      danCfg: catalog.trainingCfg ? { pct: catalog.trainingCfg.danPct, per: catalog.trainingCfg.danPerStat, total: catalog.trainingCfg.danTotal } : null,
      evoBonus: catalog.evolutionCfg?.bonus ?? 0.1,
      cfg: { maxLevel: 50, startLevel: 5, xpBase: 100, xpGrowth: 30, invCapMax: 2000, invBox: 16, invBoxPrice: 500, invBoxStep: 250, invBase: 16,
        actionTackleSec: catalog.actionCfg?.tackleSec ?? 1.5, actionMoveCdMul: catalog.actionCfg?.moveCdMul ?? 0.35, actionPhaseSec: catalog.actionCfg?.phaseSec ?? 10,
        stageLvBase: catalog.arenaCfg?.stageLvBase ?? 5, stageLvRate: catalog.arenaCfg?.stageLvRate ?? .6,
        arenaCreepOff: catalog.arenaCfg?.creepOff ?? -3, arenaBossTop: catalog.arenaCfg?.bossTop ?? 2,
        arenaBossOff: catalog.arenaCfg?.bossOff ?? 0, arenaStageStep: catalog.arenaCfg?.stageStep ?? 1, arenaLvRamp: catalog.arenaCfg?.ramp ?? 0,
        damageFormulaDivisor: catalog.arenaCfg?.damageFormulaDivisor ?? 3, damageLevelCoefficient: catalog.arenaCfg?.damageLevelCoefficient ?? 2,
        summonStatRate: catalog.summonStatRate ?? 0.5,
        killCfg: catalog.battleRewardCfg ?? null } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi máy chủ.';
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
