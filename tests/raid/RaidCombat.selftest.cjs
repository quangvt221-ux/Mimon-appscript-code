'use strict';
// RAID-04 — khung RaidCombat (adapter Damage Core, tất định, HP Raid-local). KHUNG ĐANG TẮT: chưa nối vào Raid.js.
// Mọi số trong file này là dữ liệu GIẢ `TEST_*` để chạy khung; KHÔNG phải luật game, KHÔNG phải đề xuất cân bằng.
// Run: node tests/raid/RaidCombat.selftest.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createSuite, deepFreeze, assert } = require('./harness.cjs');

const root = path.resolve(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const suite = createSuite('RaidCombat');
const { test } = suite;

const core = vm.createContext({ console }); vm.runInContext(read('minimongame/DamageCore.js'), core, { filename: 'DamageCore.js' });
const RaidCombat = require(path.join(root, 'minimongame', 'RaidCombat.js'));
const deps = { processRequest: (r, d, h) => core.damageCoreProcessRequest(r, d, h || {}) };

function rngSeed(seed) { let a = 0; for (const c of String(seed)) a = (a * 31 + c.charCodeAt(0)) >>> 0; return { next() { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } }; }
const fixedRng = (v) => ({ next: () => v });
const TEST_CHART = { Fire: { Grass: 2, Water: 0.5, Ghost: 0 }, Water: { Fire: 2 }, Normal: { Ghost: 0 } };
// TEST_ policy: hooks are trivial test doubles, NOT proposed rules.
const TEST_POLICY = () => ({ stabMultiplier: 1.5, critChancePct: 0, critMultiplier: 2, varianceMin: 1, varianceMax: 1, maxRounds: 30,
  formula: { divisor: 3, levelCoefficient: 2 },
  pickMove: (u) => u.moves[0], pickTarget: (u, foes) => foes[0], order: (us) => us.slice().sort((a, b) => b.stats.spe - a.stats.spe || String(a.id).localeCompare(String(b.id))) });
const mv = (o) => Object.assign({ id: 'TEST_MV', power: 60, type: 'Normal', category: 'Physical', accuracy: 100 }, o || {});
const unit = (o) => Object.assign({ id: 'u', name: 'U', level: 10, types: ['Normal'], hp: 100, maxHp: 100, stats: { atk: 50, def: 50, satk: 50, sdef: 50, spe: 10, crit: 0 }, moves: [mv()] }, o || {});
const run = (party, foes, over) => RaidCombat.battle(Object.assign({ party, foes, chart: TEST_CHART, policy: TEST_POLICY(), rng: rngSeed('s'), deps }, over || {}));
const first = (r) => r.log.find((l) => l.moveId);

test('POLICY every numeric/hook policy field is required and named in the error (no defaults)', () => {
  ['stabMultiplier', 'critChancePct', 'critMultiplier', 'varianceMin', 'varianceMax', 'maxRounds', 'pickMove', 'pickTarget', 'order'].forEach((k) => {
    const p = TEST_POLICY(); delete p[k];
    assert.throws(() => run([unit()], [unit({ id: 'f' })], { policy: p }), new RegExp('policy\\.' + k));
  });
  const p = TEST_POLICY(); delete p.formula; assert.throws(() => run([unit()], [unit({ id: 'f' })], { policy: p }), /formula/);
});
test('INPUT missing rng / deps / empty sides are refused', () => {
  assert.throws(() => run([unit()], [unit()], { rng: null }), /rng/);
  assert.throws(() => run([unit()], [unit()], { deps: null }), /deps/);
  assert.throws(() => run([], [unit()]), /rỗng/);
});
test('DETERMINISM same seed -> identical result and log; different seed -> accuracy rolls differ', () => {
  const P = [unit({ id: 'a', moves: [mv({ accuracy: 50 })] })], F = [unit({ id: 'f', hp: 400, maxHp: 400, stats: { atk: 50, def: 50, satk: 50, sdef: 50, spe: 5, crit: 0 } })];
  const a = JSON.stringify(run(P, F, { rng: rngSeed('x') })), b = JSON.stringify(run(P, F, { rng: rngSeed('x') })), c = JSON.stringify(run(P, F, { rng: rngSeed('y') }));
  assert.equal(a, b); assert.notEqual(a, c);
});
test('PURITY input is not mutated (deep-frozen input works) and result is a new object', () => {
  const P = deepFreeze([unit({ id: 'a' })]), F = deepFreeze([unit({ id: 'f' })]);
  const r = run(P, F); assert.ok(r.log.length > 0); assert.equal(P[0].hp, 100);
});
test('PHYSICAL uses ATK vs DEF; SPECIAL uses SATK vs SDEF', () => {
  const lowDef = { atk: 50, def: 1, satk: 50, sdef: 500, spe: 10, crit: 0 };
  const phys = first(run([unit({ id: 'a', moves: [mv({ category: 'Physical' })] })], [unit({ id: 'f', stats: lowDef, hp: 9999, maxHp: 9999 })])).damage;
  const spec = first(run([unit({ id: 'a', moves: [mv({ category: 'Special' })] })], [unit({ id: 'f', stats: lowDef, hp: 9999, maxHp: 9999 })])).damage;
  assert.ok(phys > spec * 5, 'physical ' + phys + ' vs special ' + spec);
  const hi = { atk: 1, def: 50, satk: 500, sdef: 50, spe: 10, crit: 0 }, foe = { id: 'f', hp: 9999, maxHp: 9999 };
  const sp2 = first(run([unit({ id: 'a', stats: hi, moves: [mv({ category: 'Special' })] })], [unit(foe)])).damage;
  const ph2 = first(run([unit({ id: 'a', stats: hi, moves: [mv({ category: 'Physical' })] })], [unit(foe)])).damage;
  assert.ok(sp2 > ph2 * 5, 'attacker SATK must drive Special: ' + sp2 + ' vs ' + ph2);
});
test('STAB applies only when the move type is one of the attacker types', () => {
  const same = first(run([unit({ id: 'a', types: ['Fire'], moves: [mv({ type: 'Fire' })] })], [unit({ id: 'f', hp: 9999, maxHp: 9999 })]));
  const off = first(run([unit({ id: 'a', types: ['Water'], moves: [mv({ type: 'Fire' })] })], [unit({ id: 'f', hp: 9999, maxHp: 9999 })]));
  assert.equal(same.stab, 1.5); assert.equal(off.stab, 1); assert.ok(same.damage > off.damage);
});
test('TYPE single, dual and immunity: multipliers multiply; immunity = 0 damage (no minimum 1)', () => {
  assert.equal(RaidCombat.typeMult(TEST_CHART, 'Fire', ['Grass']), 2);
  assert.equal(RaidCombat.typeMult(TEST_CHART, 'Fire', ['Grass', 'Water']), 1);
  assert.equal(RaidCombat.typeMult(TEST_CHART, 'Fire', ['Grass', 'Ghost']), 0);
  assert.equal(RaidCombat.typeMult(TEST_CHART, 'Unknown', ['Grass']), 1);
  const r = run([unit({ id: 'a', moves: [mv({ type: 'Fire' })] })], [unit({ id: 'f', types: ['Ghost'] })]);
  const l = first(r); assert.equal(l.typeMult, 0); assert.equal(l.damage, 0); assert.equal(l.hpAfter, l.hpBefore);
});
test('ACCURACY roll comes first: accuracy 0 always misses (damage 0, roll logged); 100 always hits', () => {
  const miss = first(run([unit({ id: 'a', moves: [mv({ accuracy: 0 })] })], [unit({ id: 'f' })]));
  assert.equal(miss.hit, false); assert.equal(miss.damage, 0); assert.ok(typeof miss.accuracyRoll === 'number'); assert.equal(miss.critRoll, null);
  assert.equal(first(run([unit({ id: 'a' })], [unit({ id: 'f' })])).hit, true);
});
test('CRIT chance 100 always crits with the policy multiplier; 0 never', () => {
  const P = TEST_POLICY(); P.critChancePct = 100;
  const c = first(run([unit({ id: 'a' })], [unit({ id: 'f', hp: 9999, maxHp: 9999 })], { policy: P })), n = first(run([unit({ id: 'a' })], [unit({ id: 'f', hp: 9999, maxHp: 9999 })]));
  assert.equal(c.crit, true); assert.equal(n.crit, false); assert.ok(c.damage > n.damage * 1.8 && c.damage <= n.damage * 2.2, c.damage + ' vs ' + n.damage);
});
test('VARIANCE comes from policy range via the seeded RNG and is logged', () => {
  const P = TEST_POLICY(); P.varianceMin = 0.5; P.varianceMax = 1;
  const l = first(run([unit({ id: 'a' })], [unit({ id: 'f', hp: 9999, maxHp: 9999 })], { policy: P, rng: fixedRng(0.5) }));
  assert.equal(l.variance, 0.75);
});
test('INVALID Move data -> warning, no damage, no crash (no invented fallback)', () => {
  [mv({ power: NaN }), mv({ type: '' }), mv({ category: 'True' }), mv({ category: 'Weird' }), null, mv({ accuracy: 'x' })].forEach((m) => {
    const r = run([unit({ id: 'a', moves: [m], hp: 100 })], [unit({ id: 'f', moves: [], hp: 100 })], { policy: Object.assign(TEST_POLICY(), { maxRounds: 2, pickMove: (u) => u.moves[0] }) });
    const w = r.log.filter((x) => x.actor === 'a')[0]; assert.ok(w.warnings.length === 1 && w.damage === 0, JSON.stringify(w));
  });
});
test('HP Raid-local: clamp at 0, DOWN flag, win when all foes down', () => {
  const r = run([unit({ id: 'a', stats: { atk: 500, def: 50, satk: 50, sdef: 50, spe: 99, crit: 0 } })], [unit({ id: 'f', hp: 5, maxHp: 5 })]);
  assert.equal(r.outcome, 'win'); assert.equal(r.foes[0].hp, 0); assert.equal(r.foes[0].alive, false); assert.ok(r.log.some((l) => l.down));
});
test('WIPE when every party member is down; party HP never negative', () => {
  const r = run([unit({ id: 'a', hp: 3, maxHp: 100, stats: { atk: 1, def: 1, satk: 1, sdef: 1, spe: 1, crit: 0 } })], [unit({ id: 'f', stats: { atk: 900, def: 900, satk: 900, sdef: 900, spe: 99, crit: 0 }, hp: 9999, maxHp: 9999 })]);
  assert.equal(r.outcome, 'wipe'); assert.equal(r.party[0].hp, 0);
});
test('TIMEOUT when maxRounds is reached with both sides alive (consequence is an Owner decision, only reported)', () => {
  const P = TEST_POLICY(); P.maxRounds = 2;
  const r = run([unit({ id: 'a', hp: 99999, maxHp: 99999, moves: [mv({ power: 1 })] })], [unit({ id: 'f', hp: 99999, maxHp: 99999, moves: [mv({ power: 1 })] })], { policy: P });
  assert.equal(r.outcome, 'timeout'); assert.equal(r.rounds, 2);
});
test('CARRY-OVER party HP from one battle can be fed into the next (Raid-local HP)', () => {
  const P1 = TEST_POLICY(); P1.maxRounds = 1;
  const strong = { atk: 50, def: 50, satk: 50, sdef: 50, spe: 99, crit: 0 };
  const P = [unit({ id: 'a', hp: 1000, maxHp: 1000 })], F = [unit({ id: 'f', hp: 9999, maxHp: 9999, stats: strong })];
  const r1 = run(P, F, { policy: P1 }); assert.ok(r1.party[0].hp < 1000 && r1.party[0].hp > 0, 'party was not hurt (or died): ' + r1.party[0].hp);
  const next = [Object.assign({}, P[0], { hp: r1.party[0].hp })];
  const r2 = run(next, [unit({ id: 'g', hp: 9999, maxHp: 9999, stats: strong })], { policy: P1 });
  assert.ok(r2.party[0].hp < r1.party[0].hp, 'second battle did not start from the carried HP');
});
test('TURN order and targets come from policy hooks; a bad target is logged, not applied', () => {
  const P = TEST_POLICY(); P.pickTarget = () => ({ id: 'ghost', hp: 1 }); P.maxRounds = 1;
  const r = run([unit({ id: 'a' })], [unit({ id: 'f' })], { policy: P });
  assert.ok(r.log.every((l) => l.target === null && /không hợp lệ/.test(l.warnings[0])));
  assert.equal(r.party[0].hp, 100); assert.equal(r.foes[0].hp, 100);
});
test('LEVEL reference = average level of ALIVE members (raw, unrounded); null when nobody is alive', () => {
  assert.equal(RaidCombat.teamLevelReference([{ level: 10, hp: 5 }, { level: 20, hp: 5 }, { level: 90, hp: 0 }]), 15);
  assert.equal(RaidCombat.teamLevelReference([{ level: 10, hp: 0 }]), null);
});
test('SPECIES eligibility filters by type and rarity only (data supplied by caller)', () => {
  const sp = [{ id: 'A', he: 'Fire', doHiem: 'Common' }, { id: 'B', he: 'Water', he2: 'Fire', doHiem: 'Rare' }, { id: 'C', he: 'Grass', doHiem: 'Common' }, { he: 'Fire', doHiem: 'Common' }];
  assert.deepEqual(RaidCombat.eligibleSpecies(sp, { types: ['Fire'], rarities: ['Common'] }).map((s) => s.id), ['A']);
  assert.deepEqual(RaidCombat.eligibleSpecies(sp, { types: ['Fire'] }).map((s) => s.id), ['A', 'B']);
});
test('BUILD unit: resolves moves by id and reports missing catalog entries as warnings (no invention)', () => {
  const r = RaidCombat.buildUnit({ id: 'i1', name: 'N', level: 5, species: { he: 'Fire', he2: '' }, hp: 10, maxHp: 10, stats: {}, moveIds: ['M1', 'MISSING'], moveById: { M1: mv({ id: 'M1' }) } });
  assert.equal(r.unit.moves.length, 1); assert.deepEqual(r.unit.types, ['Fire']); assert.equal(r.warnings.length, 1);
});
test('DORMANT module is not called by Raid.js / Raidengine.js / route.ts (activation must be a deliberate, Owner-approved change)', () => {
  ['minimongame/Raid.js', 'minimongame/Raidengine.js', 'vercel-app/src/app/api/call/route.ts'].forEach((f) => assert.equal(/RaidCombat/.test(read(f)), false, f));
});
test('PURE source: no Math.random, no sheet/Spreadsheet/Utilities access, no globals written', () => {
  const src = read('minimongame/RaidCombat.js').replace(/\/\*[\s\S]*?\*\//g, '');
  ['Math.random', 'SpreadsheetApp', 'getRange', 'Utilities.', 'CacheService', 'LockService', 'PropertiesService'].forEach((k) => assert.equal(src.includes(k), false, k));
});
test('DAMAGE CORE is untouched by RAID-04 (adapter only)', () => {
  const cp = require('node:child_process');
  const d = cp.execFileSync('git', ['diff', 'origin/main', '--', 'minimongame/DamageCore.js', 'minimongame/js_damagecore.html'], { cwd: root, encoding: 'utf8' });
  assert.equal(d, '');
});
module.exports = suite.finish();
