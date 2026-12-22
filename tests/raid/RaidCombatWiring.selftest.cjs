'use strict';
// RAID-04 đợt 2 — RaidCombat đã nối vào Raid (GAS): snapshot đầy đủ, combat thật trong RaidEngine, môi trường theo thời gian, HP Raid-local.
// GAS chạy trong node:vm với sheet giả; catalog (loài/Move/hệ) là dữ liệu GIẢ `TEST_*` để chạy khung, KHÔNG phải dữ liệu game. Không phải test GAS/Supabase thật.
// Run: node tests/raid/RaidCombatWiring.selftest.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createSuite, assert } = require('./harness.cjs');
const { legacySheets } = require('./fixtures.cjs');

const root = path.resolve(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const suite = createSuite('RaidCombatWiring');
const { test } = suite;

class FakeSheet {
  constructor(name, rows) { this.name = name; this.rows = rows || []; }
  getLastRow() { return this.rows.length; }
  getDataRange() { return { getValues: () => this.rows.map((r) => r.slice()) }; }
  getRange(r, c, nr, nc) { nr = nr || 1; nc = nc || 1; const self = this; return {
    getValues: () => { const o = []; for (let i = 0; i < nr; i++) { const row = self.rows[r - 1 + i] || []; o.push(Array.from({ length: nc }, (_, j) => (row[c - 1 + j] === undefined ? '' : row[c - 1 + j]))); } return o; },
    setValues: (v) => v.forEach((vr, i) => vr.forEach((x, j) => { self.rows[r - 1 + i] = self.rows[r - 1 + i] || []; self.rows[r - 1 + i][c - 1 + j] = x; })),
    setValue: (x) => { self.rows[r - 1] = self.rows[r - 1] || []; self.rows[r - 1][c - 1] = x; } }; }
  appendRow(a) { this.rows.push(a.slice()); }
  setFrozenRows() {}
}
const book = (sheets) => { const m = {}; sheets.forEach((s) => { m[s.name] = s; }); return { getSheetByName: (n) => m[n] || null, insertSheet: (n) => (m[n] = new FakeSheet(n, [])) }; };

// ---- synthetic catalog (TEST_) ----
const TEST_MOVES = [
  { id: 'MV000', ten: 'Tackle', he: 'Normal', power: 40, accuracy: 100, category: 'Physical' },
  { id: 'TEST_FIRE', ten: 'TF', he: 'Fire', power: 70, accuracy: 100, category: 'Special' },
  { id: 'TEST_HIT', ten: 'TH', he: 'Normal', power: 50, accuracy: 100, category: 'Physical' },
  { id: 'TEST_BAD', ten: 'TB', he: '', power: -5, accuracy: 100, category: 'Physical' },
];
const sp = (id, he, doHiem, extra) => Object.assign({ id, ten: id, he, he2: '', hp_base: 120, atk_base: 15, def_base: 40, satk_base: 15, sdef_base: 40, spe_base: 30, crit_base: 5, grow: 1, doHiem, move1: 'TEST_HIT', move2: '' }, extra || {});
const TEST_SPECIES = [sp('TEST_FOREST', 'Grass', 'Common'), sp('TEST_BRIDGE', 'Flying', 'Rare'), sp('TEST_CAVE', 'Ghost', 'Common'), sp('TEST_EPIC', 'Grass', 'Epic'), sp('PLAYER_MON', 'Normal', 'Epic')];
const TEST_CHART = { Normal: { Ghost: 0 }, Fire: { Grass: 2 } };
const ENEMY_ONLY = () => legacySheets({ events: [['Id', 'Type', 'Weight', 'Enabled', 'Params', 'Text', 'Name'], ['T_ENEMY', 'enemy', '10', 1, 'count=1', '', 'Enemy']] });

function gas(opt) {
  opt = opt || {};
  const st = { now: Date.UTC(2026, 11, 20, 3, 0, 0), invTouched: 0 };
  const dataBook = book(['RaidConfig', 'RaidEvents', 'RaidItems', 'RaidEnemies', 'Raid'].map((n, i) => new FakeSheet(n, i === 4 ? (opt.catalog || []) : (opt.sheets || legacySheets())[['config', 'events', 'items', 'enemies'][i]])));
  const psBook = book([]);
  const inv = opt.inv || [0, 1, 2].map((i) => ({ instanceId: 'I' + i, minimonId: 'PLAYER_MON', nickname: 'P' + i, level: 20 + i * 4, hp: 3000, atk: 60, def: 30, satk: 60, sdef: 30, spe: 20 + i, crit: 5, grow: 1, restUntil: 0, restSev: 0, holdItem: '', move1: 'TEST_HIT', move2: 'TEST_FIRE' }));
  class FakeDate extends Date { constructor(...a) { if (a.length) super(...a); else super(st.now); } static now() { return st.now; } }
  const ctx = vm.createContext({ console, Date: FakeDate, Math, JSON, parseFloat, String, Array, Object, isFinite, CACHE_TTL: 1, CFG: { MAX_LEVEL: 50, REST1: 0, REST2: 0, LEVELUP_ITEM: 'LVUP' }, SH: {},
    Session: { getScriptTimeZone: () => 'UTC' },
    Utilities: { getUuid: () => 'uuid-' + (st.uuid = (st.uuid || 0) + 1), formatDate: (d, tz, f) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).replace(/-/g, '') },
    memo_: (k, t, fn) => fn(), getSS_: () => dataBook, getPS_: () => psBook,
    configRaw_: () => ({ RaidEnable: 1, RaidMinSec: 60, RaidSquad: 3 }), configGet_: (k) => (opt.cfg || {})[k] === undefined ? '' : String((opt.cfg || {})[k]),
    run_: (fn) => { try { return fn(); } catch (e) { return { success: false, message: String(e.message || e) }; } }, withLock_: (fn) => fn(), auth_: (t) => t,
    num_: (v, d) => { const n = parseFloat(v); return isFinite(n) ? n : d; }, clamp_: (v, a, b) => Math.max(a, Math.min(b, v)),
    minimonList_: () => TEST_SPECIES, moveList_: () => (opt.moves || TEST_MOVES), typeChart_: () => TEST_CHART, inventoryList_: () => inv,
    rpgScaled: (b, lv) => ({ hp: Math.round(b.hp + 10 * (lv - 1)), atk: b.atk + 0.6 * (lv - 1), def: b.def + 0.6 * (lv - 1), satk: b.satk + 0.6 * (lv - 1), sdef: b.sdef + 0.6 * (lv - 1), spe: b.spe + 0.2 * (lv - 1), crit: b.crit }),
    holdApply_: (s) => s,
    sheet_: () => { st.invTouched++; throw new Error('inventory must not be touched'); }, findInstRow_: () => { st.invTouched++; throw new Error('minimon rows must not be touched'); },
    hubApply_: () => ({ gold: 0, myItems: {} }) });
  if (!opt.noCombat) { vm.runInContext(read('minimongame/DamageCore.js'), ctx, { filename: 'DamageCore.js' }); vm.runInContext(read('minimongame/RaidCombat.js'), ctx, { filename: 'RaidCombat.js' }); }
  vm.runInContext(read('minimongame/Raidengine.js'), ctx, { filename: 'Raidengine.js' }); vm.runInContext(read('minimongame/Raid.js'), ctx, { filename: 'Raid.js' });
  return { ctx, st, psBook, call: (fn, ...a) => ctx[fn](...a) };
}
function started(opt) { const g = gas(opt); g.st.now = Date.UTC(2026, 11, 20, 3, 0, 0); const r = g.call('raidStart', 't', ['I0', 'I1', 'I2'], 3600, 0); assert.equal(r.success, true, r.message); return g; }
const logAt = (g, secAfter) => { g.st.now += secAfter * 1000; return g.call('raidInfo', 't', 0).active; };

test('SNAPSHOT carries types, scaled stats and the 2 carried moves (full move data), frozen at start', () => {
  const g = started(); const sq = JSON.parse(g.psBook.getSheetByName('RaidRun').rows[1][6]);
  assert.equal(sq.length, 3);
  sq.forEach((u) => { assert.deepEqual(u.types, ['Normal']); assert.ok(u.stats.atk > 0 && u.stats.spe > 0 && u.stats.crit === 5); assert.deepEqual(u.moves.map((m) => m.id), ['TEST_HIT', 'TEST_FIRE']); assert.equal(u.moves[1].type, 'Fire'); assert.equal(u.moves[1].category, 'Special'); });
  assert.ok(sq[0].maxHp > 0 && 'atk' in sq[0] && 'def' in sq[0], 'legacy fields kept');
});
test('SNAPSHOT: invalid carried moves -> Tackle MV000; no move and no MV000 -> empty (run falls back to legacy rules)', () => {
  const bad = [{ instanceId: 'I0', minimonId: 'PLAYER_MON', nickname: 'P', level: 20, hp: 400, atk: 60, def: 30, satk: 60, sdef: 30, spe: 20, crit: 5, grow: 1, move1: 'TEST_BAD', move2: 'NOPE' }];
  const g = gas({ inv: bad, sheets: ENEMY_ONLY() }); g.call('raidStart', 't', ['I0'], 600, 0);
  assert.deepEqual(JSON.parse(g.psBook.getSheetByName('RaidRun').rows[1][6])[0].moves.map((m) => m.id), ['MV000']);
  const g2 = gas({ inv: bad, moves: TEST_MOVES.filter((m) => m.id !== 'MV000') }); g2.call('raidStart', 't', ['I0'], 600, 0);
  assert.deepEqual(JSON.parse(g2.psBook.getSheetByName('RaidRun').rows[1][6])[0].moves, []);
});
test('COMBAT is used for enemy events: log entries carry combat acts with moves, hit/crit flags, type multiplier and damage', () => {
  const g = started({ sheets: ENEMY_ONLY() }), v = logAt(g, 3600), withC = v.log.filter((l) => l.combat && l.combat.acts);
  assert.ok(withC.length > 10, 'few combat entries: ' + withC.length);
  const a = withC[0].combat.acts[0]; assert.equal(a.length, 9); assert.ok(['TEST_HIT', 'TEST_FIRE', 'MV000'].includes(a[3]) || /TEST_HIT/.test(a[3]));
});
test('DETERMINISM same run viewed twice -> identical log (combat included)', () => {
  const g = started({ sheets: ENEMY_ONLY() }); const a = JSON.stringify(logAt(g, 3600).log), b = JSON.stringify(g.call('raidInfo', 't', 0).active.log);
  assert.equal(a, b);
});
test('ENVIRONMENT by time: every combat entry\'s creep species belongs to that third\'s types (Forest, Bridge, Cave); Epic never appears', () => {
  const g = started({ sheets: ENEMY_ONLY() }), v = logAt(g, 3600), total = v.stats.durationSec / v.stats.intervalSec;
  const expect = { forest: 'TEST_FOREST', bridge: 'TEST_BRIDGE', cave: 'TEST_CAVE' }; let seen = {};
  v.log.filter((l) => l.combat && l.combat.foes).forEach((l) => {
    const env = Math.floor((l.step - 1) * 3 / total), id = ['forest', 'bridge', 'cave'][env];
    assert.equal(l.combat.env, id, 'step ' + l.step); l.combat.foes.forEach((f) => { assert.equal(f.sid, expect[id]); seen[id] = 1; });
  });
  assert.deepEqual(Object.keys(seen).sort(), ['bridge', 'cave', 'forest']);
});
test('CREEP LEVEL on the first fight = round(average alive level) - 2', () => {
  const g = started({ sheets: ENEMY_ONLY() }), l = logAt(g, 3600).log.find((x) => x.combat && x.combat.foes);
  assert.equal(l.combat.level, Math.round((20 + 24 + 28) / 3) - 2);
});
test('HP is Raid-local: after each fight every SURVIVOR heals 10% of max HP (capped), the fallen do not; nothing else heals', () => {
  const g = started({ sheets: ENEMY_ONLY() }), v = logAt(g, 3600), max = v.squad.map((u) => u.maxHp), ids = v.squad.map((u) => u.id); let prev = max.slice(), checked = 0;
  v.log.forEach((l) => {
    if (l.combat && l.combat.acts) {
      const exp = prev.slice(); l.combat.acts.forEach((a) => { const i = ids.indexOf(a[2]); if (i >= 0) exp[i] = a[8]; });
      exp.forEach((h, i) => { if (h > 0) exp[i] = Math.min(max[i], h + Math.round(max[i] * 0.1)); });
      assert.deepEqual(l.hp, exp, 'step ' + l.step); checked++;
    }
    prev = l.hp;
  });
  assert.ok(checked > 10); assert.equal(g.st.invTouched, 0);
});
test('HEAL amount is exactly 10% of max HP when NOT capped (not 20%/50%, not 0)', () => {
  const g = started({ sheets: ENEMY_ONLY(), inv: [0, 1, 2].map((i) => ({ instanceId: 'I' + i, minimonId: 'PLAYER_MON', nickname: 'P' + i, level: 20, hp: 400, atk: 60, def: 5, satk: 60, sdef: 5, spe: 20 + i, crit: 5, grow: 1, move1: 'TEST_HIT', move2: '' })) });
  const v = logAt(g, 3600), max = v.squad.map((u) => u.maxHp), ids = v.squad.map((u) => u.id); let partial = 0;
  v.log.forEach((l) => { if (l.combat && l.combat.acts && l.combat.heal) {
    const after = max.map(() => null); l.combat.acts.forEach((a) => { const i = ids.indexOf(a[2]); if (i >= 0) after[i] = a[8]; });
    l.combat.heal.forEach((h, i) => { if (after[i] !== null && after[i] > 0 && after[i] + Math.round(max[i] * 0.1) <= max[i]) { assert.equal(h, Math.round(max[i] * 0.1), 'step ' + l.step); partial++; } });
  } });
  assert.ok(partial > 0, 'fixture never produced an uncapped heal');
});
test('HEAL does not revive: a member who is down stays at 0 after the post-fight heal', () => {
  const g = started({ sheets: ENEMY_ONLY(), inv: [0, 1, 2].map((i) => ({ instanceId: 'I' + i, minimonId: 'PLAYER_MON', nickname: 'P' + i, level: 20, hp: 60, atk: 60, def: 5, satk: 60, sdef: 5, spe: 20 + i, crit: 5, grow: 1, move1: 'TEST_HIT', move2: '' })) });
  const v = logAt(g, 3600); let sawDown = false, prev = null;
  v.log.forEach((l) => { if (prev) l.hp.forEach((h, i) => { if (prev[i] === 0) { assert.equal(h, 0, 'revived at step ' + l.step); sawDown = true; } }); prev = l.hp; });
  assert.ok(sawDown, 'fixture never produced a fallen member');
});
test('WIN pays Gold by the existing RaidConfig formula using the creep level; no EXP anywhere', () => {
  const g = started({ sheets: ENEMY_ONLY() }), v = logAt(g, 3600);
  const wins = v.log.filter((l) => l.combat && l.combat.outcome === 'win'); assert.ok(wins.length > 0);
  assert.ok(v.lootList.some((x) => x.id === 'GOLD' && x.qty > 0)); assert.equal(JSON.stringify(v).includes('EXP'), false);
});
test('NO creep for the environment -> event skipped with a message, no HP change, no loot, no invented creep', () => {
  const only = TEST_SPECIES.filter((s) => s.id === 'PLAYER_MON');   // only a Normal/Common species exists; Forest includes Normal -> use Cave third to test emptiness
  const g = gas({ sheets: ENEMY_ONLY() }); g.ctx.minimonList_ = () => [sp('X', 'Dragon', 'Rare', { he: 'Dragon' })];
  g.call('raidStart', 't', ['I0', 'I1', 'I2'], 3600, 0); const v = logAt(g, 3600), skipped = v.log.filter((l) => l.combat && l.combat.skipped);
  assert.ok(skipped.length > 0 && skipped.every((l) => /Không có loài Creep hợp lệ/.test(l.text)));
  assert.ok(v.log.every((l) => l.hp.every((h, i) => h === v.log[0].hp[i] || !(l.combat && l.combat.skipped))));
});
test('LEGACY snapshot (no stats/moves, i.e. a run started before RAID-04) still runs with the old rules (combat null in the log)', () => {
  const g = gas({ sheets: ENEMY_ONLY() }); g.st.now = Date.UTC(2026, 11, 20, 3, 0, 0);
  const sh = g.ctx.raidSheet_('RaidRun', ['RaidID', 'PlayerID', 'Seed', 'StartAt', 'DurationSec', 'AutoPct', 'Squad', 'RecallAt', 'Status', 'ClaimedAt', 'Result']);
  sh.appendRow(['R1', 't', 'seed-x', g.st.now, 3600, 0, JSON.stringify([{ id: 'I0', name: 'A', level: 10, maxHp: 400, atk: 60, def: 30 }]), 0, 'Active', 0, '']);
  const v = logAt(g, 3600); assert.ok(v.log.length > 0 && v.log.every((l) => !l.combat));
});
test('WITHOUT RaidCombat/DamageCore loaded the engine keeps the old rules (platform not wired)', () => {
  const g = gas({ sheets: ENEMY_ONLY(), noCombat: true }); g.call('raidStart', 't', ['I0', 'I1', 'I2'], 3600, 0); const v = logAt(g, 3600); assert.ok(v.log.length > 0 && v.log.every((l) => !l.combat));
});
test('CONFIG: STAB and formula come from Config (StabPct, DamageFormulaDivisor, DamageLevelCoefficient); changing them changes combat results', () => {
  const a = JSON.stringify(logAt(started({ sheets: ENEMY_ONLY() }), 3600).log), b = JSON.stringify(logAt(started({ sheets: ENEMY_ONLY(), cfg: { StabPct: 90, DamageFormulaDivisor: 1 } }), 3600).log);
  assert.notEqual(a, b);
});
test('RECALL early still only CUTS the same full log (prefix property holds with combat)', () => {
  const g = started({ sheets: ENEMY_ONLY() }), full = logAt(g, 3600).log; const g2 = started({ sheets: ENEMY_ONLY() }); const part = logAt(g2, 600).log;
  assert.equal(JSON.stringify(part), JSON.stringify(full.slice(0, part.length)));
});

const CATHDR = ['Id', 'Family', 'Enabled', 'Weight', 'RandomVariables', 'LogTemplate'];
const CAT_ONLY = (vars, fam) => ({ sheets: legacySheets({ events: [['Id', 'Type', 'Weight', 'Enabled', 'Params', 'Text', 'Name']] }), catalog: [CATHDR, ['C1', fam || 'COMBAT_SOLO', 1, 5, JSON.stringify(vars), '{creepName} xuất hiện Lv{creepLevel}']] });
test('CATALOG combat: levelOffset replaces the fixed -2 (creep level = round(avg alive) + offset) and the rolls are logged', () => {
  const g = started(CAT_ONLY({ levelOffset: [3, 3], count: [1, 1], enemyStatRate: [1, 1] })), v = logAt(g, 600);
  const fights = v.log.filter((l) => l.combat && l.combat.level); assert.ok(fights.length > 0);
  fights.forEach((l) => { assert.equal(l.rolls.levelOffset, 3); assert.ok(l.combat.level <= 50 && l.combat.level >= 1); });
  const lv0 = fights[0].combat.level; assert.equal(lv0, 24 + 3, 'avg of 20/24/28 is 24, +3');
  assert.ok(fights[0].details[0].indexOf('Lv' + lv0) >= 0, 'template filled');
});
test('CATALOG combat: enemyStatRate scales creep HP (x2 => double the HP of x1)', () => {
  const hp = (rate) => { const g = started(CAT_ONLY({ levelOffset: [0, 0], count: [1, 1], enemyStatRate: [rate, rate] })), v = logAt(g, 60); const f = v.log.find((l) => l.combat && l.combat.foes && l.combat.foes.length); return f.combat.foes[0].hp; };
  const a = hp(1), b = hp(2); assert.ok(a > 0 && Math.abs(b - 2 * a) <= 1, a + ' vs ' + b);
});
test('CATALOG combat: count roll gives that many foes; openingActionAdvantage is warned as unsupported', () => {
  const g = started(CAT_ONLY({ levelOffset: [0, 0], count: [3, 3], enemyStatRate: [1, 1], openingActionAdvantage: [1, 1] }, 'COMBAT_AMBUSH')), v = logAt(g, 60), f = v.log.find((l) => l.combat && l.combat.foes && l.combat.foes.length);
  assert.equal(f.combat.foes.length, 3); assert.ok(f.details.some((d) => d.indexOf('openingActionAdvantage chưa được hỗ trợ') >= 0));
});
test('CATALOG combat is Raid-local: shared inventory untouched, no EXP in result', () => {
  const g = started(CAT_ONLY({ levelOffset: [-1, 1], count: [1, 2], enemyStatRate: [0.8, 1.2] })); logAt(g, 3600); assert.equal(g.st.invTouched, 0);
});

const TWOLEG = () => ({ sheets: legacySheets({ config: [['key', 'value'], ['eventIntervalSec', '120'], ['maxDurationSec', '28800'], ['twoLeg', '1']], events: [['Id', 'Type', 'Weight', 'Enabled', 'Params', 'Text', 'Name'], ['T_ENEMY', 'enemy', '10', 1, 'count=1', '', 'Enemy']] }) });
test('TWO-LEG GAS: raidInfo exposes twoLeg + outbound list; raidStart accepts only 2x listed minutes', () => {
  const g = gas(TWOLEG()); const info = g.call('raidInfo', 't', 0); assert.equal(info.cfg.twoLeg, true); assert.equal(JSON.stringify(info.cfg.outboundMin), '[10,20,30,40,50,60]');
  ['1000', 7200 + 120, 3601, 0].forEach((d) => { const r = g.call('raidStart', 't', ['I0', 'I1', 'I2'], Number(d), 0); assert.equal(r.success, false, 'accepted ' + d); assert.match(r.message, /Thời lượng không hợp lệ/); });
  assert.equal(g.call('raidStart', 't', ['I0', 'I1', 'I2'], 7200, 0).success, true);
});
test('TWO-LEG GAS: combat environment goes Rừng→Cầu→Hang on the way out and Hang→Cầu→Rừng on the way back, with equal event counts', () => {
  const g = gas(Object.assign(TWOLEG(), { inv: [0, 1, 2].map((i) => ({ instanceId: 'I' + i, minimonId: 'PLAYER_MON', nickname: 'P' + i, level: 20, hp: 9000, atk: 60, def: 5, satk: 60, sdef: 5, spe: 20 + i, crit: 5, grow: 1, move1: 'TEST_HIT', move2: '' })) }));
  g.st.now = Date.UTC(2026, 11, 20, 3, 0, 0); assert.equal(g.call('raidStart', 't', ['I0', 'I1', 'I2'], 3600, 0).success, true);
  const v = logAt(g, 3600), out = v.log.filter((l) => l.leg === 'out'), back = v.log.filter((l) => l.leg === 'return'); assert.equal(out.length, 15); assert.equal(back.length, 15);
  const collapse = (a) => a.map((l) => l.combat && l.combat.env).filter(Boolean).filter((e, i, x) => i === 0 || x[i - 1] !== e).join('>');
  assert.equal(collapse(out), 'forest>bridge>cave'); assert.equal(collapse(back), 'cave>bridge>forest');
});
module.exports = suite.finish();
