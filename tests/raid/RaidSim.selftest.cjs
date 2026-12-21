'use strict';
// RAID-06 — công cụ mô phỏng: tất định, chỉ đọc, tổng hợp đúng; vỏ GAS chạy với dữ liệu giả và KHÔNG ghi Sheet/kho.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { createSuite, assert } = require('./harness.cjs');
const F = require('./fixtures.cjs');
const root = path.resolve(__dirname, '..', '..');
const E = require(path.join(root, 'minimongame/Raidengine.js')), Sim = require(path.join(root, 'minimongame/RaidSim.js'));
const suite = createSuite('RaidSim'); const { test } = suite;
const data = () => E.parseSheets(F.legacySheets());
const base = (extra) => Object.assign({ engine: E, data: data(), squad: F.squad(3), durationSec: 1800, runs: 30 }, extra || {});

test('SIM deterministic: same inputs => identical summary', () => { assert.equal(JSON.stringify(Sim.simulate(base())), JSON.stringify(Sim.simulate(base()))); });
test('SIM different seed prefix => different sample (not a constant)', () => { const a = Sim.simulate(base({ runs: 60 })), b = Sim.simulate(base({ runs: 60, seedPrefix: 'other' })); assert.notEqual(JSON.stringify(a), JSON.stringify(b)); });
test('SIM read-only: input squad objects and data are not mutated', () => {
  const sq = F.squad(3), before = JSON.stringify(sq), d = data(), dBefore = JSON.stringify(d); Sim.simulate(base({ squad: sq, data: d })); assert.equal(JSON.stringify(sq), before); assert.equal(JSON.stringify(d), dBefore);
});
test('SIM summary fields are sane (rates in [0,1], percentiles ordered, counts)', () => {
  const s = Sim.simulate(base({ runs: 40 })); assert.equal(s.runs, 40);
  ['wipeRate', 'recallRate'].forEach((k) => assert.ok(s[k] >= 0 && s[k] <= 1)); assert.ok(s.hpLostPct.p10 <= s.hpLostPct.p50 && s.hpLostPct.p50 <= s.hpLostPct.p90); assert.ok(s.gold.p10 <= s.gold.p90); assert.ok(s.avgSurvivors >= 0 && s.avgSurvivors <= 3);
});
test('SIM wipe rate reacts to difficulty: a 1-HP squad wipes far more than a 100000-HP squad', () => {
  const weak = Sim.simulate(base({ squad: F.squad(3).map((u) => Object.assign(u, { maxHp: 5 })) })), strong = Sim.simulate(base({ squad: F.squad(3).map((u) => Object.assign(u, { maxHp: 100000 })) }));
  assert.ok(weak.wipeRate > strong.wipeRate && strong.wipeRate === 0, weak.wipeRate + ' vs ' + strong.wipeRate);
});
test('SIM summarize math: known rows give exact aggregates', () => {
  const s = Sim.summarize([{ wipe: true, recall: false, hpLostPct: 100, alive: 0, gold: 10, items: 0, fights: 2, wins: 1, skipped: 0, steps: 5 }, { wipe: false, recall: false, hpLostPct: 50, alive: 2, gold: 30, items: 2, fights: 2, wins: 2, skipped: 1, steps: 9 }], { squadSize: 3 });
  assert.equal(s.wipeRate, 0.5); assert.equal(s.fightWinRate, 0.75); assert.equal(s.gold.mean, 20); assert.equal(s.hpLostPct.mean, 75); assert.equal(s.avgSurvivors, 1); assert.equal(s.skippedCombat, 1);
});
test('GAS shell raidSimulate: runs on fake sheets, returns a summary, never touches inventory/Hub/Sheets writes', () => {
  const log = []; const ctx = vm.createContext({ console, Math, JSON, parseFloat, String, Array, Object, isFinite, Date, Logger: { log: (x) => log.push(x) }, CFG: { MAX_LEVEL: 50 },
    RaidEngine: E, raidData_: () => data(), raidCfg_: () => ({ squad: 2, hpMul: 1, atkMul: 1, defMul: 1, twoLeg: false, outboundMin: [], intervalSec: 60 }),
    minimonList_: () => [{ id: 'A', ten: 'A', he: 'Fire', he2: '', hp_base: 100, atk_base: 20, def_base: 20, satk_base: 20, sdef_base: 20, spe_base: 20, crit_base: 5, grow: 1, move1: 'M1', move2: '' }],
    moveList_: () => [{ id: 'M1' }], rpgScaled: (b, lv) => ({ hp: b.hp + 10 * lv, atk: b.atk, def: b.def, satk: b.satk, sdef: b.sdef, spe: b.spe, crit: b.crit }), num_: (v, d) => { const n = parseFloat(v); return isFinite(n) ? n : d; },
    raidSnapMoves_: () => [], raidCombatCtx_: () => null, sheet_: () => { throw new Error('inventory touched'); }, hubApply_: () => { throw new Error('hub touched'); } });
  vm.runInContext(fs.readFileSync(path.join(root, 'minimongame/RaidSim.js'), 'utf8'), ctx);
  const out = ctx.raidSimulate({ squad: [{ minimonId: 'A', level: 5 }, { minimonId: 'A', level: 9 }], durationSec: 600, runs: 5 });
  assert.equal(out.result.runs, 5); assert.equal(log.length, 1); assert.ok(out.scenario.squad[0].indexOf('Lv5') > 0);
  assert.throws(() => ctx.raidSimulate({ squad: [{ minimonId: 'NOPE', level: 1 }] }), /Không có loài/);
});
module.exports = suite.finish();
