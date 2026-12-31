/* MOVEEFFECT-01: cân bằng Bỏng. Thời gian thực: trả sát thương mỗi giây, 4 giây = 12%. */
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'minimongame', f), 'utf8');
const src = read('js_status.html');
const fn = src.slice(src.indexOf('function statusTick('), src.indexOf('/* Giáp armor', src.indexOf('function statusTick(')));
const hits = [];
const ctx = { ST_KEYS: ['burn'], STG_KEYS: [], FX_CFG: { burnDot: 0.03, poisonDot: 0.03 }, wxUnitTick() {}, wxPreventsThaw: () => false, szClear() {}, floater() {},
  arenaApplyFixedDamage: (o, u, n) => { hits.push(n); u.hp -= n; } };
vm.createContext(ctx); vm.runInContext(fn, ctx);
function run(time, stk) {
  hits.length = 0; const u = { hp: 1000, maxhp: 1000, burnT: time, burnStk: stk || 1 };
  for (let i = 0; i < 60 * (time + 2); i++) ctx.statusTick(u, 1 / 60);
  return hits.slice();
}
assert.deepStrictEqual(run(4), [30, 30, 30, 30]);
assert.deepStrictEqual(run(4, 2), [60, 60, 60, 60]);
assert.deepStrictEqual(run(2.5), [30, 30, 15]);
assert.ok(/burn:\{t:4,/.test(src));
assert.ok(/turns: \{ burn: 4,/.test(read('Rpgengine.js')));
/* Độc (thời gian thực): một lần mỗi giây, 5 giây x 3,5%. */
ctx.ST_KEYS.push('poison');
hits.length = 0;
const pu = { hp: 1000, maxhp: 1000, poisonT: 5 };
for (let i = 0; i < 60 * 7; i++) ctx.statusTick(pu, 1 / 60);
assert.deepStrictEqual(hits, [30, 30, 30, 30, 30]);
console.log('BurnBalance OK');

/* Theo lượt: Chiến thuật 3%/lượt, mặc định 4 lượt, &N = N lượt; khiên chặn nhịp, giáp hấp thụ. */
const eng = { console }; vm.createContext(eng);
vm.runInContext(['Rpgengine.js', 'Tsengine.js', 'Tdenegine.js'].map(read).join('\n'), eng);
const unit = (uid, side, s) => ({ uid, side, hp: 1000, maxhp: 1000, type: 'Normal', type2: '', s: s || {}, stg: {}, mods: [], mv: [], pos: 0, lv: 1 });
function grid(extra, time, armorHp) {
  const u = unit('a', 'p', Object.assign({}, extra));
  if (armorHp) u.armorHp = armorHp;
  vm.runInContext('RPG_STG', eng).forEach((k) => { u.stg[k] = { n: 0, p: 0, t: 0 }; });
  const st = { units: [u], terrain: '.', wx: null, kills: [], rng: 1, n: 0, phase: 'p', turn: 1 }, ev = [];
  eng.rpgApplyOne(st, u, 'a', u, 'a', { k: 'status', code: 'burn', rate: 100, time: time === undefined ? null : time, scopes: ['self'], scope: 'self' }, 0, ev);
  const turns = u.s.burn, hp = [];
  for (let i = 0; i < 6; i++) { eng.tsEndPhase_(st, { mons: {}, moves: {} }, 'p', ev); hp.push(u.hp); }
  return { turns, hp };
}
assert.strictEqual(grid().turns, 4);
assert.deepStrictEqual(grid().hp, [970, 940, 910, 880, 880, 880]);
assert.strictEqual(grid({}, 10).turns, 10);
assert.strictEqual(grid({ shield: 1 }).hp[0], 1000);
assert.strictEqual(grid({ armor: 9 }, undefined, 45).hp[1], 985);
console.log('BurnBalance turn-based OK');

/* POISON theo lượt: Chiến thuật 5 lượt x 3%, khiên/giáp; Dungeon tương tự, hệ Độc miễn, không chồng với bỏng. */
function pgrid(extra) {
  const u = unit('a', 'p', Object.assign({}, extra));
  vm.runInContext('RPG_STG', eng).forEach((k) => { u.stg[k] = { n: 0, p: 0, t: 0 }; });
  const st = { units: [u], terrain: '.', wx: null, kills: [], rng: 1, n: 0, phase: 'p', turn: 1 }, ev = [];
  eng.rpgApplyOne(st, u, 'a', u, 'a', { k: 'status', code: 'poison', rate: 100, time: null, scopes: ['self'], scope: 'self' }, 0, ev);
  const turns = u.s.poison;
  for (let i = 0; i < 7; i++) eng.tsEndPhase_(st, { mons: {}, moves: {} }, 'p', ev);
  return { turns, hp: u.hp };
}
assert.deepStrictEqual(pgrid(), { turns: 5, hp: 850 });
assert.strictEqual(pgrid({ shield: 1 }).hp, 1000);
/* PARA / SLOW: 4 lượt ở chế độ theo lượt, &N = N lượt; thời gian thực 4 giây, slow x0,5; Dungeon đếm lượt, Boss giảm nửa. */
for (const code of ['para', 'slow']) {
  assert.strictEqual(eng.rpgTurns({ k: 'status', code, time: null }), 4);
  assert.strictEqual(eng.rpgTurns({ k: 'status', code, time: 7 }), 7);
  assert.ok(new RegExp(code + ':\\{t:4,').test(src));
}
assert.ok(/slowMul:\.5,/.test(src));
console.log('ControlBalance OK');

/* Dungeon (dùng engine theo lượt): DoT 3%/lượt, không nhân secPerTurn; &N = N lượt qua cờ turnDot. */
const dg = read('js_dungeon.html');
assert.ok(!/F\.poisonDot\)\*F\.secPerTurn/.test(dg));
assert.strictEqual((() => { const u = unit('e', 'e'); eng.rpgApplyOne({ turnDot: 1, rng: 1, n: 0, wx: null }, u, 'e', u, 'e', { k: 'status', code: 'burn', rate: 100, time: 7, scopes: ['self'], scope: 'self' }, 0, []); return u.s.burn; })(), 7);
console.log('DungeonBalance OK');

/* Mất lượt: freeze tối đa 3, sleep 4, flinch 1 (&N tối đa 2); Boss còn một nửa. */
const T = (code, time) => eng.rpgTurns({ k: 'status', code, time });
assert.deepStrictEqual([T('freeze', null), T('sleep', null), T('flinch', null), T('flinch', 5), T('sleep', 6)], [3, 4, 1, 2, 6]);
const bu = Object.assign(unit('b', 'e'), { boss: 1 });
eng.rpgApplyOne({ turnDot: 1, rng: 1, n: 0, wx: null }, bu, 'e', bu, 'e', { k: 'status', code: 'sleep', rate: 100, time: null, scopes: ['self'], scope: 'self' }, 0, []);
assert.strictEqual(bu.s.sleep, 2);
assert.ok(/sleep:\{t:4,/.test(src));
console.log('LockBalance OK');

/* confuse/silent/taunt/fear/blind: số lượt mặc định, trần &N, Boss giảm nửa, blind 3%. */
assert.deepStrictEqual(['confuse','silent','taunt','fear','blind'].map((c) => T(c, null)), [4, 4, 4, 1, 2]);
assert.deepStrictEqual([T('confuse', 9), T('silent', 9), T('taunt', 15), T('fear', 9), T('blind', 5)], [4, 4, 5, 2, 4]);
assert.strictEqual((() => { const u = unit('a', 'p', { blind: 2 }); vm.runInContext('RPG_STG', eng).forEach((k) => { u.stg[k] = { n: 0, p: 0, t: 0 }; });
  eng.tsEndPhase_({ units: [u], terrain: '.', wx: null, kills: [], rng: 1, n: 0, phase: 'p', turn: 1 }, { mons: {}, moves: {} }, 'p', []); return u.hp; })(), 970);
hits.length = 0; ctx.ST_KEYS.push('blind'); ctx.FX_CFG.blindDot = 0.03;
const ru = { hp: 1000, maxhp: 1000, blindT: 2 };
for (let i = 0; i < 60 * 4; i++) ctx.statusTick(ru, 1 / 60);
assert.deepStrictEqual(hits, [30, 30]);
console.log('MindBalance OK');

/* Miễn nhiễm theo hệ: cả theo lượt và thời gian thực. Taunt: Dark không bị ép, vẫn tự khiêu khích được. */
const rows = [['blind','Flying'],['fear','Ghost'],['confuse','Psychic'],['freeze','Ice'],['poison','Poison'],['poison','Steel'],['burn','Fire'],['para','Electric'],['slow','Water']];
const rt = { abImm: () => false };
vm.createContext(rt);
vm.runInContext(src.slice(src.indexOf('var STATUS_IMMUNE='), src.indexOf('\n', src.indexOf('function statusImmune('))), rt);
for (const [code, type] of rows) {
  for (const u of [{ type }, { type: 'Normal', type2: type }]) { assert.ok(eng.rpgImmune(code, u), code + type); assert.ok(rt.statusImmune(code, u), 'rt ' + code + type); }
  assert.ok(!eng.rpgImmune(code, { type: 'Normal' }) && !rt.statusImmune(code, { type: 'Normal' }));
}
assert.ok(!eng.rpgImmune('taunt', { type: 'Dark' }) && !rt.statusImmune('taunt', { type: 'Dark' }));
assert.ok(eng.rpgTauntImmune({ type: 'Dark' }) && rt.tauntImmune({ type: 'Dark' }) && !eng.rpgTauntImmune({ type: 'Normal' }));
assert.strictEqual(eng.tsTaunters({ units: [] }, {}, { side: 'p', type: 'Dark' }, {}).length, 0);
console.log('ImmuneBalance OK');
