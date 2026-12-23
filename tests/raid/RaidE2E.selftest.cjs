'use strict';
// RAID-08 — E2E toàn trình trên GAS (node:vm, sheet giả): bắt đầu → xem log theo thời gian → kết thúc/gọi về/gục → nhận thưởng; combat thật + Event Catalog + lịch đi/về cùng bật.
// GAS chạy trong node:vm với sheet giả; catalog (loài/Move/hệ) là dữ liệu GIẢ `TEST_*` để chạy khung, KHÔNG phải dữ liệu game. Không phải test GAS/Supabase thật.
// Run: node tests/raid/RaidE2E.selftest.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createSuite, assert } = require('./harness.cjs');
const { legacySheets } = require('./fixtures.cjs');

const root = path.resolve(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const suite = createSuite('RaidE2E');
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
  const st = { now: Date.UTC(2026, 11, 20, 3, 0, 0), invTouched: 0, hub: [] };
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
    hubApply_: (pid, b) => { st.hub.push(b); return { gold: 1000 + (b.gold || 0), myItems: {} }; } });
  if (!opt.noCombat) { vm.runInContext(read('minimongame/DamageCore.js'), ctx, { filename: 'DamageCore.js' }); vm.runInContext(read('minimongame/RaidCombat.js'), ctx, { filename: 'RaidCombat.js' }); }
  vm.runInContext(read('minimongame/Raidengine.js'), ctx, { filename: 'Raidengine.js' }); vm.runInContext(read('minimongame/Raid.js'), ctx, { filename: 'Raid.js' });
  return { ctx, st, psBook, call: (fn, ...a) => ctx[fn](...a) };
}
function started(opt) { const g = gas(opt); g.st.now = Date.UTC(2026, 11, 20, 3, 0, 0); const r = g.call('raidStart', 't', ['I0', 'I1', 'I2'], 3600, 0); assert.equal(r.success, true, r.message); return g; }
const logAt = (g, secAfter) => { g.st.now += secAfter * 1000; return g.call('raidInfo', 't', 0).active; };


// ---- scenario: twoLeg + combat + catalog (weights/enabled are TEST-ONLY numbers, not balance) ----
const CATH = ['Id', 'Family', 'Enabled', 'Weight', 'RandomVariables', 'LogTemplate'];
const CATROWS = [
  ['REST_T', 'REST', 1, 3, '{"healPct":[5,18],"targetMode":["lowest","all"]}', 'Nghỉ'],
  ['HAZ_T', 'HAZARD', 1, 3, '{"damagePct":[3,12],"targetCount":[1,3],"avoidChance":[0.05,0.35]}', 'Hazard'],
  ['TRE_T', 'TREASURE', 1, 3, '{"gold":[5,35],"itemChance":[0.05,0.35],"itemQty":[1,2]}', 'Kho báu'],
  ['COMBAT_SOLO_T', 'COMBAT_SOLO', 1, 8, '{"levelOffset":[-2,2],"count":[1,2],"enemyStatRate":[0.82,1.08]}', '{creepName} Lv{creepLevel}'],
];
const E2E = (extra) => Object.assign({ sheets: legacySheets({ config: [['key', 'value'], ['eventIntervalSec', '120'], ['maxDurationSec', '28800'], ['twoLeg', '1']], events: [['Id', 'Type', 'Weight', 'Enabled', 'Params', 'Text', 'Name']] }), catalog: [CATH].concat(CATROWS),
  inv: [0, 1, 2].map((i) => ({ instanceId: 'I' + i, minimonId: 'PLAYER_MON', nickname: 'P' + i, level: 20 + i * 4, hp: 3000, atk: 60, def: 30, satk: 60, sdef: 30, spe: 20 + i, crit: 5, grow: 1, restUntil: 0, restSev: 0, holdItem: '', move1: 'TEST_HIT', move2: 'TEST_FIRE' })) }, extra || {});
const go = (g, dur) => g.call('raidStart', 't', ['I0', 'I1', 'I2'], dur || 3600, 0);

test('E2E lifecycle: start → running view → ended view → claim pays Gold+Items once, no XP', () => {
  const g = gas(E2E()); assert.equal(go(g).success, true);
  const mid = logAt(g, 1800); assert.equal(mid.status, 'running'); assert.equal(mid.log.length, 15); assert.ok(mid.log.every((l) => l.leg === 'out'));
  const end = logAt(g, 1800); assert.equal(end.status, 'ended'); assert.equal(end.endReason, 'time'); assert.equal(end.log.length, 30);
  assert.equal(end.log.filter((l) => l.leg === 'out').length, 15); assert.equal(end.log.filter((l) => l.leg === 'return').length, 15);
  const cl = g.call('raidClaim', 't'); assert.equal(cl.success, true, cl.message); assert.equal(g.st.hub.length, 1);
  const goldLoot = (end.lootList.find((x) => x.id === 'GOLD') || { qty: 0 }).qty; assert.equal(g.st.hub[0].gold, goldLoot); assert.ok(goldLoot > 0);
  assert.equal(JSON.stringify(Object.keys(g.st.hub[0]).sort()), '["drops","gold","src"]');
  ['exp', 'xp', 'candy', 'units', 'level'].forEach((k) => assert.equal(k in cl, false, 'claim leaked ' + k));
  assert.equal(g.st.invTouched, 0);
  assert.equal(g.call('raidClaim', 't').success, false, 'second claim must fail');
  assert.equal(g.st.hub.length, 1, 'no double payment');
});
test('E2E polling is append-only: every prefix seen while running equals the prefix of the final log', () => {
  const g = gas(E2E()); go(g); const seen = []; for (let k = 0; k < 30; k++) seen.push(logAt(g, 120).log);
  const final = seen[seen.length - 1]; seen.forEach((lg, i) => { assert.equal(JSON.stringify(lg), JSON.stringify(final.slice(0, lg.length)), 'poll ' + i); });
  assert.ok(final.length >= 29);
});
test('E2E determinism across independent sandboxes (same data + same seed) => identical log and loot', () => {
  const run = () => { const g = gas(E2E()); go(g); const v = logAt(g, 3600); return JSON.stringify({ log: v.log, loot: v.lootList, squad: v.squad }); };
  assert.equal(run(), run());
});
test('E2E snapshot is immutable: changing the Minimon in the inventory after start does not change the run', () => {
  const o = E2E(), g = gas(o); go(g); const before = JSON.stringify(logAt(g, 3600).log);
  o.inv.forEach((u) => { u.level = 99; u.hp = 1; u.atk = 1; u.move1 = ''; });
  assert.equal(JSON.stringify(g.call('raidInfo', 't', 0).active.log), before);
});
test('E2E early recall: log is cut at the recall time, turn is still spent, claim works', () => {
  const g = gas(E2E()); go(g); logAt(g, 600); const rc = g.call('raidRecall', 't'); assert.equal(rc.success, true, rc.message);
  const v = g.call('raidInfo', 't', 0); assert.equal(v.active.status, 'ended'); assert.equal(v.active.endReason, 'recall'); assert.equal(v.active.log.length, 5);
  assert.equal(JSON.stringify(v.usedToday.slice().sort()), '["I0","I1","I2"]');
  assert.equal(g.call('raidClaim', 't').success, true);
  const again = go(g); assert.equal(again.success, false); assert.match(again.message, /đã raid hôm nay/);
});
test('E2E wipe: whole squad down ends the run early, keeps only lootKeepOnWipe of the loot, claim pays that amount', () => {
  const o = E2E({ sheets: legacySheets({ config: [['key', 'value'], ['eventIntervalSec', '120'], ['maxDurationSec', '28800'], ['twoLeg', '1'], ['lootKeepOnWipe', '0.5']], events: [['Id', 'Type', 'Weight', 'Enabled', 'Params', 'Text', 'Name']] }), catalog: [CATH, ['COMBAT_SOLO_T', 'COMBAT_SOLO', 1, 8, '{"levelOffset":[8,8],"count":[4,4],"enemyStatRate":[3,3]}', '']] });
  o.inv.forEach((u) => { u.hp = 20; u.def = 1; u.sdef = 1; });
  const g = gas(o); go(g); const v = logAt(g, 3600); assert.equal(v.endReason, 'wipe'); assert.ok(v.log.length < 30); assert.ok(v.squad.every((u) => u.hp === 0));
  const cl = g.call('raidClaim', 't'); assert.equal(cl.success, true, cl.message); assert.equal(cl.reason, 'wipe'); assert.equal(g.st.hub.length, 1);
  assert.equal(g.st.hub[0].gold, cl.gold); assert.equal(g.st.invTouched, 0);
});
test('E2E wipe loot rule: lootKeepOnWipe=1 keeps the loot, =0 keeps none (claim amount follows the config)', () => {
  const mk = (keep) => { const o = E2E({ sheets: legacySheets({ config: [['key', 'value'], ['eventIntervalSec', '120'], ['maxDurationSec', '28800'], ['twoLeg', '1'], ['lootKeepOnWipe', String(keep)]], events: [['Id', 'Type', 'Weight', 'Enabled', 'Params', 'Text', 'Name']] }),
      catalog: [CATH, ['TRE_T', 'TREASURE', 1, 30, '{"gold":[20,20],"itemChance":[0,0],"itemQty":[1,1]}', ''], ['COMBAT_SOLO_T', 'COMBAT_SOLO', 1, 2, '{"levelOffset":[8,8],"count":[4,4],"enemyStatRate":[3,3]}', '']] });
    o.inv.forEach((u) => { u.hp = 20; u.def = 1; u.sdef = 1; }); const g = gas(o); go(g); const v = logAt(g, 3600); assert.equal(v.endReason, 'wipe'); const cl = g.call('raidClaim', 't'); assert.equal(cl.success, true, cl.message); return cl.gold; };
  const all = mk(1), none = mk(0); assert.ok(all > 0, 'fixture must collect gold before the wipe'); assert.equal(none, 0);
});
test('E2E populated Catalog replaces legacy RaidEvents; all-disabled Catalog produces no legacy events', () => {
  const { build } = require('../../tools/raid-catalog-to-sheet.cjs'); const rows = build().tsv.trim().split('\\n').map((l) => l.split('\\t'));
  const legacy = { sheets: legacySheets({ config: [['key', 'value'], ['eventIntervalSec', '120'], ['maxDurationSec', '28800'], ['twoLeg', '1']], events: [['Id', 'Type', 'Weight', 'Enabled', 'Params', 'Text', 'Name'], ['T_ENEMY', 'enemy', '10', 1, 'count=1', '', 'Enemy'], ['T_ITEM', 'item', '5', 1, 'pool=drop;rolls=1', '', 'Item']] }) };
  const g = gas(Object.assign({}, E2E(), legacy, { catalog: rows.map((r) => r.map((c) => c.replace(/^"|"$/g, ''))) }));
  go(g); const log = logAt(g, 3600).log;
  assert.ok(log.length > 0);
  assert.ok(log.every((entry) => !['T_ENEMY', 'T_ITEM'].includes(entry.eventId || entry.id)), 'legacy event leaked into populated Catalog run');
  assert.ok(log.every((entry) => !/Enemy|Nhặt được/.test(JSON.stringify(entry))), 'legacy event text leaked into Catalog run');
});
test('PERF (indicative, Node, fake data): worst-case 8h run at 60s/event with combat — compute time per view and log size stay bounded', () => {
  const o = E2E({ sheets: legacySheets({ config: [['key', 'value'], ['eventIntervalSec', '60'], ['maxDurationSec', '28800']], events: [['Id', 'Type', 'Weight', 'Enabled', 'Params', 'Text', 'Name'], ['T_ENEMY', 'enemy', '10', 1, 'count=3', '', 'Enemy']] }), catalog: [] });
  o.inv.forEach((u) => { u.hp = 200000; }); const g = gas(o); assert.equal(g.call('raidStart', 't', ['I0', 'I1', 'I2'], 28800, 0).success, true);
  g.st.now += 28800 * 1000; const t0 = Date.now(), v = g.call('raidInfo', 't', 0).active, ms = Date.now() - t0, bytes = JSON.stringify(v).length;
  console.log('      [perf] 480 steps, combat on: ' + ms + ' ms per view, payload ' + Math.round(bytes / 1024) + ' KB, log entries ' + v.log.length);
  assert.ok(v.log.length >= 400); assert.ok(ms < 5000, ms + ' ms'); assert.ok(bytes < 5 * 1024 * 1024, bytes + ' bytes');
});
module.exports = suite.finish();
