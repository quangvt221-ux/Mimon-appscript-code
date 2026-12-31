// @ts-nocheck
import * as Engine from './game-engines.generated.js';
import { loadGameCatalog } from './google-sheets';

const MODE_RUN_TTL_MS = 6 * 60 * 60 * 1000;
const { setRpgGrowConfig, rpgScaled, rpgRegen, rpgKillReward_, rpgNew, rpgStep, rpgSig,
  TS_ENG, TS_N, tsNew, tsStep, TD_ENG, TD_DT, tdParseMap, tdLineage, tdShownSid, tdWaveSpec } = Engine;

function clone(value: any) { return JSON.parse(JSON.stringify(value)); }
function num(value: any, fallback = 0) { const n = Number(value); return Number.isFinite(n) ? n : fallback; }
function text(value: any, fallback = '') { return value == null ? fallback : String(value); }
function itemCounts(rows: any[]) { const out: Record<string, number> = {}; for (const row of rows || []) out[String(row.item_id)] = Number(row.quantity || 0); return out; }
function ownedView(row: any, catalog: any) {
  const sp = (catalog.minimon || []).find((m: any) => m.id === row.minimon_id) || {}, state = row.state || {};
  return { instanceId: String(row.instance_id), iid: String(row.instance_id), playerId: row.player_id,
    minimonId: String(row.minimon_id), sid: String(row.minimon_id), level: Number(row.level || 5),
    exp: Number(row.experience || 0), experience: Number(row.experience || 0), nickname: row.nickname || '',
    hp: num(state.hp, num(sp.hp_base)), atk: num(state.atk, num(sp.atk_base)), def: num(state.def, num(sp.def_base)),
    satk: num(state.satk, num(sp.satk_base, num(sp.atk_base))), sdef: num(state.sdef, num(sp.sdef_base, num(sp.def_base))),
    spe: num(state.spe, num(sp.spe_base)), crit: num(state.crit, num(sp.crit_base, 5)),
    move1: text(state.move1 || sp.move1), move2: text(state.move2 || sp.move2),
    grow: num(state.grow, num(sp.grow)), gd: num(state.gd), evoLev: num(state.evoLev, num(sp.evoLev)),
    holdItem: text(state.holdItem), ability: text(state.ability), iv: text(state.iv), dan: text(state.dan),
    restUntil: num(state.restUntil), restSev: num(state.restSev, 1),
    curHp: state.curHp == null ? null : num(state.curHp), curHpAt: num(state.curHpAt),
    curPp1: state.curPp1 == null ? null : num(state.curPp1), curPp2: state.curPp2 == null ? null : num(state.curPp2),
    trainBuff: state.trainBuff || '', state, species: sp };
}
async function loadOwned(db: any, playerId: string, catalog: any) {
  const { data, error } = await db.from('player_minimon').select('*').eq('player_id', playerId);
  if (error) throw new Error(error.message);
  return (data || []).map((row: any) => ownedView(row, catalog));
}
async function loadItems(db: any, playerId: string) {
  const { data, error } = await db.from('player_items').select('item_id,quantity').eq('player_id', playerId);
  if (error) throw new Error(error.message);
  return data || [];
}
async function loadProfile(db: any, playerId: string, mode: 'ts' | 'td') {
  const { data, error } = await db.from('player_mode_profiles').select('player_id,mode,ready_at,data,updated_at')
    .eq('player_id', playerId).eq('mode', mode).maybeSingle();
  if (error) throw new Error(error.message);
  const readyAt = data?.ready_at ? Date.parse(data.ready_at) : 0;
  return { readyAt: Number.isFinite(readyAt) ? readyAt : 0, data: data?.data || {} };
}
async function assertHubUnlocked(db: any, playerId: string, ids: string[]) {
  const valid = [...new Set((ids || []).map(String).filter((id) => /^[0-9a-f-]{36}$/i.test(id)))];
  if (!valid.length) return;
  const { data, error } = await db.from('reward_hub').select('id,xp_instance_ids')
    .eq('player_id', playerId).eq('status', 'Pending');
  if (error) throw new Error(error.message);
  const blocked = new Set((data || []).flatMap((row: any) => Array.isArray(row.xp_instance_ids) ? row.xp_instance_ids.map(String) : []));
  if (valid.some((id) => blocked.has(id))) throw new Error('Minimon này còn thưởng XP chờ nhận ở Trung tâm vận chuyển. Hãy nhận thưởng trước khi đưa vào mode.');
}
async function assertModeAvailable(db: any, playerId: string, ids: string[]) {
  const { data: rooms, error: roomError } = await db.from('training_rooms').select('slots,transport').eq('player_id', playerId);
  if (roomError) throw new Error(roomError.message);
  const inRoom = new Set<string>(), inTransit = new Set<string>();
  (rooms || []).forEach((room: any) => {
    (Array.isArray(room.slots) ? room.slots : []).forEach((slot: any) => { if (slot?.iid) inRoom.add(String(slot.iid)); });
    (Array.isArray(room.transport) ? room.transport : []).forEach((entry: any) => { if (entry?.i) inTransit.add(String(entry.i)); });
  });
  if (ids.some((id) => inTransit.has(String(id)))) throw new Error('Minimon đang vận chuyển từ Phòng tập. Hãy nhận thu hoạch trước.');
  if (ids.some((id) => inRoom.has(String(id)))) throw new Error('Minimon đang ở trong Phòng tập. Hãy cho ra trước khi vào mode.');
}
function holdItem(catalog: any, id: string) { return (catalog.items || []).find((item: any) => String(item.id) === String(id || '')) || null; }
function applyHeld(stats: any, id: string, catalog: any) {
  const item = holdItem(catalog, id);
  if (!item?.hold || item.hold.k !== 'stat') return stats;
  const key = String(item.hold.stat || '');
  if (stats[key] != null) stats[key] = key === 'hp' ? Math.round(stats[key] * (1 + num(item.hold.pct) / 100)) : stats[key] * (1 + num(item.hold.pct) / 100);
  return stats;
}
function heldDamage(id: string, catalog: any) {
  const item = holdItem(catalog, id);
  return item?.hold?.k === 'dame' ? { type: String(item.hold.type || ''), pct: num(item.hold.pct) } : null;
}
const AB_STATS = ['hp', 'atk', 'def', 'satk', 'sdef', 'spe', 'crit'];
const AB_MODS = ['dmgout', 'dmgin', 'critdmg', 'stab', 'critblock'];
const AB_TRIGS = ['contact', 'hit', 'deal', 'ko', 'enter', 'turnend', 'clear', 'statdrop'];
const AB_OVR = ['chance', 'val', 'dur', 'statx', 'gainx', 'off'];
function wxCondParse(t: any) {
  t = String(t || '').trim().toLowerCase();
  const neg = t.charAt(0) === '!';
  if (neg) t = t.slice(1);
  const list = t.split('/').map((x: string) => x.trim()).filter(Boolean);
  return list.length ? { neg, list } : null;
}
function abConds(raw: any) {
  const out: any[] = [];
  for (const source of (raw ? String(raw).split(',') : [])) {
    const s = source.trim().toLowerCase();
    if (!s) continue;
    let m: RegExpExecArray | null;
    if (s === 'super' || s === 'resisted' || s === 'status') out.push({ f: s });
    else if ((m = /^(hp|pow)\s*(<=|>=|<|>)\s*(\d+(?:\.\d+)?)$/.exec(s))) out.push({ f: m[1], op: m[2], n: parseFloat(m[3]) });
    else if ((m = /^tag\s*=\s*([\w-]+)$/.exec(s))) out.push({ f: 'tag', v: m[1] });
    else if ((m = /^wx\s*=\s*(!?[\w/]+)$/.exec(s))) out.push({ f: 'wx', w: wxCondParse(m[1]) });
    else return { err: 'điều kiện lạ "' + s + '"' };
  }
  return { c: out };
}
function abTrig(kind: string, body: string) {
  const m = /^on_(\w+)(?:%(\d+(?:\.\d+)?))?(?:\?(.+))?$/.exec(kind);
  if (!m) return null;
  m[1] = m[1].replace(/_/g, '');
  if (['waveend', 'floorclear', 'battleend'].includes(m[1])) m[1] = 'clear';
  if (!AB_TRIGS.includes(m[1])) return { err: 'sự kiện Ability không hợp lệ: ' + kind };
  const cc = abConds(m[3]);
  if (cc.err) return { err: cc.err };
  if (!String(body || '').trim()) return { err: 'thiếu hiệu ứng sau dấu hai chấm.' };
  return { trig: { on: m[1], rate: m[2] === undefined ? 100 : Math.min(100, Number(m[2])), c: cc.c, fx: String(body).trim() } };
}
function abMod(kind: string, body: string) {
  const m = /^([+-]?\s*[\d.]+)\s*(?:~([\w/]+))?\s*(?:\?(.+))?$/.exec(String(body || '').trim());
  if (!m) return null;
  const cc = abConds(m[3]);
  if (cc.err) return null;
  return { k: kind, v: parseFloat(m[1].replace(/\s/g, '')), ty: m[2] ? m[2].toLowerCase().split('/').filter(Boolean) : [], c: cc.c };
}
function abOverride(raw: any) {
  const ov: any = {};
  String(raw == null ? '' : raw).split(/[;,]/).forEach((part) => {
    const m = /^(\w+)\s*=\s*(-?[\d.]+)$/.exec(part.trim());
    if (m && AB_OVR.includes(m[1].toLowerCase())) ov[m[1].toLowerCase()] = Number(m[2]);
  });
  return Object.keys(ov).length ? ov : null;
}
function abSetDuration(fx: string, duration: number) {
  return String(fx).split(',').map((part) => {
    const p = part.trim();
    if (/&[\d.]+/.test(p)) return p.replace(/&[\d.]+/, '&' + duration);
    const i = p.search(/[\^~#]/);
    return i < 0 ? p + '&' + duration : p.slice(0, i) + '&' + duration + p.slice(i);
  }).join(', ');
}
function parseAbility(effect: any, override: any) {
  const out: any = { stat: {}, gain: [], immune: [], accOut: 0, accIn: 0, mods: [], trig: [], absorb: [], wx: [], wxhp: [], wxImmune: false, wxNull: false, wxMaster: 1 };
  String(effect == null ? '' : effect).split(';').forEach((part) => {
    const at = part.indexOf(':'); if (at < 0) return;
    const kind = part.slice(0, at).trim().toLowerCase(), body = part.slice(at + 1).trim();
    let m: RegExpExecArray | null;
    if (kind.startsWith('on_')) { const trigger = abTrig(kind, body); if (trigger?.trig) out.trig.push(trigger.trig); return; }
    if (kind === 'stat') {
      m = /^(\w+)\s*([+-]\s*[\d.]+)$/.exec(body);
      if (m && AB_STATS.includes(m[1].toLowerCase())) { const k = m[1].toLowerCase(); out.stat[k] = (out.stat[k] || 0) + Number(m[2].replace(/\s/g, '')); }
    } else if (kind === 'gain') {
      m = /^(\w+)\s*([+-]\s*[\d.]+)(?:@(\w+))?$/.exec(body);
      if (m && ['gold', 'xp'].includes(m[1].toLowerCase())) out.gain.push({ k: m[1].toLowerCase(), pct: Number(m[2].replace(/\s/g, '')), scope: (m[3] || '').toLowerCase() });
    } else if (kind === 'immune') {
      body.split('/').forEach((c) => { if (c.trim()) out.immune.push(c.trim().toLowerCase()); });
    } else if (kind === 'acc') {
      m = /^([+-]\s*[\d.]+)(?:@(\w+))?$/.exec(body);
      if (m) { const v = Number(m[1].replace(/\s/g, '')); if ((m[2] || '').toLowerCase() === 'in') out.accIn += v; else out.accOut += v; }
    } else if (kind === 'absorb') {
      m = /^([\w/]+)\s*(?:\+\s*(\d+(?:\.\d+)?))?$/.exec(body);
      if (m) out.absorb.push({ ty: m[1].toLowerCase().split('/').filter(Boolean), pct: m[2] === undefined ? 25 : Number(m[2]) });
    } else if (kind === 'wxnull') { if (Number(body) !== 0) out.wxNull = true;
    } else if (kind === 'wximmune') { if (Number(body) !== 0) out.wxImmune = true;
    } else if (kind === 'wxmaster') { const value = Number(body); if (value > 1) out.wxMaster = value;
    } else if (kind === 'wx') {
      m = /^([\w/*]+)\s*=\s*(.+)$/.exec(body); if (m) out.wx.push({ w: m[1].toLowerCase().split('/').filter(Boolean), fx: m[2] });
    } else if (kind === 'wxhp') {
      body.split(',').forEach((p) => { const q = /^\s*([\w/*]+)\s*=\s*([+-]?[\d.]+)\s*$/.exec(p); if (q) out.wxhp.push({ w: q[1].toLowerCase().split('/').filter(Boolean), pct: Number(q[2]) }); });
    } else if (AB_MODS.includes(kind)) { const mod = abMod(kind, body); if (mod) out.mods.push(mod); }
  });
  if (!override) return out;
  if (override.off) return { stat: {}, gain: [], immune: [], accOut: 0, accIn: 0, mods: [], trig: [], absorb: [], wx: [], wxhp: [], wxImmune: false, wxNull: false, wxMaster: 1 };
  if (override.statx != null) Object.keys(out.stat).forEach((k) => { out.stat[k] *= override.statx; });
  if (override.gainx != null) out.gain.forEach((g: any) => { g.pct *= override.gainx; });
  if (override.val != null) out.mods.forEach((m: any) => { if (m.k !== 'critblock') m.v = (m.v < 0 ? -1 : 1) * Math.abs(override.val); });
  if (override.chance != null) out.trig.forEach((t: any) => { t.rate = Math.max(0, Math.min(100, override.chance)); });
  if (override.dur != null) out.trig.forEach((t: any) => { t.fx = abSetDuration(t.fx, override.dur); });
  return out;
}
function abilityFor(owned: any, mode: string, catalog: any) {
  const ability = (catalog.abilities || []).find((item: any) => item.id === owned.ability);
  if (!ability) return null;
  return parseAbility(ability.modeFx?.[mode] || ability.effect, mode && ability.modes ? abOverride(ability.modes[mode]) : null);
}
function abilityRuleOk(rule: string, species: any) {
  const source = String(rule || '').trim(); if (!source) return true;
  return source.split('|').every((part) => {
    const at = part.indexOf(':'); if (at < 0) return true;
    const kind = part.slice(0, at).trim().toUpperCase(), allowed = part.slice(at + 1).split(';').map((x) => x.trim().toLowerCase()).filter(Boolean);
    const id = String(species.id || '').toLowerCase(), types = [species.he, species.he2].filter(Boolean).map((x) => String(x).toLowerCase());
    const match = types.some((type) => allowed.includes(type));
    if (kind === 'OA') return allowed.includes(id);
    if (kind === 'BAN') return !allowed.includes(id);
    if (kind === 'OAT') return match;
    if (kind === 'BANT') return !match;
    return true;
  });
}
export function abilityStats(stats: any, owned: any, mode: string, catalog: any) {
  const ability = abilityFor(owned, mode, catalog);
  if (!ability) return stats;
  Object.keys(ability.stat).forEach((key) => {
    if (stats[key] === undefined) return;
    if (key === 'crit') stats.crit = Math.max(0, stats.crit + ability.stat.crit);
    else stats[key] *= 1 + ability.stat[key] / 100;
  });
  if (ability.stat.hp) stats.hp = Math.round(stats.hp);
  return stats;
}
function abilityUnit(owned: any, mode: string, catalog: any) {
  const p = abilityFor(owned, mode, catalog); if (!p) return null;
  const out: any = { accOut: p.accOut, accIn: p.accIn, immune: [...p.immune], mods: [...p.mods], trig: [...p.trig],
    absorb: [...p.absorb], gold: 0, xp: 0, id: owned.ability };
  if (p.wx.length) out.wx = [...p.wx]; if (p.wxhp.length) out.wxhp = [...p.wxhp];
  if (p.wxImmune) out.wxImmune = true; if (p.wxNull) out.wxNull = true; if (p.wxMaster > 1) out.wxMaster = p.wxMaster;
  p.gain.forEach((g: any) => { if (!g.scope || g.scope === mode) out[g.k] += g.pct; });
  return out;
}
function abilityGoldMul(team: any[], mode: string, catalog: any) {
  let pct = 0;
  (team || []).forEach((owned) => {
    const p = abilityFor(owned, mode, catalog);
    if (p) p.gain.forEach((g: any) => { if (g.k === 'gold' && (!g.scope || g.scope === mode)) pct += g.pct; });
  });
  return Math.max(0, 1 + Math.min(pct, Number(catalog.abilityGoldCap ?? 100)) / 100);
}
function abilityXpMul(owned: any, mode: string, catalog: any) {
  const p = abilityFor(owned, mode, catalog); let pct = 0;
  if (p) p.gain.forEach((g: any) => { if (g.k === 'xp' && (!g.scope || g.scope === mode)) pct += g.pct; });
  return Math.max(0, 1 + pct / 100);
}
function powerStats(owned: any, level: number, catalog: any, abilityMode?: string) {
  setRpgGrowConfig(catalog.rpgCfg?.grow || {});
  const base = { hp: owned.hp, atk: owned.atk, def: owned.def, satk: owned.satk, sdef: owned.sdef, spe: owned.spe, crit: owned.crit, grow: owned.grow, gd: owned.gd };
  const stats = rpgScaled(base, level);
  applyHeld(stats, owned.holdItem, catalog);
  return abilityMode ? abilityStats(stats, owned, abilityMode, catalog) : stats;
}
function xpNeed(level: number, cfg: any) {
  return Math.max(1, Math.round(num(cfg.xpBase, 100) * Math.pow(1 + num(cfg.xpGrowth, 30) / 100, Math.max(0, level - num(cfg.startLevel, 5)))));
}
function awardXp(owned: any, xpValue: number, catalog: any) {
  const xp = Math.max(0, Math.floor(num(xpValue))), cfg = catalog.battleRewardCfg || {};
  const fromLevel = Math.max(1, num(owned.level, 5)), fromExp = Math.max(0, num(owned.exp));
  let level = fromLevel, exp = fromExp, gained = 0;
  const maxLevel = num(cfg.maxLevel, 50);
  if (level >= maxLevel) exp = 0;
  else {
    exp += xp;
    while (level < maxLevel) { const need = xpNeed(level, cfg); if (exp < need) break; exp -= need; level++; gained++; }
    if (level >= maxLevel) exp = 0;
  }
  const bonus = cfg.levelBonus || { start: 20, step: 10, hpMul: 10, mul: 1 };
  const gains: any = { hp: 0, atk: 0, def: 0, satk: 0, sdef: 0, spe: 0 };
  for (let lv = fromLevel + 1; lv <= level; lv++) {
    const high = lv <= num(bonus.start, 20) ? 1 : 2 + Math.floor((lv - num(bonus.start, 20) - 1) / Math.max(1, num(bonus.step, 10)));
    Object.keys(gains).forEach((key) => { gains[key] += Math.floor(Math.random() * (high + 1)); });
  }
  gains.hp *= num(bonus.hpMul, 10);
  if (num(bonus.mul, 1) !== 1) Object.keys(gains).forEach((key) => { gains[key] = key === 'hp' ? Math.round(gains[key] * num(bonus.mul, 1)) : Math.round(gains[key] * num(bonus.mul, 1) * 10) / 10; });
  const state = { ...(owned.state || {}) }, stats: any = {};
  let hasBonus = false;
  Object.keys(gains).forEach((key) => {
    const base = num(state[key], num(owned.species?.[key + '_base']));
    stats[key] = key === 'hp' ? Math.round(base + gains[key]) : Math.round((base + gains[key]) * 1e6) / 1e6;
    if (gains[key]) { state[key] = stats[key]; hasBonus = true; }
  });
  return { iid: owned.instanceId, xp, from: { level: fromLevel, exp: fromExp }, level, exp, gained, gains: gained > 0 ? gains : null,
    stats: hasBonus ? stats : null, state };
}
function candyItem(catalog: any) { return (catalog.items || []).find((item: any) => item.kind === 'lvup')?.id || 'LVUP'; }
function rollDrop(catalog: any, win: boolean) {
  let roll = Math.random() * 100, cumulative = 0;
  for (const item of catalog.items || []) {
    const rate = num(item.tyLe);
    if (rate <= 0) continue;
    cumulative += rate * (win ? 1 : 0.5);
    if (roll < cumulative) return { id: item.id, ten: item.ten };
  }
  return null;
}
function rollDropMul(catalog: any, mul: number) {
  let roll = Math.random() * 100, cumulative = 0;
  for (const item of catalog.items || []) {
    const rate = num(item.tyLe);
    if (rate <= 0) continue;
    cumulative += rate * mul;
    if (roll < cumulative) return { id: item.id, ten: item.ten };
  }
  return null;
}
function itemKindId(catalog: any, id: string) { return (catalog.items || []).find((item: any) => String(item.id).toLowerCase() === id.toLowerCase())?.id || ''; }
function rpgData(catalog: any) {
  const data = clone(catalog.rpgData || {});
  data.cfg = { ...(data.cfg || {}), hpMul: 1 };
  return data;
}
function rpgInitialState(st: any, trainBuff: any) {
  const state: any = { curHp: Math.min(st.me.hp, st.hpCap || st.me.maxhp), curHpAt: Date.now(),
    curPp1: null, curPp2: null, curPpAt: 0 };
  if (trainBuff !== undefined) state.trainBuff = trainBuff;
  return state;
}
function rpgViewData(st: any) {
  return { curHp: st.me?.hp, floor: st.floor, gold: st.gold, xp: st.xp, n: st.n, over: st.over };
}
async function assertNoConflictingRun(db: any, playerId: string, mode: string) {
  const active = await getActiveRun(db, playerId, mode);
  if (active && await abandonExpiredRun(db, playerId, active)) return null;
  return active;
}
function randomInstances(inventory: any[], count: number, excluded: Record<string, boolean> = {}) {
  const pool = inventory.filter((item) => !excluded[item.instanceId]).map((item) => item.instanceId);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.max(0, count));
}
async function getActiveRun(db: any, playerId: string, mode: 'rpg' | 'ts' | 'td') {
  const { data, error } = await db.from('game_mode_runs').select('*')
    .eq('player_id', playerId).eq('mode', mode).eq('status', 'Active')
    .order('started_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}
function runLastActivityAt(run: any) {
  const snapshot = run?.snapshot || {};
  const raw = snapshot.mode === 'rpg'
    ? (snapshot.lastActivityAt ?? snapshot.startedAt)
    : (snapshot.startedAt ?? snapshot.t ?? snapshot.run?.t0);
  const value = Number(raw);
  if (Number.isFinite(value) && value > 0) return value;
  const stored = Date.parse(String(run?.started_at || ''));
  return Number.isFinite(stored) ? stored : 0;
}
function runExpired(run: any, now = Date.now()) {
  const mode = String(run?.mode || run?.snapshot?.mode || '');
  if (!['rpg', 'ts', 'td'].includes(mode)) return false;
  const activityAt = runLastActivityAt(run);
  return activityAt > 0 && now - activityAt >= MODE_RUN_TTL_MS;
}
async function abandonExpiredRun(db: any, playerId: string, run: any, now = Date.now()) {
  if (!runExpired(run, now)) return false;
  const { error } = await db.from('game_mode_runs').update({ status: 'Abandoned', updated_at: new Date(now).toISOString() })
    .eq('player_id', playerId).eq('run_id', run.run_id).eq('status', 'Active');
  if (error) throw new Error(error.message);
  return true;
}
async function finishHub(db: any, playerId: string, runId: string, mode: string, title: string, bundle: any, view: any, response: any) {
  const { data, error } = await db.rpc('game_mode_finish_hub_once', {
    p_player_id: playerId, p_run_id: runId, p_state_units: [],
    p_bundle: bundle, p_view: { ...(view || {}), title }, p_response: response,
  });
  if (error || !data) throw new Error(error?.message || 'Không chốt được phần thưởng về Trung tâm.');
  return data;
}
async function finishDirect(db: any, playerId: string, run: any, catalog: any, reward: number,
  xpUnits: any[], drops: any[], xpTotal: number, response: any) {
  const { data, error } = await db.rpc('game_mode_step_once', {
    p_player_id: playerId, p_run_id: run.run_id, p_expected_revision: Number(run.revision || 0),
    p_snapshot: run.snapshot || {}, p_state_units: [], p_xp_units: xpUnits || [],
    p_gold_delta: Math.max(0, Math.round(reward)),
    p_drops: (drops || []).filter((drop) => drop?.id).map((drop) => ({ id: drop.id, quantity: 1 })),
    p_xp_total: Math.max(0, Math.round(xpTotal)),
    p_xp_charge: num(catalog.battleRewardCfg?.xpCharge, 200), p_candy_id: candyItem(catalog),
    p_finish: true, p_response: response,
  });
  if (error || !data) throw new Error(error?.message || 'Không chốt được kết quả trận đấu.');
  return data;
}
function itemUseCount(id: string, current: Record<string, number>) {
  if (!id) return {};
  if (num(current[id]) < 1) throw new Error('Bạn không có vé: ' + id);
  return { [id]: 1 };
}
function randomDraw(inv: any[], count: number, excluded: Record<string, boolean> = {}) {
  const pool = inv.filter((item) => !excluded[item.instanceId]).slice();
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const seen: Record<string, boolean> = {};
  Object.keys(excluded).forEach((id) => { const item = inv.find((x) => x.instanceId === id); if (item) seen[item.minimonId] = true; });
  const out: string[] = [], rest: any[] = [];
  pool.forEach((item) => { if (out.length < count && !seen[item.minimonId]) { seen[item.minimonId] = true; out.push(item.instanceId); } else rest.push(item); });
  rest.forEach((item) => { if (out.length < count) out.push(item.instanceId); });
  return out;
}
function tdStageInfo(stage: any) {
  if (stage.err) return { id: stage.id, ten: stage.ten, err: stage.err };
  return { id: stage.id, ten: stage.ten, rows: stage.rows, cols: stage.cols, cells: stage.cells, path: stage.path,
    slots: (stage.slots || []).length, lives: stage.lives, startTd: stage.startTd, creepMul: stage.creepMul,
    lvMul: stage.lvMul, hpMul: stage.hpMul, tdMul: stage.tdMul, rewardMul: stage.rewardMul, note: stage.note,
    weather: stage.weather || '', weatherOn: stage.weatherOn || 10, weatherOff: stage.weatherOff || 10 };
}
function tdCfgPublic(catalog: any) {
  const c = catalog.tdCfg || {}, ts = catalog.tsCfg || {};
  return { eng: TD_ENG, placeCost: c.placeCost, upBase: c.upBase, upPow: c.upPow, poolStep: c.poolStep,
    poolAdd: c.poolAdd, bossEvery: c.bossEvery, tileSheet: ts.tileSheet || '', tileMap: ts.tileMap || '',
    cooldownMin: c.cooldownMin, cdSec: c.cdSec, bossCut: c.bossCut, eliteFrom: c.eliteFrom };
}
function buildTdData(catalog: any) {
  const moves: any = {}, mons: any = {};
  (catalog.moves || []).forEach((move: any) => { moves[move.id] = { ...move, tags: move.tags || [] }; });
  (catalog.minimon || []).forEach((mon: any) => { mons[mon.id] = { ...mon }; });
  return { moves, mons, chart: catalog.typeChart || {}, cfg: { healMul: num(catalog.rpgCfg?.healMul, 2), hpMul: 1,
      cdSec: num(catalog.tdCfg?.cdSec, 5), dmgMul: num(catalog.tdCfg?.dmgMul, 3) }, td: catalog.tdCfg || {}, weather: catalog.weather || [] };
}
function tdStats(owned: any, level: number, catalog: any) {
  const stats = powerStats(owned, level, catalog);
  return abilityStats(stats, owned, 'td', catalog);
}
function tdPoolSpecs(run: any, inventory: any[], catalog: any) {
  const evo = catalog.evolutions || [], monMap: any = {};
  (catalog.minimon || []).forEach((mon: any) => { monMap[mon.id] = mon; });
  const byId: any = {}; inventory.forEach((item) => { byId[item.instanceId] = item; });
  const out: any[] = [];
  (run.pool || []).forEach((iid: string) => {
    const owned = byId[iid]; if (!owned) return;
    const chain = tdLineage(owned.minimonId, evo), rows: any[] = [], firstStats = tdStats(owned, 1, catalog), keys = Object.keys(firstStats);
    for (let level = 1; level <= Math.max(1, owned.level); level++) rows.push(keys.map((key) => tdStats(owned, level, catalog)[key]));
    out.push({ iid, sid: owned.minimonId, lin: chain.map((id: string) => ({ sid: id, ev: num(monMap[id]?.evoLev) })),
      cap: owned.level, tk: keys, tr: rows, move1: owned.move1, move2: owned.move2,
      hd: heldDamage(owned.holdItem, catalog), ab: abilityUnit(owned, 'td', catalog) });
  });
  return out;
}
function tdView(run: any, inventory: any[], catalog: any, simIds: any) {
  const byId: any = {}; inventory.forEach((item) => { byId[item.instanceId] = item; });
  const specs = tdPoolSpecs(run, inventory, catalog), specById: any = {}; specs.forEach((spec) => { specById[spec.iid] = spec; });
  const pool: any[] = [];
  (run.pool || []).forEach((iid: string) => {
    const owned = byId[iid], tower = run.tw?.[iid]; if (!owned || !tower) return;
    const chain = tdLineage(owned.minimonId, catalog.evolutions || []);
    const shown = tdShownSid(chain.map((id: string) => id), Object.fromEntries((catalog.minimon || []).map((m: any) => [m.id, m])), tower.tl);
    const entry: any = { iid, sid: owned.minimonId, shown, lin: chain.map((id: string) => ({ sid: id, ev: num((catalog.minimon || []).find((m: any) => m.id === id)?.evoLev) })),
      cap: owned.level, tl: tower.tl, cell: tower.cell, pr: tower.pr, nick: owned.nickname, ab: owned.ability || '' };
    if (simIds === true || simIds?.[iid]) entry.sim = specById[iid];
    pool.push(entry);
  });
  const c = catalog.tdCfg || {}, S = run.S, wave = run.wave;
  const nn = Math.min(c.maxCreeps, Math.max(1, Math.round((c.creepBase + c.creepPerWave * (wave - 1)) * S.creepMul)));
  const boss = c.bossEvery > 0 && wave % c.bossEvery === 0;
  const nx = { n: boss ? Math.max(1, Math.round(nn * 0.5)) + 1 : nn,
    lv: Math.max(1, Math.round((c.baseLv + c.lvPerWave * (wave - 1)) * S.lvMul)) + (S.lvAdd || 0),
    boss, elite: wave >= c.eliteFrom };
  return { nx, S, stage: tdStageInfo(S), wave, td: run.td, lives: run.lives, lives0: S.lives,
    pool, seed: run.seed, kills: run.kills || 0,
    nextPool: run.poolStep ? run.poolStep - ((wave - 1) % run.poolStep) : 0, boss: c.bossEvery > 0 && wave % c.bossEvery === 0 };
}
async function rpgStart(db: any, playerId: string, args: any[], catalog: any) {
  const iid = String(args[1] || ''), buffs = Array.isArray(args[2]) ? args[2].map(String).slice(0, 2) : [];
  const active = await assertNoConflictingRun(db, playerId, 'rpg'), now = Date.now(), data = rpgData(catalog);
  if (active?.snapshot?.mode === 'rpg') {
    return { success: true, resumed: true, iid: String(active.snapshot.iid), runId: String(active.run_id || ''), state: active.snapshot.state, data, serverNow: now };
  }
  const inventory = await loadOwned(db, playerId, catalog), owned = inventory.find((item) => item.instanceId === iid);
  if (!owned) throw new Error('Không tìm thấy Minimon trong kho.');
  await assertModeAvailable(db, playerId, [iid]);
  await assertHubUnlocked(db, playerId, [iid]);
  const species = data.mons[owned.minimonId]; if (!species) throw new Error('Không tìm thấy loài Minimon.');
  const cfg = catalog.rpgCfg || {}, itemRows = await loadItems(db, playerId), counts = itemCounts(itemRows), itemUse: any = {};
  const stats = powerStats(owned, owned.level, catalog);
  const move1 = owned.move1 || species.move1 || '', move2 = owned.move2 || species.move2 || '';
  const picked: any[] = [], used: any = {};
  buffs.forEach((id) => {
    const item = (catalog.items || []).find((x: any) => x.id === id);
    if (!item || item.kind !== 'buff' || !(item.modes || []).includes('rpg')) throw new Error('Vật phẩm BUFF không dùng được cho Phiêu lưu.');
    used[id] = (used[id] || 0) + 1;
    if (num(counts[id]) < used[id]) throw new Error('Không đủ ' + item.ten + '.');
    picked.push(item);
  });
  const currentHp = owned.curHp, hpRegen = rpgRegen(currentHp, owned.curHpAt || now, stats.hp, num(cfg.hpMin, 1) * 60000, now);
  const needHp = Math.ceil(stats.hp * num(cfg.minHpPct, 30) / 100);
  if (hpRegen.v < needHp) {
    const wait = Math.ceil((needHp - hpRegen.v) * num(cfg.hpMin, 1));
    throw new Error('HP quá thấp (' + hpRegen.v + '/' + stats.hp + '). Cần ít nhất ' + needHp + ' HP, còn khoảng ' + wait + ' phút nữa.');
  }
  const currentPp = [null, null];   // PP không còn lưu theo thời gian: mỗi trận bắt đầu đầy PP
  const multipliers: any = {};
  picked.forEach((item) => { multipliers[item.chiSo] = (multipliers[item.chiSo] || 1) * num(item.giaTri, 1); });
  let trainBuff: any = owned.trainBuff;
  try { if (typeof trainBuff === 'string') trainBuff = trainBuff ? JSON.parse(trainBuff) : null; } catch { trainBuff = null; }
  const trainNames: string[] = [];
  if (trainBuff?.s && num(trainBuff.r) > 0) {
    Object.keys(trainBuff.s).forEach((key) => {
      multipliers[key] = (multipliers[key] || 1) * (1 + num(trainBuff.s[key]) / 100);
      trainNames.push('Nội thất ' + key.toUpperCase() + ' +' + num(trainBuff.s[key]).toFixed(1) + '%');
    });
    trainBuff = { ...trainBuff, r: 0 };
    if (!(num(trainBuff.a) > 0 || num(trainBuff.r) > 0)) trainBuff = '';
  }
  const ability = abilityFor(owned, 'rpg', catalog); let critBonus = 0;
  if (ability) Object.keys(ability.stat).forEach((key) => {
    if (key === 'crit') critBonus = ability.stat.crit;
    else multipliers[key] = (multipliers[key] || 1) * (1 + ability.stat[key] / 100);
  });
  const hpCap = stats.hp;
  Object.keys(multipliers).forEach((key) => { if (key === 'hp') stats.hp = Math.round(stats.hp * multipliers[key]); else if (stats[key] !== undefined) stats[key] *= multipliers[key]; });
  if (critBonus) stats.crit = Math.max(0, stats.crit + critBonus);
  const st = rpgNew(data, { sid: species.id, lv: owned.level, stats, curHp: hpRegen.v * num(multipliers.hp, 1),
    move1, move2, pps: currentPp }, Math.floor(Math.random() * 4294967296));
  st.me.hd = heldDamage(owned.holdItem, catalog);
  st.me.ab = abilityUnit(owned, 'rpg', catalog);
  st.hpCap = hpCap; st.buffs = picked.map((item) => item.ten).concat(trainNames);
  const initialState = rpgInitialState(st, trainBuff);
  Object.assign(itemUse, used);
  const snapshot = { mode: 'rpg', iid, startedAt: now, lastActivityAt: now, state: st };
  const itemDeductions = Object.entries(itemUse).map(([id, quantity]) => ({ id, quantity }));
  const { data: started, error } = await db.rpc('game_mode_start_once', {
    p_player_id: playerId, p_mode: 'rpg', p_stage_id: 'RPG', p_snapshot: snapshot,
    p_item_deductions: itemDeductions, p_state_units: [{ iid, state: initialState }], p_profile: null,
  });
  if (error || !started) throw new Error(error?.message || 'Không tạo được lượt Phiêu lưu.');
  if (started.reused && started.run?.snapshot?.state) {
    const resumed = started.run.snapshot;
    return { success: true, resumed: true, iid: String(resumed.iid), runId: String(started.run.run_id || ''),
      state: resumed.state, data, serverNow: now };
  }
  return { success: true, resumed: false, iid, runId: String(started.run.run_id || ''), state: st, data, serverNow: now, myItems: itemCounts(await loadItems(db, playerId)) };
}
async function rpgAct(db: any, playerId: string, args: any[], catalog: any) {
  const n0 = Math.max(0, Math.floor(num(args[1]))), actions = Array.isArray(args[2]) ? args[2].slice(0, 40) : [];
  const expectedRunId = String(args[3] || '');
  let run = await getActiveRun(db, playerId, 'rpg');
  if (run && await abandonExpiredRun(db, playerId, run)) run = null;
  if (!run) {
    const { data: recentRows, error: recentError } = await db.from('game_mode_runs')
      .select('run_id,status,finish_response').eq('player_id', playerId).eq('mode', 'rpg')
      .order('started_at', { ascending: false }).limit(1);
    if (recentError) throw new Error(recentError.message);
    if (recentRows?.[0]?.status === 'Finished' && recentRows[0].finish_response
      && (!expectedRunId || String(recentRows[0].run_id) === expectedRunId)) {
      return { ...recentRows[0].finish_response, duplicate: true };
    }
    return { success: false, code: 'NORUN', message: 'Lượt Phiêu lưu không còn (đã kết thúc hoặc hết hạn).' };
  }
  if (expectedRunId && String(run.run_id) !== expectedRunId) {
    return { success: false, code: 'STALE_RUN', message: 'Hàng đợi lưu thuộc lượt Phiêu lưu cũ; đã bỏ qua để bảo vệ lượt mới.' };
  }
  const data = rpgData(catalog), oldState = run.snapshot.state;
  if (!oldState) throw new Error('Dữ liệu lượt Phiêu lưu bị thiếu.');
  if (n0 > oldState.n) return { success: true, resync: true, state: oldState, sig: rpgSig(oldState), n: oldState.n, over: oldState.over };
  const st = clone(oldState), skip = st.n - n0, gold0 = st.gold, xp0 = num(st.xp), won0 = num(st.won), nBefore = st.n;
  let errorMessage = '';
  for (let i = skip; i < actions.length; i++) {
    const result = rpgStep(st, data, actions[i]);
    if (result?.error) { errorMessage = result.error; break; }
  }
  const changed = st.n !== nBefore, gain = st.gold - gold0, xpGain = num(st.xp) - xp0;
  if (!changed) return { success: !errorMessage, message: errorMessage, state: st, sig: rpgSig(st), n: st.n, over: st.over, floor: st.floor, gold: st.gold, hp: st.me.hp, serverNow: Date.now() };
  const { data: monRow, error: monError } = await db.from('player_minimon').select('*')
    .eq('player_id', playerId).eq('instance_id', run.snapshot.iid).maybeSingle();
  if (monError || !monRow) throw new Error(monError?.message || 'Không tìm thấy Minimon trong kho.');
  let owned = ownedView(monRow, catalog), xpResult: any = null;
  if (xpGain > 0) {
    xpResult = awardXp(owned, Math.round(xpGain * abilityXpMul(owned, 'rpg', catalog)), catalog);
    owned.level = xpResult.level; owned.exp = xpResult.exp; owned.state = xpResult.state;
  }
  const now = Date.now(), initialState = rpgInitialState(st, undefined);
  const nextState = { ...(owned.state || {}), ...initialState };
  const xpUnits = xpResult ? [{ iid: owned.instanceId, level: owned.level, exp: owned.exp, state: nextState }] : [];
  const stateUnits = xpResult ? [] : [{ iid: owned.instanceId, state: nextState }];
  const drops: any[] = [];
  const wonNow = num(st.won);
  if (wonNow > won0) {
    const cfg = catalog.rpgCfg || {}, start = Math.max(0, num(cfg.dropStart, 50)), step = Math.max(0, num(cfg.dropStep, 10));
    for (let w = won0 + 1; w <= wonNow; w++) {
      const drop = rollDropMul(catalog, (start + step * (w - 1)) / 100);
      if (drop) drops.push({ ...drop, w });
    }
  }
  const xpCharge = num(catalog.battleRewardCfg?.xpCharge, 200), response: any = {
    success: !errorMessage, message: errorMessage, sig: rpgSig(st), n: st.n, over: st.over,
    floor: st.floor, gold: st.gold, hp: st.me.hp, serverNow: now,
  };
  if (xpResult) response.xp = { iid: xpResult.iid, level: xpResult.level, exp: xpResult.exp, stats: xpResult.stats };
  if (drops.length) response.drops = drops;
  if (errorMessage) response.state = st;
  const { data: saved, error: saveError } = await db.rpc('game_mode_step_once', {
    p_player_id: playerId, p_run_id: run.run_id, p_expected_revision: Number(run.revision || 0),
    p_snapshot: { ...run.snapshot, lastActivityAt: now, state: st },
    p_state_units: stateUnits, p_xp_units: xpUnits,
    p_gold_delta: Math.max(0, Math.round(gain * abilityGoldMul([owned], 'rpg', catalog))),
    p_drops: drops.map((drop) => ({ id: drop.id, quantity: 1 })),
    p_xp_total: st.over ? Math.max(0, Math.round(num(st.xp))) : 0,
    p_xp_charge: xpCharge, p_candy_id: candyItem(catalog),
    p_finish: Boolean(st.over), p_response: response,
  });
  if (saveError || !saved) throw new Error(saveError?.message || 'Không lưu được lượt Phiêu lưu.');
  if (saved.resync) {
    const syncState = saved.snapshot?.state || null;
    return { ...saved, state: syncState, sig: syncState ? rpgSig(syncState) : '', n: syncState?.n };
  }
  if (drops.length || saved.candy != null) saved.myItems = itemCounts(await loadItems(db, playerId));
  return saved;
}
function tsData(stage: any, catalog: any) {
  const data = clone(catalog.rpgData || {}), cfg = { ...(catalog.tsCfg || {}) };
  const dropList = (catalog.items || []).filter((item: any) =>
    (item.kind === 'buff' && /^(hp|atk|def|satk|sdef|spe|crit)$/.test(String(item.chiSo)) && num(item.giaTri) > 0) ||
    String(item.id).toUpperCase() === 'RPG_HP')
    .map((item: any) => String(item.id).toUpperCase() === 'RPG_HP' ? { id: item.id, k: 'heal', m: 1 } : { id: item.id, k: item.chiSo, m: item.giaTri });
  const s = (catalog.tsStages || []).find((item: any) => item.id === stage.id);
  if (!s) throw new Error('Không tìm thấy màn Chiến thuật.');
  let pool = Array.isArray(s.pool) ? s.pool.slice() : [];
  if (!pool.length && Array.isArray(s.typePool) && s.typePool.length) {   // Stage mới chỉ có Type Pool: lấy mọi loài có hệ chính/phụ nằm trong pool
    const tset: Record<string, number> = {};
    s.typePool.forEach((tp: any) => { tset[String(tp.type || '').trim().toLowerCase()] = 1; });
    pool = (data.ids || []).filter((id: string) => { const m = data.mons[id] || {}; return tset[String(m.he || '').trim().toLowerCase()] || tset[String(m.he2 || '').trim().toLowerCase()]; });
  }
  pool = pool.filter((id: string) => data.mons[id]);
  const stageInfo = { ...clone(s), pool: pool.length ? pool : data.ids.slice() };
  data.cfg = { ...cfg, kill: data.cfg?.kill || {}, hpMul: num(cfg.hpMul, 1), healMul: num(cfg.healMul, 2) };
  data.stage = stageInfo; data.drops = dropList;
  return data;
}
async function tsStatus(db: any, playerId: string, catalog: any) {
  const [profile, inventory, itemRows] = await Promise.all([
    loadProfile(db, playerId, 'ts'), loadOwned(db, playerId, catalog), loadItems(db, playerId),
  ]);
  const activeRow = await getActiveRun(db, playerId, 'ts');
  const activeRun = activeRow && !(await abandonExpiredRun(db, playerId, activeRow))
    ? { stageId: String(activeRow.stage_id || '') } : null;
  const saved = String(profile.data?.mainId || ''), live = inventory.some((item) => item.instanceId === saved);
  const main = live ? saved : chooseTsMain(inventory, catalog);
  const ticketId = itemKindId(catalog, 'staticticket'), counts = itemCounts(itemRows);
  return { success: true, eng: TS_ENG, serverNow: Date.now(), readyAt: num(profile.readyAt), activeRun,
    tickets: ticketId ? num(counts[ticketId]) : 0, ticketId, cfg: catalog.tsCfg || {},
    team: main ? [main] : [], arena: catalog.arenaCfg || {}, stages: catalog.tsStages || [] };
}
function chooseTsMain(inventory: any[], catalog: any) {
  return inventory.map((item) => {
    const stats = powerStats(item, item.level, catalog);
    const power = stats.hp / 8 + stats.atk + stats.def + stats.satk + stats.sdef + stats.spe;
    return { id: item.instanceId, power };
  }).sort((a, b) => b.power - a.power)[0]?.id || '';
}
async function tsSaveTeam(db: any, playerId: string, args: any[], catalog: any, automatic = false) {
  const inventory = await loadOwned(db, playerId, catalog);
  if (!inventory.length) throw new Error('Kho trống, chưa có Minimon để chọn.');
  const ids = automatic ? [chooseTsMain(inventory, catalog)] : Array.isArray(args[1]) ? args[1].map(String) : [];
  if (ids.length !== 1) throw new Error('Hãy chọn đúng 1 Minimon chính (hệ thống sẽ bốc thêm 2 con ngẫu nhiên).');
  if (!inventory.some((item) => item.instanceId === ids[0])) throw new Error('Có Minimon không thuộc kho của bạn.');
  await assertHubUnlocked(db, playerId, ids);
  const profile = await loadProfile(db, playerId, 'ts');
  const { error } = await db.from('player_mode_profiles').upsert({
    player_id: playerId, mode: 'ts',
    ready_at: new Date(Math.max(0, num(profile.readyAt))).toISOString(),
    data: { ...(profile.data || {}), mainId: ids[0] },
    updated_at: new Date().toISOString(),
  }, { onConflict: 'player_id,mode' });
  if (error) throw new Error(error.message);
  return { success: true, team: ids };
}
function tsArenaLv(levels: number[], stageId: string, catalog: any) {
  const cfg = catalog.arenaCfg || {}, sorted = levels.map((l) => num(l, 1)).sort((a, b) => b - a);
  const add = Math.max(0, (catalog.tsStages || []).findIndex((x: any) => x.id === stageId)) * num(cfg.stageStep, 1);
  const top = sorted.slice(0, Math.min(Math.max(1, num(cfg.bossTop, 2)), sorted.length));
  const avg = (list: number[]) => list.reduce((s, x) => s + x, 0) / list.length;
  const creep = Math.max(1, Math.round(avg(sorted) + num(cfg.creepOff, -3) + add));
  const boss = Math.max(1, Math.round(avg(top) + num(cfg.bossOff, 0) + add), sorted[0] - 2);
  return { creep, boss };
}
async function tsStart(db: any, playerId: string, args: any[], catalog: any) {
  const stageId = String(args[1] || ''), useTicket = Boolean(args[2]), stage = (catalog.tsStages || []).find((x: any) => x.id === stageId);
  if (!stage) throw new Error('Không tìm thấy màn Chiến thuật.');
  const inventory = await loadOwned(db, playerId, catalog);
  if (!inventory.length) throw new Error('Kho trống, chưa có Minimon để vào Chiến thuật.');
  const profile = await loadProfile(db, playerId, 'ts'), itemRows = await loadItems(db, playerId), counts = itemCounts(itemRows);
  const liveIds = new Set(inventory.map((item) => item.instanceId)), selected = liveIds.has(String(profile.data?.mainId || ''))
    ? String(profile.data.mainId) : chooseTsMain(inventory, catalog);
  const teamIds = [selected, ...randomInstances(inventory, 2, { [selected]: true })];
  const team = teamIds.map((iid) => inventory.find((item) => item.instanceId === iid)).filter(Boolean);
  if (!team.length) throw new Error('Chưa có Minimon để vào Chiến thuật.');
  const activeRun = await assertNoConflictingRun(db, playerId, 'ts');
  await assertHubUnlocked(db, playerId, teamIds);
  const now = Date.now(), readyAtOld = num(profile.readyAt), ticketId = itemKindId(catalog, 'staticticket');
  if (activeRun?.snapshot?.st0) {
    const activeStage = (catalog.tsStages || []).find((item: any) => item.id === activeRun.stage_id);
    if (!activeStage) throw new Error('Có ván Chiến thuật đang dở nhưng không còn dữ liệu màn.');
    const activeData = tsData(activeStage, catalog);
    return { success: true, resumed: true, state: activeRun.snapshot.st0, data: activeData,
      main: activeRun.snapshot.team?.[0] || selected, rolled: (activeRun.snapshot.team || []).slice(1),
      serverNow: now, readyAt: readyAtOld, ticketUsed: false,
      tickets: ticketId ? num(counts[ticketId]) : 0, myItems: counts };
  }
  let readyAt = readyAtOld, ticketUsed = false, itemUse: any = {};
  if (now < readyAtOld) {
    if (!useTicket) throw new Error('Chưa hết cooldown, còn ' + Math.ceil((readyAtOld - now) / 60000) + ' phút. Dùng StaticTicket để chơi ngay.');
    if (!ticketId || num(counts[ticketId]) < 1) throw new Error('Bạn không có StaticTicket.');
    itemUse = itemUseCount(ticketId, counts); ticketUsed = true;
  } else readyAt = now + num(catalog.tsCfg?.cooldownMin, 60) * 60000;
  const data = tsData(stage, catalog);
  const specs = team.map((item) => {
    const stats = powerStats(item, item.level, catalog, 'ts');
    return { iid: item.instanceId, sid: item.minimonId, lv: item.level, move1: item.move1, move2: item.move2,
      hd: heldDamage(item.holdItem, catalog), ab: abilityUnit(item, 'ts', catalog), stats };
  });
  // Level creep / boss theo đúng công thức Đấu trường (giống arenaLvOf_ bên GAS)
  data.stage.arena = tsArenaLv(specs.map((item) => item.lv), stage.id, catalog);
  const state = tsNew(data, specs, Math.floor(Math.random() * 4294967296));
  if (!state.units?.length) throw new Error('Không dựng được đội hình Chiến thuật.');
  const snapshot = { mode: 'ts', stage: stage.id, t: now, startedAt: now, st0: state, team: teamIds };
  const { data: started, error } = await db.rpc('game_mode_start_once', {
    p_player_id: playerId, p_mode: 'ts', p_stage_id: stage.id, p_snapshot: snapshot,
    p_item_deductions: Object.entries(itemUse).map(([id, quantity]) => ({ id, quantity })),
    p_state_units: [],
    p_profile: { mode: 'ts', readyAt: new Date(readyAt).toISOString(), data: { mainId: selected } },
  });
  if (error || !started) throw new Error(error?.message || 'Không tạo được lượt Chiến thuật.');
  if (started.reused && started.run?.snapshot?.st0) {
    const prior = started.run;
    const priorStage = (catalog.tsStages || []).find((item: any) => item.id === prior.stage_id);
    if (!priorStage) throw new Error('Có ván Chiến thuật đang dở nhưng không còn dữ liệu màn.');
    const priorData = tsData(priorStage, catalog);
    return { success: true, resumed: true, state: prior.snapshot.st0, data: priorData,
      main: prior.snapshot.team?.[0] || selected, rolled: (prior.snapshot.team || []).slice(1),
      serverNow: now, readyAt: num(profile.readyAt), ticketUsed: false,
      tickets: ticketId ? num(counts[ticketId]) : 0, myItems: counts };
  }
  return { success: true, state, data, main: selected, rolled: teamIds.slice(1), serverNow: now,
    readyAt, ticketUsed, tickets: ticketId ? Math.max(0, num(counts[ticketId]) - (ticketUsed ? 1 : 0)) : 0,
    myItems: { ...counts, ...(ticketUsed ? { [ticketId]: Math.max(0, num(counts[ticketId]) - 1) } : {}) } };
}
async function tsFinishRewards(st: any, run: any, stage: any, catalog: any) {
  const data = tsData(stage, catalog), cfg = data.cfg, total = Math.round(num(stage.vangThuong) * num(cfg.rewardMul, 1));
  const killPool = Math.round(total * num(catalog.stageModeCfg?.goldKillShare, 0.8));
  const ours = (st.units || []).filter((unit: any) => unit.side === 'p' && unit.iid);
  const xpBy: any = {}, killsBy: any = {}, killVal: any = {}, inventoryIds = new Set(ours.map((unit: any) => unit.iid));
  ours.forEach((unit: any) => { xpBy[unit.iid] = 0; killsBy[unit.iid] = 0; killVal[unit.iid] = 0; });
  let kills = (st.kills || []).length, killGold = 0, xpPool = 0;
  (st.kills || []).forEach((kill: any) => {
    let reward = rpgKillReward_(data, kill.lv, kill.sid, false);
    const bossFactor = kill.q ? kill.q * num(cfg.bossGoldMul, 4) : 1;
    reward = { gold: Math.round(reward.gold * bossFactor), xp: Math.round(reward.xp * bossFactor) };
    killGold += reward.gold; xpPool += reward.xp;
    const killer = ours.find((unit: any) => unit.uid === kill.by);
    if (killer) { killsBy[killer.iid]++; killVal[killer.iid] += num(kill.mhp) * num(cfg.xpKillW, 1); }
  });
  const score: any = {}; let scoreTotal = 0;
  ours.forEach((unit: any) => { score[unit.iid] = num(unit.dd) + num(unit.dt) + num(killVal[unit.iid]); scoreTotal += score[unit.iid]; });
  ours.forEach((unit: any) => { xpBy[unit.iid] = scoreTotal > 0 ? xpPool * score[unit.iid] / scoreTotal : (ours.length ? xpPool / ours.length : 0); });
  const owned = new Map<string, any>();
  for (const item of await loadOwned(run.db, run.playerId, catalog)) owned.set(item.instanceId, item);
  const goldMultiplier = abilityGoldMul(ours.map((unit: any) => owned.get(unit.iid)).filter(Boolean), 'ts', catalog);
  killGold = Math.round(killGold * num(cfg.goldMul, 1));
  const result = st.over ? st.result : 'quit';
  const winGold = result === 'win' ? Math.round((total - killPool) * num(cfg.goldMul, 1)) : 0;
  const reward = Math.round((killGold + winGold) * goldMultiplier);
  const xpMap: any = {}, unitReports: any[] = []; let xpTotal = 0;
  ours.forEach((unit: any) => {
    const item = owned.get(unit.iid); if (!item) return;
    const xp = Math.max(0, Math.round(xpBy[unit.iid] * abilityXpMul(item, 'ts', catalog)));
    xpMap[unit.iid] = xp; xpTotal += xp;
    unitReports.push({ iid: unit.iid, kills: killsBy[unit.iid], dealt: Math.round(num(unit.dd)), taken: Math.round(num(unit.dt)), xpGain: xp });
  });
  const drop = rollDrop(catalog, result === 'win');
  return { result, kills, tot: st.tot, killGold, winGold, reward, goldMultiplier, xpMap, xpTotal, units: unitReports, drop };
}
async function tsFinish(db: any, playerId: string, args: any[], catalog: any) {
  let run = await getActiveRun(db, playerId, 'ts');
  if (run && await abandonExpiredRun(db, playerId, run)) run = null;
  if (!run) {
    const { data: recentRows, error: recentError } = await db.from('game_mode_runs').select('status,finish_response')
      .eq('player_id', playerId).eq('mode', 'ts')
      .order('started_at', { ascending: false }).limit(1);
    if (recentError) throw new Error(recentError.message);
    if (recentRows?.[0]?.status === 'Finished' && recentRows[0].finish_response) {
      return { ...recentRows[0].finish_response, duplicate: true };
    }
    throw new Error('Ván Chiến thuật không còn (đã kết thúc hoặc hết hạn).');
  }
  const stage = (catalog.tsStages || []).find((x: any) => x.id === run.stage_id);
  if (!stage) throw new Error('Không tìm thấy dữ liệu màn Chiến thuật để chốt.');
  const data = tsData(stage, catalog), state = clone(run.snapshot.st0);
  const actions = Array.isArray(args[1]) ? args[1].slice(0, 700) : [];
  for (let i = 0; i < actions.length && !state.over; i++) {
    const step = tsStep(state, data, actions[i]);
    if (step?.error) break;
  }
  const result = state.over ? state.result : 'quit';
  if (result === 'timeout') state.result = 'lose';
  const rewards = await tsFinishRewards(state, { db, playerId }, stage, catalog);
  const cfg = catalog.battleRewardCfg || {}, goldMultiplier = rewards.goldMultiplier, abGold = goldMultiplier > 1 ? Math.round((goldMultiplier - 1) * 100) : 0;
  if (catalog.hubEnabled) {
    const drops = rewards.drop ? [{ id: rewards.drop.id, ten: rewards.drop.ten }] : [];
    const queuedUnits = rewards.units;
    const view = { result: rewards.result === 'timeout' ? 'lose' : rewards.result, reward: rewards.reward, abGold,
      killGold: rewards.killGold, winGold: rewards.winGold, kills: rewards.kills, xpTotal: rewards.xpTotal, drop: rewards.drop,
      units: queuedUnits.map((unit: any) => ({ iid: unit.iid, kills: unit.kills, xpGain: unit.xpGain })) };
    const response = { success: true, pending: true, result: view.result, reward: rewards.reward, abGold,
      killGold: rewards.killGold, winGold: rewards.winGold, kills: rewards.kills, units: queuedUnits, xpTotal: rewards.xpTotal,
      turns: state.turn, drop: rewards.drop, serverNow: Date.now() };
    return finishHub(db, playerId, run.run_id, 'ts', 'Chiến thuật: ' + (stage.ten || run.stage_id) + (view.result === 'win' ? ' (thắng)' : ' (thua)'),
      { gold: rewards.reward, xp: rewards.xpMap, drops }, view, response);
  }
  const inventory = await loadOwned(db, playerId, catalog), byId = new Map(inventory.map((item) => [item.instanceId, item]));
  const units: any[] = []; let xpTotal = 0;
  for (const unit of rewards.units) {
    const owned = byId.get(unit.iid); if (!owned) continue;
    const xp = awardXp(owned, unit.xpGain, catalog); xpTotal += xp.xp;
    units.push({ ...unit, xpGain: xp.xp, level: xp.level, exp: xp.exp, from: xp.from, levelsGained: xp.gained, gains: xp.gains, stats: xp.stats, state: xp.state });
  }
  const p = { success: true, result: rewards.result === 'timeout' ? 'lose' : rewards.result, kills: rewards.kills, tot: state.tot,
    killGold: rewards.killGold, winGold: rewards.winGold, reward: rewards.reward, abGold, newGold: 0,
    units, xpTotal, turns: state.turn, drop: rewards.drop, serverNow: Date.now() };
  return finishDirect(db, playerId, run, catalog, rewards.reward, units, rewards.drop ? [rewards.drop] : [], xpTotal, p);
}
async function tdStatus(db: any, playerId: string, catalog: any) {
  const [profile, itemRows] = await Promise.all([loadProfile(db, playerId, 'td'), loadItems(db, playerId)]);
  const activeRow = await getActiveRun(db, playerId, 'td');
  const activeRun = activeRow && !(await abandonExpiredRun(db, playerId, activeRow))
    ? { stageId: String(activeRow.stage_id || '') } : null;
  const counts = itemCounts(itemRows), ticketId = itemKindId(catalog, 'tdticket');
  return { success: true, eng: TD_ENG, data: null, serverNow: Date.now(), readyAt: num(profile.readyAt), activeRun,
    tickets: ticketId ? num(counts[ticketId]) : 0, ticketId, cfg: tdCfgPublic(catalog), stages: (catalog.tdStages || []).map(tdStageInfo), run: null };
}
async function tdStart(db: any, playerId: string, args: any[], catalog: any) {
  const stageId = String(args[1] || ''), useTicket = Boolean(args[2]), rawStage = (catalog.tdStages || []).find((x: any) => x.id === stageId);
  if (!rawStage) throw new Error('Không tìm thấy màn Tháp thủ.');
  if (rawStage.err) throw new Error('Màn này đang lỗi: ' + rawStage.err);
  const inventory = await loadOwned(db, playerId, catalog), count = inventory.length;
  if (!count) throw new Error('Kho trống, chưa có Minimon để vào Tháp thủ.');
  const profile = await loadProfile(db, playerId, 'td'), itemRows = await loadItems(db, playerId), counts = itemCounts(itemRows);
  const activeRun = await assertNoConflictingRun(db, playerId, 'td');
  const now = Date.now(), readyOld = num(profile.readyAt), ticketId = itemKindId(catalog, 'tdticket');
  if (activeRun?.snapshot?.run) {
    const prior = activeRun.snapshot.run;
    const priorView = tdView(prior, inventory, catalog, true);
    const reserveIds = (prior.allow || []).filter((id: string) => !(prior.pool || []).includes(id));
    const reserveView = tdView({ S: prior.S, wave: prior.wave, td: prior.td, lives: prior.lives, seed: prior.seed,
      pool: reserveIds, tw: prior.tw, kills: prior.kills, poolStep: prior.poolStep }, inventory, catalog, true).pool;
    return { success: true, resumed: true, run: priorView, reserve: reserveView,
      data: buildTdData(catalog), cfg: tdCfgPublic(catalog), serverNow: now, readyAt: readyOld,
      ticketUsed: false, tickets: ticketId ? num(counts[ticketId]) : 0, myItems: counts };
  }
  let readyAt = readyOld, ticketUsed = false, itemUse: any = {};
  if (now < readyOld) {
    if (!useTicket) throw new Error('Chưa hết cooldown, còn ' + Math.ceil((readyOld - now) / 60000) + ' phút. Dùng vé Tháp thủ để chơi ngay.');
    if (!ticketId || num(counts[ticketId]) < 1) throw new Error('Bạn không có vé Tháp thủ.');
    itemUse = itemUseCount(ticketId, counts); ticketUsed = true;
  } else readyAt = now + num(catalog.tdCfg?.cooldownMin, 60) * 60000;
  const c = catalog.tdCfg || {}, stage = clone(rawStage), pool = randomDraw(inventory, Math.min(count, c.poolSize));
  const tw: any = {}; pool.forEach((iid) => { tw[iid] = { tl: 1, cell: -1, pr: 'first' }; });
  stage.lvAdd = 0; // TD không cộng level creep theo level kho: tháp luôn bắt đầu từ cấp 1 trong ván
  const reserveCount = Math.min(Math.max(0, count - pool.length), num(c.poolAdd) * num(c.reserveMul));
  const reserve = randomDraw(inventory, reserveCount, Object.fromEntries(pool.map((iid) => [iid, true])));
  const allow = [...pool, ...reserve];
  await assertHubUnlocked(db, playerId, allow);
  reserve.forEach((iid) => { tw[iid] = { tl: 1, cell: -1, pr: 'first' }; });
  const runState = { v: TD_ENG, allow, S: stage, wave: 1,
    td: stage.startTd >= 0 ? stage.startTd : num(c.startTd, 200), lives: stage.lives,
    seed: Math.floor(Math.random() * 4294967296), t0: now, pool, tw, kills: 0, poolStep: c.poolStep, gold: 0, xp: 0, waves: 0 };
  const snapshot = { mode: 'td', startedAt: now, run: runState };
  const { data: started, error } = await db.rpc('game_mode_start_once', {
    p_player_id: playerId, p_mode: 'td', p_stage_id: stage.id, p_snapshot: snapshot,
    p_item_deductions: Object.entries(itemUse).map(([id, quantity]) => ({ id, quantity })),
    p_state_units: [],
    p_profile: { mode: 'td', readyAt: new Date(readyAt).toISOString(), data: {} },
  });
  if (error || !started) throw new Error(error?.message || 'Không tạo được lượt Tháp thủ.');
  if (started.reused && started.run?.snapshot?.run) {
    const prior = started.run.snapshot.run;
    const priorView = tdView(prior, inventory, catalog, true);
    const reserveIds = (prior.allow || []).filter((id: string) => !(prior.pool || []).includes(id));
    const reserveView = tdView({ S: prior.S, wave: prior.wave, td: prior.td, lives: prior.lives, seed: prior.seed,
      pool: reserveIds, tw: prior.tw, kills: prior.kills, poolStep: prior.poolStep }, inventory, catalog, true).pool;
    return { success: true, resumed: true, run: priorView, reserve: reserveView,
      data: buildTdData(catalog), cfg: tdCfgPublic(catalog), serverNow: now, readyAt,
      ticketUsed: false, tickets: ticketId ? num(counts[ticketId]) : 0, myItems: counts };
  }
  const view = tdView(runState, inventory, catalog, true);
  const reserveView = tdView({ S: stage, wave: 1, td: runState.td, lives: runState.lives, seed: runState.seed,
    pool: reserve, tw, kills: 0, poolStep: runState.poolStep }, inventory, catalog, true).pool;
  const data = buildTdData(catalog), cfgPublic = tdCfgPublic(catalog);
  return { success: true, run: view, reserve: reserveView, data, cfg: cfgPublic, serverNow: now, readyAt,
    ticketUsed, tickets: ticketId ? Math.max(0, num(counts[ticketId]) - (ticketUsed ? 1 : 0)) : 0,
    myItems: { ...counts, ...(ticketUsed ? { [ticketId]: Math.max(0, num(counts[ticketId]) - 1) } : {}) } };
}
async function tdFinish(db: any, playerId: string, args: any[], catalog: any) {
  let runRow = await getActiveRun(db, playerId, 'td');
  if (runRow && await abandonExpiredRun(db, playerId, runRow)) runRow = null;
  if (!runRow) {
    const { data: recentRows, error: recentError } = await db.from('game_mode_runs').select('status,finish_response')
      .eq('player_id', playerId).eq('mode', 'td')
      .order('started_at', { ascending: false }).limit(1);
    if (recentError) throw new Error(recentError.message);
    if (recentRows?.[0]?.status === 'Finished' && recentRows[0].finish_response) {
      return { ...recentRows[0].finish_response, duplicate: true };
    }
    throw new Error('Ván Tháp thủ không còn (đã kết thúc hoặc hết hạn).');
  }
  const run = clone(runRow.snapshot.run), c = catalog.tdCfg || {}, report = args[1] || {};
  const inventory = await loadOwned(db, playerId, catalog), byId = new Map(inventory.map((item) => [item.instanceId, item]));
  const allowed = new Set((run.allow || []).map(String));
  let waves = Array.isArray(report.waves) ? report.waves.slice(0, 500) : [];
  const maxWaves = num(c.minWaveSec) > 0 ? Math.floor((Date.now() - num(run.t0)) / (num(c.minWaveSec) * 1000)) + 1 : 500;
  if (waves.length > maxWaves) waves = waves.slice(0, maxWaves);
  const lostAt = waves.findIndex((wave: any) => Boolean(wave?.o));
  if (lostAt >= 0) waves = waves.slice(0, lostAt + 1);
  let goldFraction = 0, goldSum = 0, kills = 0, cleared = 0;
  const xpBy: any = {}; let lastPlaced: string[] = [];
  const maxRewardWave = Math.round(num(c.maxRewardWave, 60)); // trần wave được tính xu / XP, 0 = không giới hạn
  waves.forEach((input: any, index: number) => {
    const wave = index + 1, entry = input || {};
    let normalCount = Math.min(c.maxCreeps, Math.max(1, Math.round((c.creepBase + c.creepPerWave * (wave - 1)) * run.S.creepMul)));
    const boss = c.bossEvery > 0 && wave % c.bossEvery === 0;
    if (boss) normalCount = Math.max(1, Math.round(normalCount * 0.5));
    const nNorm = normalCount, normalKills = Math.max(0, Math.min(nNorm, Math.floor(num(entry.kn))));
    const bossKill = boss && entry.bk ? 1 : 0;
    const totalKills = Math.max(normalKills + bossKill, Math.min(nNorm + (boss ? 1 : 0), Math.floor(num(entry.k))));
    const damage: any = {}, placed: string[] = [];
    Object.keys(entry.dd || {}).forEach((iid) => {
      const value = Number(entry.dd[iid]);
      if (allowed.has(iid) && byId.has(iid) && Number.isFinite(value) && value > 0) damage[iid] = Math.min(value, 1e9);
    });
    (Array.isArray(entry.pl) ? entry.pl : []).forEach((iid: string) => {
      iid = String(iid); if (allowed.has(iid) && byId.has(iid) && !placed.includes(iid)) placed.push(iid);
    });
    const part = [...Object.keys(damage), ...placed.filter((iid) => !damage[iid])];
    if (!part.length) placed.splice(0, placed.length);
    const participants = part.map((iid) => byId.get(iid)).filter(Boolean);
    const abilityGold = abilityGoldMul(participants, 'td', catalog), perWave = num(c.waveGold) * wave * num(run.S.rewardMul) * abilityGold;
    const paid = !(maxRewardWave > 0 && wave > maxRewardWave);
    const gainedGold = paid ? (nNorm > 0 ? perWave * normalKills / nNorm : 0) + (bossKill ? perWave * num(c.bossGoldMul) : 0) : 0;
    const xpPool = Math.round(gainedGold * num(c.xpPerGold)), damageTotal = part.reduce((sum, iid) => sum + num(damage[iid]), 0);
    part.forEach((iid) => {
      const share = damageTotal > 0 ? num(damage[iid]) / damageTotal : 1 / Math.max(1, part.length);
      const owned = byId.get(iid);
      const xp = Math.max(0, Math.round(xpPool * share * abilityXpMul(owned, 'td', catalog)));
      if (xp > 0) xpBy[iid] = (xpBy[iid] || 0) + xp;
    });
    kills += totalKills; lastPlaced = placed;
    if (!entry.o) { cleared++; goldFraction += gainedGold; const whole = Math.floor(goldFraction + 1e-9); goldFraction -= whole; goldSum += whole; }
  });
  const placedOwned = lastPlaced.map((iid) => byId.get(iid)).filter(Boolean);
  const paidWaves = maxRewardWave > 0 ? Math.min(cleared, maxRewardWave) : cleared;
  const endGold = Math.round(num(c.endGoldPerWave) * paidWaves * num(run.S.rewardMul) * abilityGoldMul(placedOwned, 'td', catalog));
  const totalGold = goldSum + endGold, xpTotal = Object.values(xpBy).reduce((sum: number, value: any) => sum + num(value), 0);
  const drop = cleared >= num(c.dropWave) ? rollDrop(catalog, cleared >= num(c.dropWave) * 2) : null;
  const end = { waves: cleared, endGold, totalGold, totalXp: xpTotal, kills, drop, newGold: 0 };
  if (catalog.hubEnabled) {
    const response = { success: true, over: true, pending: true, logId: null, end, xps: Object.keys(xpBy).map((iid) => ({ iid, xpGain: xpBy[iid] })),
      xpTotal, candy: 0, newGold: 0, serverNow: Date.now() };
    const view = { ...end, units: response.xps };
    const drops = drop ? [{ id: drop.id, ten: drop.ten }] : [];
    return finishHub(db, playerId, runRow.run_id, 'td', 'Tháp thủ: ' + cleared + ' wave',
      { gold: totalGold, xp: xpBy, drops }, view, response);
  }
  const units: any[] = []; let appliedXp = 0;
  for (const [iid, xpValue] of Object.entries(xpBy)) {
    const owned = byId.get(iid); if (!owned) continue;
    const result = awardXp(owned, num(xpValue), catalog); appliedXp += result.xp;
    units.push({ iid, xpGain: result.xp, level: result.level, exp: result.exp, from: result.from,
      levelsGained: result.gained, gains: result.gains, stats: result.stats, state: result.state });
  }
  const response = { success: true, over: true, end: { ...end, totalXp: appliedXp }, units,
    xps: units.map((unit) => ({ iid: unit.iid, xpGain: unit.xpGain, level: unit.level, levelsGained: unit.levelsGained })),
    xpTotal: appliedXp, candy: 0, newGold: 0, myItems: {}, serverNow: Date.now() };
  return finishDirect(db, playerId, runRow, catalog, totalGold, units, drop ? [drop] : [], appliedXp, response);
}
async function dispatchMode(db: any, playerId: string, fn: string, args: any[], catalog: any) {
  switch (fn) {
    case 'rpgStart': return rpgStart(db, playerId, args, catalog);
    case 'rpgAct': return rpgAct(db, playerId, args, catalog);
    case 'tsStatus': return tsStatus(db, playerId, catalog);
    case 'tsSaveTeam': return tsSaveTeam(db, playerId, args, catalog, false);
    case 'tsAutoTeam': return tsSaveTeam(db, playerId, args, catalog, true);
    case 'tsStart': return tsStart(db, playerId, args, catalog);
    case 'tsFinish': return tsFinish(db, playerId, args, catalog);
    case 'tdStatus': return tdStatus(db, playerId, catalog);
    case 'tdStart': return tdStart(db, playerId, args, catalog);
    case 'tdFinish': return tdFinish(db, playerId, args, catalog);
    case 'tdQuit': return tdFinish(db, playerId, [args[0], { waves: [] }], catalog);
    default: return null;
  }
}
export async function handleGameModeCall(db: any, playerId: string, fn: string, args: any[]) {
  const catalog = await loadGameCatalog();
  return dispatchMode(db, playerId, fn, args || [], catalog);
}
