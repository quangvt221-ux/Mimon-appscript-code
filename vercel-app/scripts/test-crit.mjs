import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');

function loadEngineContext() {
  const ctx = {
    Math,
    Number,
    String,
    Array,
    Object,
    Boolean,
    JSON,
    console,
    rpgGrowCfg_: () => ({ hp: 0, off: 0, spe: 0 }),
  };
  vm.createContext(ctx);
  for (const f of ['Rpgengine.js', 'Tsengine.js', 'Tdenegine.js']) {
    const code = readFileSync(resolve(root, 'minimongame', f), 'utf8');
    vm.runInContext(code, ctx, { filename: f });
  }
  return ctx;
}

const ctx = loadEngineContext();

function test(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

function makeUnit(overrides = {}) {
  return {
    uid: overrides.uid || 'u1',
    sid: overrides.sid || 'M1',
    ten: overrides.ten || 'Mon',
    lv: overrides.lv || 10,
    type: overrides.type || 'Fire',
    type2: overrides.type2 || '',
    hp: overrides.hp ?? 100,
    maxhp: overrides.maxhp ?? 100,
    atk: overrides.atk ?? 50,
    def: overrides.def ?? 50,
    satk: overrides.satk ?? 50,
    sdef: overrides.sdef ?? 50,
    spe: overrides.spe ?? 50,
    crit: overrides.crit ?? 5,
    boss: !!overrides.boss,
    stg: {
      atk: { n: 0, p: 0, t: 0 },
      def: { n: 0, p: 0, t: 0 },
      satk: { n: 0, p: 0, t: 0 },
      sdef: { n: 0, p: 0, t: 0 },
      spe: { n: 0, p: 0, t: 0 },
      acc: { n: 0, p: 0, t: 0 },
      eva: { n: 0, p: 0, t: 0 },
      crit: { n: overrides.critStage ?? 0, p: 0, t: 0 },
    },
    s: {},
    ab: overrides.ab || null,
    hd: overrides.hd || null,
    mods: [],
    moves: overrides.moves || [],
    mv: overrides.moves || [],
  };
}

// 1. Base Crit = 5%
test('Base Crit = 5%', () => {
  assert.equal(ctx.rpgCritRate(0, 0), 5);
  assert.equal(ctx.rpgCritPct(makeUnit({ critStage: 0 }), 0), 5);
});

// 2. Crit Stage from -6 to +6
test('Crit Stage -6 to +6', () => {
  assert.equal(ctx.rpgCritRate(-6, 0), 0); // 5 - 60 = -55 -> clamped to 0
  assert.equal(ctx.rpgCritRate(-1, 0), 0); // 5 - 10 = -5 -> clamped to 0
  assert.equal(ctx.rpgCritRate(0, 0), 5);
  assert.equal(ctx.rpgCritRate(1, 0), 15);
  assert.equal(ctx.rpgCritRate(6, 0), 65);
  assert.equal(ctx.rpgCritRate(10, 0), 65); // stage clamped to +6
  assert.equal(ctx.rpgCritRate(-10, 20), 0); // stage clamped to -6 -> 5 - 60 + 20 = -35 -> 0
});

// 3. MoveCrit adds percentage points
test('MoveCrit adds percentage points', () => {
  assert.equal(ctx.rpgCritRate(0, 25), 30);
  assert.equal(ctx.rpgCritRate(-1, 20), 15); // 5 - 10 + 20 = 15
  assert.equal(ctx.rpgCritRate(2, -10), 15); // 5 + 20 - 10 = 15
});

// 4. Independent multipliers (IV, Item, Other; Ability = 1.0)
test('Independent multipliers', () => {
  const rate = ctx.rpgCritRate(1, 5, { ivMul: 1.2, itemMul: 1.5, otherMul: 0.8 });
  // (5 + 10 + 5) * 1.2 * 1.0 * 1.5 * 0.8 = 20 * 1.44 = 28.8
  assert.ok(Math.abs(rate - 28.8) < 1e-9);
});

// 5. Clamp 0-100%
test('Clamp 0-100%', () => {
  assert.equal(ctx.rpgCritRate(-6, -50), 0);
  assert.equal(ctx.rpgCritRate(6, 50), 100); // 5 + 60 + 50 = 115 -> 100
});

// 6. Base Crit Damage +50%
test('Base Crit Damage +50%', () => {
  assert.equal(ctx.rpgCritDmgMult(), 1.5);
});

// 7. Crit Block reduces Crit bonus only, does not cancel Crit
test('Crit Block reduces Crit bonus without cancelling Crit', () => {
  assert.ok(Math.abs(ctx.rpgCritDmgMult({ critBlock: 0.2 }) - 1.3) < 1e-9);
  assert.ok(Math.abs(ctx.rpgCritDmgMult({ critBlock: 0.5 }) - 1.0) < 1e-9);
});

// 8. Fixed Damage cannot Crit
test('Fixed Damage does not Crit', () => {
  const D = { chart: {}, cfg: { stab: 20 }, moves: { FIXM: { id: 'FIXM', ten: 'Fix', he: 'Normal', category: 'Physical', power: 0, accuracy: 100, effect: 'fix:40' } } };
  const st = { seed: 1, dm: 1 };
  const a = makeUnit({ critStage: 6, moves: [{ id: 'TACKLE', slot: -1 }, { id: 'FIXM', slot: 0, pp: 10, max: 10 }] });
  const d = makeUnit({ uid: 'u2' });
  const fc = ctx.tsForecast(st, D, a, d, 1);
  assert.equal(fc.crit, 0);
});

// 9. Multi-hit rolls Crit independently per hit
test('Multi-hit rolls Crit independently per hit', () => {
  const D = { chart: {}, cfg: { stab: 20 } };
  const a = makeUnit({ critStage: 2 }); // 25% crit
  const d = makeUnit({ uid: 'u2' });
  let crits = 0;
  const st = { seed: 12345, dm: 1 };
  for (let i = 0; i < 200; i++) {
    const r = ctx.rpgCalc(st, D, a, d, 40, 'Water', false, 0, 'Physical', [], []);
    if (r.crit) crits++;
  }
  assert.ok(crits > 0 && crits < 200, `Expected some crits and some non-crits, got ${crits}`);
});

// 10. AoE rolls Crit independently per target
test('AoE rolls Crit independently per target', () => {
  const D = { chart: {}, cfg: { stab: 20 } };
  const a = makeUnit({ critStage: 2 }); // 25% crit
  const targets = [makeUnit({ uid: 't1' }), makeUnit({ uid: 't2' }), makeUnit({ uid: 't3' }), makeUnit({ uid: 't4' })];
  const st = { seed: 999, dm: 1 };
  let crits = 0;
  for (let round = 0; round < 50; round++) {
    for (const t of targets) {
      const r = ctx.rpgCalc(st, D, a, t, 40, 'Water', false, 0, 'Physical', [], []);
      if (r.crit) crits++;
    }
  }
  assert.ok(crits > 0 && crits < 200);
});

// 11. Boss uses unified formula
test('Boss uses unified formula', () => {
  const boss = makeUnit({ boss: true, critStage: 1 });
  assert.equal(ctx.rpgCritPct(boss, 10), 25); // 5 + 10 + 10
});

// 12. Dungeon matches unified formula
test('Dungeon uses unified Crit formula', () => {
  const dungeonHtml = readFileSync(resolve(root, 'minimongame/js_dungeon.html'), 'utf8');
  assert.ok(dungeonHtml.includes('rpgCritRate(P.stg.crit,0)'), 'Dungeon should call rpgCritRate');
  assert.ok(dungeonHtml.includes('rpgCritDmgMult()'), 'Dungeon should call rpgCritDmgMult');
});

// 13. Static prediction matches runtime
test('Static prediction (tsForecast) matches runtime crit', () => {
  const D = { chart: {}, cfg: { stab: 20 }, moves: { M1: { id: 'M1', ten: 'Slash', he: 'Normal', category: 'Physical', power: 50, accuracy: 100, effect: 'movecrit:20' } } };
  const st = { seed: 1, dm: 1 };
  const a = makeUnit({ critStage: 1, moves: [{ id: 'TACKLE', slot: -1 }, { id: 'M1', slot: 0, pp: 10, max: 10 }] });
  const d = makeUnit({ uid: 'u2' });
  const fc = ctx.tsForecast(st, D, a, d, 1);
  assert.equal(fc.crit, ctx.rpgCritPct(a, 0));
  assert.equal(ctx.cbAll_([{ k: 'movecrit', n: 20 }]), 20);
});

// 14. Accuracy - Evasion unaffected
test('Accuracy - Evasion unaffected', () => {
  const a = makeUnit();
  const d = makeUnit({ uid: 'u2' });
  assert.equal(ctx.rpgHitPct(a, d, 100), 100);
  assert.equal(ctx.rpgHitPct(a, d, 80), 80);
});

console.log('ALL 14 CRIT TESTS PASSED!');
