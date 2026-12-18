const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const script = (p) => {
  const html = read(p);
  const m = html.match(/<script>\s*([\s\S]*?)\s*<\/script>/);
  assert.ok(m, p + ': missing script block');
  return m[1].trim();
};
const rpg = read('minimongame/Rpgengine.js');
const rpgClient = script('minimongame/js_rpgengine.html');
const ts = read('minimongame/Tsengine.js');
const tsClient = script('minimongame/js_tsengine.html');
const td = read('minimongame/Tdenegine.js');
const tdClient = script('minimongame/js_tdengine.html');
const arenaStatus = script('minimongame/js_status.html');
const arenaBattle = script('minimongame/js_battle.html');
const core = script('minimongame/js_core.html');

function check(label, condition) {
  assert.ok(condition, label);
  console.log('PASS ' + label);
}
function block(source, name) {
  const lines = source.split('\n');
  const start = lines.findIndex((line) => line.startsWith('function ' + name + '('));
  if (start < 0) return '';
  let end = start + 1;
  while (end < lines.length && !/^function\s/.test(lines[end])) end++;
  return lines.slice(start, end).join('\n').trim();
}

// Parse all modified engine and battle scripts without running browser/GAS setup.
new Function(rpg);
new Function(rpgClient);
new Function(ts);
new Function(tsClient);
new Function(td);
new Function(tdClient);
new Function(arenaStatus);
new Function(arenaBattle);
new Function(core);
check('GAS and browser weather/battle scripts parse', true);

// Keep the shared RPG weather mechanics aligned without requiring server-only helpers to match.
for (const name of ['rpgWxHasType_', 'rpgWxStatusBlocked_', 'rpgWxSnow_', 'rpgWxStep',
  'rpgWxStart_', 'rpgWxTurnEnd_', 'rpgHitPct', 'rpgApplyOne', 'rpgClearFx_', 'rpgAct_', 'rpgEndRound_']) {
  check('RPG server/client parity: ' + name, block(rpg, name) === block(rpgClient, name) && !!block(rpg, name));
}
check('Static server/client engine parity', ts.trim() === tsClient);
check('TD server/client engine parity', td.trim() === tdClient);

// Mode-specific environmental damage rates and immunities.
check('Arena environmental damage is 2% max HP per second',
  /u\.maxhp\*\.02/.test(arenaStatus));
check('RPG environmental damage is 8% max HP per turn',
  /u\.maxhp \* \.08/.test(rpg));
check('Static environmental damage is 4% max HP per turn',
  /u\.maxhp \* \.04/.test(ts));
check('TD environmental damage is 2% max HP per second',
  /u\.maxhp \* \.02/.test(td));
check('Untyped units skip environmental damage in all engines',
  /\(u\.type\|\|u\.type2\).*sand/.test(arenaStatus) &&
  /\(u\.type \|\| u\.type2\).*sand/.test(rpg) &&
  /\(u\.type \|\| u\.type2\).*sand/.test(ts) &&
  /\(u\.type \|\| u\.type2\).*sand/.test(td));

// Weather move and status rules.
check('Rain/Storm Electric moves bypass accuracy in Arena',
  /wxCur\(\)==='rain'\|\|wxCur\(\)==='storm'[\s\S]{0,160}electric/.test(arenaBattle));
check('Rain/Storm Electric moves bypass accuracy in RPG/Static/TD',
  /w\.code === 'rain' \|\| w\.code === 'storm'[\s\S]{0,160}electric/.test(block(rpg, 'rpgHitPct')));
check('Arena blocks prohibited weather statuses',
  /if\(f\.k==='status'\)\{if\(wxStatusBlocked\(t,f\.code\)\)/.test(arenaStatus));
check('RPG/Static/TD blocks prohibited weather statuses',
  /rpgWxStatusBlocked_\(st, t, f\.code\)/.test(block(rpg, 'rpgApplyOne')));
check('Snow preserves Freeze through cleanse and duration ticks',
  /c==='freeze'&&wxPreventsThaw\(\)/.test(arenaStatus) &&
  /rpgWxSnow_/.test(block(rpg, 'rpgClearFx_')) &&
  /rpgWxSnow_/.test(block(rpg, 'rpgEndRound_')));
check('Storm speed penalty excludes Water type',
  /storm.*spe.*Water/.test(block(rpg, 'rpgWxStep')) &&
  /storm.*spe.*Water/.test(arenaStatus));
check('Fog uses 20% Psychic/Fairy/Ghost damage modifier',
  /dame20~Psychic~Fairy~Ghost/.test(rpg) &&
  /dame20~Psychic~Fairy~Ghost/.test(arenaStatus));

// Stage weather, seeded selection, sheet data, and KO paths.
check('Arena stage weather fields map from Stage sheet',
  /wx:st\.weather\|\|''/.test(core) && /wxOn:st\.weatherOn/.test(core));
check('Static and TD stage choices use seeded RNG',
  /function tsWxPick_/.test(ts) && /rpgRand\(st\)/.test(block(ts, 'tsWxPick_')) &&
  /tsWxPick_\(S\.weather, st\)/.test(td));
check('Weather sheet is loaded by Static and TD',
  /weatherList_\(\)/.test(read('minimongame/Tsstatic.js')) &&
  /weather: d\.weather \|\| \[\]/.test(read('minimongame/Tdstatic.js')));
check('Weather sheet setup seeds only an empty sheet',
  /seedRows_\(ensureSheet_\(ss, 'Weather', HEADERS\.Weather, log\), SEED_WEATHER,[\s\S]{0,100}true\)/.test(read('minimongame/SetupSheet.js')));
check('Static weather KO enters standard kill/reward pipeline',
  /if \(u\.hp <= 0\) tsKill_\(st, u, ev\)/.test(block(ts, 'tsWxTurnEnd_')));
check('TD weather KO is swept through standard kill/reward pipeline',
  /tdSweep_\(sim, ev\)/.test(td) && /u\.hp > 0 \|\| u\.tdDone/.test(block(td, 'tdSweep_')));
check('TD Storm paralysis remains five real seconds',
  /stormParaTime = Math\.max\(1, Math\.ceil\(5 \/ Math\.max\(TD_DT, sim\.statSteps \* TD_DT\)\)\)/.test(block(td, 'tdWxTick_')));
check('GAS smoke test reports Weather sheet row count',
  /weather: weatherList_\(\)\.length/.test(read('minimongame/Selftest.js')));


const vm = require('node:vm');
const hasType = (u, types) => types.indexOf(u.type) >= 0 || types.indexOf(u.type2) >= 0;
function runFunction(source, name, globals) {
  const sandbox = Object.assign({}, globals);
  vm.createContext(sandbox);
  vm.runInContext(block(source, name), sandbox, { filename: name });
  return sandbox;
}

// Execute the real extracted tick functions with narrow engine stubs to verify damage arithmetic.
{
  const arena = runFunction(arenaStatus, 'wxUnitTick', {
    B: { weather: { code: 'sand' } }, wxHasType: hasType,
    floater: () => {}, killUnit: () => {}, healUnit: () => {}, arenaApplyFixedDamage: () => {}
  });
  const unit = { hp: 100, maxhp: 100, type: 'Normal', type2: '', x: 0, y: 0, r: 10 };
  arena.wxUnitTick(unit, 1);
  check('Arena tick applies exactly 2% environmental damage', unit.hp === 98);
  const untyped = { hp: 100, maxhp: 100, type: '', type2: '', x: 0, y: 0, r: 10 };
  arena.wxUnitTick(untyped, 1);
  check('Arena tick leaves untyped unit immune', untyped.hp === 100);
}
{
  const rpgEnv = runFunction(rpg, 'rpgWxTurnEnd_', {
    RPG_FX: { PERM: 1e8, secPerTurn: 2.5 },
    rpgWxNullHolder_: () => null, rpgWxEnd_: () => {},
    rpgWxHasType_: hasType, rpgRand: () => 0.99, rpgApplyOne: () => {}, rpgHeal: () => {}
  });
  const st = { wx: { code: 'sand', left: 99 }, me: { hp: 100, maxhp: 100, type: 'Normal', type2: '', ab: null },
    foe: { hp: 100, maxhp: 100, type: 'Rock', type2: '', ab: null } };
  rpgEnv.rpgWxTurnEnd_(st, []);
  check('RPG tick applies 8% and respects Ground/Rock immunity', st.me.hp === 92 && st.foe.hp === 100);
  const snow = runFunction(rpg, 'rpgClearFx_', {
    RPG_CURST: { wx: { code: 'snow' } }, rpgWxSnow_: (ctx) => !!(ctx && ctx.wx && ctx.wx.code === 'snow'),
    RPG_STG: []
  });
  const frozen = { s: { freeze: 3, burn: 2 }, szS: 1, armorHp: 0, sleepRolls: 0, rolls: {}, charge: null, late: {}, mods: [], protN: 0 };
  snow.rpgClearFx_(frozen, 'me', true, []);
  check('RPG clear preserves Freeze during Snow', frozen.s.freeze === 3 && frozen.s.burn === undefined);
}
{
  const staticEnv = runFunction(ts, 'tsWxTurnEnd_', {
    RPG_FX: { PERM: 1e8, secPerTurn: 2.5 }, rpgWxAct_: (st) => st.wx,
    rpgWxHasType_: hasType, rpgRand: () => 0.99, rpgApplyOne: () => {},
    rpgWxEnd_: () => {}, tsKill_: (st, u) => { u.killed = true; }
  });
  const normal = { hp: 100, maxhp: 100, type: 'Normal', type2: '', uid: 'n1' };
  const rock = { hp: 100, maxhp: 100, type: 'Rock', type2: '', uid: 'r1' };
  const st = { wx: { code: 'sand', left: 99 }, wxCycle: null, units: [normal, rock], over: false };
  staticEnv.tsWxTurnEnd_(st, { stage: { weather: '' } }, []);
  check('Static tick applies 4% and respects Rock immunity', normal.hp === 96 && rock.hp === 100);
}
{
  const tdEnv = runFunction(td, 'tdWxTick_', {
    TD_DT: 0.25, RPG_FX: { PERM: 1e8, secPerTurn: 2.5 },
    rpgWxAct_: (st) => st.wx, rpgWxEnd_: () => {}, tsWxPick_: () => '',
    rpgWxRules_: () => ({}), tdWxCleanseUnit_: () => {}, rpgWxHasType_: hasType,
    rpgRand: () => 0.99, rpgApplyOne: () => {}
  });
  const creep = { hp: 100, maxhp: 100, type: 'Normal', type2: '', uid: 'c1', side: 'e' };
  const sim = { st: { wx: { code: 'sand', left: 1e8, stage: false }, wxCycle: { phase: 'off', left: 100 },
      wxEnvT: 0, units: [creep], over: false },
    S: { weather: '', weatherOn: 10, weatherOff: 10 }, D: {}, statSteps: 4, pm: {} };
  for (let i = 0; i < 4; i++) tdEnv.tdWxTick_(sim, []);
  check('TD four 0.25s steps apply exactly 2% environmental damage', creep.hp === 98);
}

console.log('WeatherRegression: all static and isolated tick checks passed.');
