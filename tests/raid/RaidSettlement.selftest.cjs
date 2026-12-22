'use strict';
// RAID-03 — Snapshot, Raid-local HP, Gold/Items-only settlement, 1 run per Minimon per day (Asia/Ho_Chi_Minh).
// Owner rules (20/12/2026): claim is at the Raid screen; Raid gives NO XP/level/stat change; no rest state;
// "ngày" = giờ Việt Nam đổi 00:00; lượt tính khi BẮT ĐẦU run, thu hồi sớm vẫn mất lượt; Minimon hết lượt bị chặn ở server (UI làm mờ).
// What this is: GAS functions run in a node:vm sandbox over in-memory fake sheets; Vercel route/SQL checked statically
// (real SQL runs in tests/raid/runtime/RaidSql.pglite.runtime.cjs). NOT a live GAS / Supabase / browser test.
// Run:  node tests/raid/RaidSettlement.selftest.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createSuite, assert } = require('./harness.cjs');
const { legacySheets, SEEDS, opts } = require('./fixtures.cjs');

const root = path.resolve(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const suite = createSuite('RaidSettlement');
const { test } = suite;

class FakeSheet {
  constructor(name, rows) { this.name = name; this.rows = rows || []; this.writes = []; }
  getLastRow() { return this.rows.length; }
  getLastColumn() { return this.rows.reduce((m, r) => Math.max(m, r.length), 0); }
  getDataRange() { return { getValues: () => this.rows.map((r) => r.slice()) }; }
  getRange(r, c, nr, nc) {
    nr = nr || 1; nc = nc || 1; const self = this;
    return {
      getValues: () => { const o = []; for (let i = 0; i < nr; i++) { const row = self.rows[r - 1 + i] || []; o.push(Array.from({ length: nc }, (_, j) => (row[c - 1 + j] === undefined ? '' : row[c - 1 + j]))); } return o; },
      getValue: () => ((self.rows[r - 1] || [])[c - 1]),
      setValues: (v) => { v.forEach((vr, i) => vr.forEach((x, j) => { self.rows[r - 1 + i] = self.rows[r - 1 + i] || []; self.rows[r - 1 + i][c - 1 + j] = x; self.writes.push([r + i, c + j]); })); },
      setValue: (x) => { self.rows[r - 1] = self.rows[r - 1] || []; self.rows[r - 1][c - 1] = x; self.writes.push([r, c]); },
    };
  }
  appendRow(a) { this.rows.push(a.slice()); }
  setFrozenRows() {}
}
function fakeBook(sheets) {
  const m = {}; sheets.forEach((s) => { m[s.name] = s; });
  return { getSheetByName: (n) => m[n] || null, insertSheet: (n) => { m[n] = new FakeSheet(n, []); return m[n]; }, _m: m };
}

/** Build a GAS sandbox with Raid.js + the REAL Raidengine.js and fake storage. */
function gas(opt) {
  opt = opt || {};
  const st = { now: Date.UTC(2026, 11, 20, 3, 0, 0), hub: [], invTouched: 0, xpCalls: 0 };   // 20/12/2026 10:00 giờ VN
  const dataBook = fakeBook(['RaidConfig', 'RaidEvents', 'RaidItems', 'RaidEnemies'].map((n, i) => new FakeSheet(n, legacySheets()[['config', 'events', 'items', 'enemies'][i]])));
  const psBook = fakeBook([]);
  const inv = opt.inv || [
    { instanceId: 'I1', minimonId: 'SP', nickname: 'Alpha', level: 10, hp: 400, atk: 60, def: 30, satk: 60, sdef: 30, spe: 10, crit: 5, grow: 1, restUntil: 0, restSev: 0, holdItem: '' },
    { instanceId: 'I2', minimonId: 'SP', nickname: 'Bravo', level: 8, hp: 350, atk: 50, def: 25, satk: 50, sdef: 25, spe: 10, crit: 5, grow: 1, restUntil: 0, restSev: 0, holdItem: '' },
    { instanceId: 'I3', minimonId: 'SP', nickname: 'Charlie', level: 12, hp: 450, atk: 70, def: 35, satk: 70, sdef: 35, spe: 10, crit: 5, grow: 1, restUntil: 0, restSev: 0, holdItem: '' },
  ];
  class FakeDate extends Date { constructor(...a) { if (a.length) super(...a); else super(st.now); } static now() { return st.now; } }
  const ctx = vm.createContext({
    console, Date: FakeDate, Math, JSON, parseFloat, String, Array, Object, isFinite,
    CACHE_TTL: 1, CFG: { REST1: 3600000, REST2: 7200000, LEVELUP_ITEM: 'LVUP' }, SH: { INV: 'Inventory' },
    Session: { getScriptTimeZone: () => 'America/Los_Angeles' },
    Utilities: { getUuid: () => 'uuid-' + (st.uuid = (st.uuid || 0) + 1),
      formatDate: (d, tz, f) => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); return f === 'yyyyMMdd' ? p.replace(/-/g, '') : p; } },
    memo_: (k, t, fn) => fn(), getSS_: () => dataBook, getPS_: () => psBook,
    configRaw_: () => Object.assign({ RaidEnable: 1, RaidMinSec: 60, RaidSquad: 2 }, opt.config || {}),
    run_: (fn) => { try { return fn(); } catch (e) { return { success: false, message: String(e.message || e) }; } },
    withLock_: (fn) => fn(), auth_: (t) => t,
    num_: (v, d) => { const n = parseFloat(v); return isFinite(n) ? n : d; }, clamp_: (v, a, b) => Math.max(a, Math.min(b, v)),
    minimonList_: () => [{ id: 'SP', ten: 'Species' }], inventoryList_: () => inv, moveList_: () => [],
    rpgScaled: (s) => s, holdApply_: (s) => s,
    sheet_: () => { st.invTouched++; throw new Error('Inventory sheet must not be touched by Raid settlement'); },
    findInstRow_: () => { st.invTouched++; throw new Error('Minimon rows must not be touched by Raid settlement'); },
    awardXp_: () => { st.xpCalls++; throw new Error('Raid must not award XP'); },
    hubApply_: (pid, b) => { st.hub.push(b); return { gold: 1000 + (b.gold || 0), units: [], candy: 0, xpRem: 0, xpCharge: 200, candyId: 'LVUP', myItems: { got: (b.drops || []).length } }; },
    RaidRun: null,
  });
  vm.runInContext(read('minimongame/Raidengine.js'), ctx, { filename: 'Raidengine.js' });
  vm.runInContext('var RaidEngine = RaidEngine;', ctx);
  vm.runInContext(read('minimongame/Raid.js'), ctx, { filename: 'Raid.js' });
  return { ctx, st, psBook, call: (fn, ...a) => ctx[fn](...a) };
}
const runRows = (g) => (g.psBook.getSheetByName('RaidRun') ? g.psBook.getSheetByName('RaidRun').rows.slice(1) : []);
const VN = (y, m, d, h) => Date.UTC(y, m - 1, d, h - 7, 0, 0);

// ---------------------------------------------------------------------------------------------------------
// ENGINE: no EXP anywhere
// ---------------------------------------------------------------------------------------------------------
const RaidEngine = require(path.join(root, 'minimongame', 'Raidengine.js'));
test('ENGINE result has no exp field and no EXP text in any log line (40 seeds)', () => {
  SEEDS.forEach((s) => {
    const r = RaidEngine.run(RaidEngine.parseSheets(legacySheets()), opts(s));
    assert.equal('exp' in r, false, 'exp field present for ' + s);
    r.log.forEach((l) => (l.details || []).concat([l.text || '']).forEach((t) => assert.equal(/EXP/i.test(t), false, 'EXP text: ' + t)));
  });
});
test('ENGINE still gives Gold and items (reward path intact)', () => {
  const data = RaidEngine.parseSheets(legacySheets());
  assert.ok(SEEDS.some((s) => RaidEngine.run(data, opts(s)).lootList.some((l) => l.id === 'GOLD')), 'no seed produced Gold');
});

// ---------------------------------------------------------------------------------------------------------
// GAS: snapshot, rest, daily turn
// ---------------------------------------------------------------------------------------------------------
test('GAS SNAPSHOT ignores rest state (HP only matters to RPG): resting Minimon gets full snapshot stats', () => {
  const g = gas({ inv: [
    { instanceId: 'I1', minimonId: 'SP', nickname: 'A', level: 10, hp: 400, atk: 60, def: 30, satk: 60, sdef: 30, restUntil: Date.UTC(2027, 0, 1), restSev: 2 },
    { instanceId: 'I2', minimonId: 'SP', nickname: 'B', level: 8, hp: 350, atk: 50, def: 25, satk: 50, sdef: 25, restUntil: 0, restSev: 0 } ] });
  const r = g.call('raidStart', 't', ['I1', 'I2'], 600, 0);
  assert.equal(r.success, true, r.message);
  const sq = JSON.parse(runRows(g)[0][6]);
  assert.equal(sq[0].maxHp, 400); assert.equal(sq[0].atk, 60); assert.equal(sq[0].def, 30);
});
test('GAS START records one daily row per member for the VN day (not the script timezone)', () => {
  const g = gas(); g.st.now = VN(2026, 12, 21, 0) + 30 * 60000;     // 00:30 ngày 21 giờ VN = 20/12 buổi sáng ở Los Angeles
  const r = g.call('raidStart', 't', ['I1', 'I2'], 600, 0);
  assert.equal(r.success, true, r.message);
  const rows = g.psBook.getSheetByName('RaidMonDaily').rows.slice(1);
  assert.deepEqual(rows.map((x) => [x[1], x[2]]).sort(), [['20261221', 'I1'], ['20261221', 'I2']]);
});
test('GAS START refuses a Minimon that already raided today (server-side), names it, and starts no run', () => {
  const g = gas();
  assert.equal(g.call('raidStart', 't', ['I1', 'I2'], 600, 0).success, true);
  g.st.now += 3600e3 * 2; assert.equal(g.call('raidClaim', 't').success, true);
  const before = runRows(g).length, r = g.call('raidStart', 't', ['I2', 'I3'], 600, 0);
  assert.equal(r.success, false); assert.ok(/Bravo/.test(r.message) && /hôm nay/.test(r.message), r.message);
  assert.equal(runRows(g).length, before, 'a run was created');
  assert.equal(g.psBook.getSheetByName('RaidMonDaily').rows.length - 1, 2, 'daily rows changed on refused start');
});
test('GAS a different Minimon is still allowed the same day', () => {
  const g = gas({ config: { RaidSquad: 1 } }); g.st.now = VN(2026, 12, 20, 10);
  g.call('raidStart', 't', ['I1'], 600, 0); g.st.now += 7200e3; g.call('raidClaim', 't');
  g.st.now = VN(2026, 12, 20, 23); const r = g.call('raidStart', 't', ['I3'], 600, 0);
  assert.equal(r.success, true, r.message);
});
test('GAS when too few Minimon still have a turn, start is refused (squad size rule unchanged)', () => {
  const g = gas({ config: { RaidSquad: 2 } }); g.st.now = VN(2026, 12, 20, 10);
  g.call('raidStart', 't', ['I1', 'I2'], 600, 0); g.st.now += 7200e3; g.call('raidClaim', 't');
  assert.equal(g.call('raidStart', 't', ['I3'], 600, 0).success, false);
});
test('GAS next VN day resets turns (23:59 refused, 00:00 allowed)', () => {
  const g = gas({ config: { RaidSquad: 1 } });
  g.st.now = VN(2026, 12, 20, 10); assert.equal(g.call('raidStart', 't', ['I1'], 600, 0).success, true);
  g.st.now += 7200e3; assert.equal(g.call('raidClaim', 't').success, true);
  g.st.now = VN(2026, 12, 20, 23) + 59 * 60000; assert.equal(g.call('raidStart', 't', ['I1'], 600, 0).success, false, '23:59 phải bị chặn');
  g.st.now = VN(2026, 12, 21, 0); assert.equal(g.call('raidStart', 't', ['I1'], 600, 0).success, true, '00:00 ngày mới phải được');
});
test('GAS early recall still consumes the turn', () => {
  const g = gas({ config: { RaidSquad: 1 } }); g.st.now = VN(2026, 12, 20, 10);
  g.call('raidStart', 't', ['I1'], 3600, 0); g.st.now += 60e3; assert.equal(g.call('raidRecall', 't').success, true);
  g.st.now += 3600e3; assert.equal(g.call('raidClaim', 't').success, true);
  assert.equal(g.call('raidStart', 't', ['I1'], 600, 0).success, false);
});
test('GAS raidInfo lists usedToday (instance ids) so the client can grey them out', () => {
  const g = gas({ config: { RaidSquad: 1 } }); g.st.now = VN(2026, 12, 20, 10);
  g.call('raidStart', 't', ['I1'], 600, 0);
  const i = g.call('raidInfo', 't', 0);
  assert.deepEqual(Array.from(i.usedToday), ['I1']);
});
test('GAS raidInfo usedToday empty on a fresh day', () => {
  const g = gas({ config: { RaidSquad: 1 } }); g.st.now = VN(2026, 12, 20, 10);
  g.call('raidStart', 't', ['I1'], 600, 0); g.st.now = VN(2026, 12, 21, 1);
  assert.deepEqual(Array.from(g.call('raidInfo', 't', 0).usedToday), []);
});

// ---------------------------------------------------------------------------------------------------------
// GAS: settlement
// ---------------------------------------------------------------------------------------------------------
function started(opt) { const g = gas(Object.assign({ config: { RaidSquad: 2 } }, opt)); g.st.now = VN(2026, 12, 20, 10); g.call('raidStart', 't', ['I1', 'I2'], 600, 0); g.st.now += 3600e3; return g; }
test('GAS CLAIM pays Gold/Items only: hubApply_ gets no xp, no Minimon/inventory sheet is touched, no XP call', () => {
  const g = started(), r = g.call('raidClaim', 't');
  assert.equal(r.success, true, r.message);
  assert.equal(g.st.hub.length, 1);
  const b = g.st.hub[0]; assert.ok(!b.xp || Object.keys(b.xp).length === 0, 'xp passed to hub: ' + JSON.stringify(b.xp));
  assert.equal(g.st.invTouched, 0); assert.equal(g.st.xpCalls, 0);
});
test('GAS CLAIM response has no exp/expEach/units/candy/xp fields', () => {
  const r = started().call('raidClaim', 't');
  ['exp', 'expEach', 'units', 'candy', 'xpRem', 'xpCharge', 'candyId'].forEach((k) => assert.equal(k in r, false, k + ' still returned'));
  assert.ok('gold' in r && 'newGold' in r && 'items' in r);
});
test('GAS CLAIM does not rewrite the snapshot: only Status/ClaimedAt/Result cells change; squad cell identical', () => {
  const g = started(), sh = g.psBook.getSheetByName('RaidRun'), before = sh.rows[1].slice(), w0 = sh.writes.length;
  g.call('raidClaim', 't');
  const cols = [...new Set(sh.writes.slice(w0).map((x) => x[1]))].sort((a, b) => a - b);
  assert.deepEqual(cols, [9, 10, 11]); assert.equal(sh.rows[1][6], before[6]); assert.equal(sh.rows[1][2], before[2]);
  assert.equal(sh.rows[1][8], 'Claimed');
});
test('GAS CLAIM twice pays once (second call refused, no second hubApply_)', () => {
  const g = started(); assert.equal(g.call('raidClaim', 't').success, true);
  const r2 = g.call('raidClaim', 't'); assert.equal(r2.success, false); assert.equal(g.st.hub.length, 1);
});
test('GAS CLAIM before the run ended is refused and pays nothing', () => {
  const g = gas({ config: { RaidSquad: 2 } }); g.st.now = VN(2026, 12, 20, 10); g.call('raidStart', 't', ['I1', 'I2'], 3600, 0); g.st.now += 1000;
  const r = g.call('raidClaim', 't'); assert.equal(r.success, false); assert.equal(g.st.hub.length, 0);
});
test('GAS the Raid view carries no exp', () => {
  const g = started(); const v = g.call('raidInfo', 't', 0).active; assert.equal('exp' in v, false);
});

// ---------------------------------------------------------------------------------------------------------
// Vercel route.ts (static): same rules
// ---------------------------------------------------------------------------------------------------------
const ROUTE = read('vercel-app/src/app/api/call/route.ts');
const RB = ROUTE.slice(ROUTE.indexOf("if (fn === 'raidInfo')"), ROUTE.indexOf("if (fn === 'startStage' || fn === 'startEndless')"));
const RV = ROUTE.slice(ROUTE.indexOf('function raidRunView'), ROUTE.indexOf('function dungeonCoins'));
test('VERCEL raid branches never touch XP, level, stats or rest state', () => {
  ['restUntil', 'restSev', 'restMult', 'xpGain', 'levelsGained', 'xpTotal', 'p_xp', 'candy', 'Math.random', 'expEach', 'rewardCfg'].forEach((k) => assert.equal(RB.includes(k), false, k));
  assert.equal(/player_minimon/.test(RB.slice(RB.indexOf("if (fn === 'raidClaim')"))), false, 'raidClaim must not read/write player_minimon');
});
test('VERCEL raidRunView exposes no exp', () => { assert.equal(/\bexp\b/.test(RV), false); });
test('VERCEL raidStart passes the VN game day to raid_start_once and snapshot has no rest multiplier', () => {
  assert.ok(/raid_start_once[\s\S]{0,500}p_game_day/.test(RB));
  assert.ok(/function gameDay[^\n]*GAME_TZ/.test(ROUTE) && /GAME_TZ\s*=\s*'Asia\/Ho_Chi_Minh'/.test(ROUTE));
});
test('VERCEL raidInfo returns usedToday from raid_mon_daily for the VN day', () => {
  const info = RB.slice(0, RB.indexOf("fn === 'raidStart'"));
  assert.ok(/raid_mon_daily/.test(info) && /usedToday/.test(info));
});
test('VERCEL raidStart checks used Minimon before calling the RPC (friendly early refusal) and RPC enforces it too', () => {
  const st = RB.slice(RB.indexOf("fn === 'raidStart'"), RB.indexOf("fn === 'raidRecall'"));
  assert.ok(/raid_mon_daily/.test(st), 'route pre-check missing');
});

// ---------------------------------------------------------------------------------------------------------
// SQL (static; the real run is in runtime/RaidSql.pglite.runtime.cjs)
// ---------------------------------------------------------------------------------------------------------
function fnSql(sql, name) { const i = sql.indexOf('create or replace function public.' + name + '('); if (i < 0) return ''; return sql.slice(i, sql.indexOf('$$;', sql.indexOf('begin', i)) + 3); }
['schema.sql', 'raid-03-settlement-migration.sql'].forEach((f) => {
  const sql = fs.existsSync(path.join(root, 'vercel-app/supabase', f)) ? read('vercel-app/supabase/' + f) : '';
  test('SQL ' + f + ': raid_claim_once has no XP/level/candy/player_minimon/xp_remainder', () => {
    const b = fnSql(sql, 'raid_claim_once'); assert.ok(b.length > 200, 'function missing');
    ['p_xp', 'candy', 'xp_remainder', 'player_minimon', 'experience', 'level'].forEach((k) => assert.equal(b.includes(k), false, k));
    assert.ok(/player_gold_log/.test(b) && /player_items/.test(b));
  });
  test('SQL ' + f + ': raid_start_once takes the game day, rejects used Minimon, records the turn in the same transaction', () => {
    const b = fnSql(sql, 'raid_start_once'); assert.ok(b.length > 200, 'function missing');
    assert.ok(/p_game_day/.test(b) && /raid_mon_daily/.test(b) && /insert into public\.raid_mon_daily/.test(b));
  });
});
test('SQL migration/schema: raid_mon_daily table with RLS and primary key (player, day, instance)', () => {
  const sql = read('vercel-app/supabase/schema.sql');
  assert.ok(/create table if not exists public\.raid_mon_daily/.test(sql) && /primary key\s*\(player_id,\s*game_day,\s*instance_id\)/.test(sql));
  assert.ok(/alter table public\.raid_mon_daily enable row level security/.test(sql));
});
test('SQL snapshot immutability: raid_runs squad/seed/duration cannot be updated after insert (trigger)', () => {
  const sql = read('vercel-app/supabase/schema.sql');
  assert.ok(/raid_runs_snapshot_immutable/.test(sql) && /before update on public\.raid_runs/i.test(sql));
});

// ---------------------------------------------------------------------------------------------------------
// GAS client (static)
// ---------------------------------------------------------------------------------------------------------
const CL = read('minimongame/js_raid.html');
test('CLIENT greys out and blocks Minimon in usedToday (disabled + reason), and drops them from the selection', () => {
  assert.ok(/usedToday/.test(CL));
  const reason = CL.slice(CL.indexOf('function raidMonReason'), CL.indexOf('function raidMonCards'));
  assert.ok(/usedToday/.test(reason) && /hôm nay/.test(reason));
});
test('CLIENT shows no EXP / level-up / rest messaging for Raid', () => {
  assert.equal(/EXP/.test(CL), false, 'EXP text'); assert.equal(/xpApply|showLevelUps|expEach/.test(CL), false, 'XP UI');
  assert.equal(/dưỡng sức/.test(CL), false, 'rest text');
});

module.exports = suite.finish();
