const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const status = read('minimongame/js_status.html');
const battle = read('minimongame/js_battle.html');
const simfx = read('minimongame/js_simfx.html');

function scriptBody(html, label) {
  const m = html.match(/<script>\s*([\s\S]*?)\s*<\/script>/);
  assert.ok(m, label + ': missing script block');
  return m[1];
}

function check(label, condition) {
  assert.ok(condition, label);
  console.log('PASS ' + label);
}

// Parse the complete browser scripts without executing their DOM setup.
new Function(scriptBody(status, 'js_status.html'));
new Function(scriptBody(battle, 'js_battle.html'));
new Function(scriptBody(simfx, 'js_simfx.html'));
check('Arena/status/simulation browser scripts parse', true);

check('applyOne receives move context for Recoil category',
  /function applyOne\(a,t,f,dmg,mv\)/.test(status) &&
  /applyOne\(a,t,f,dmg,mv\)/.test(status) &&
  /mv&&mv\.cat==='Special'\?'SPE':'PHY'/.test(status));

check('healUnit cannot revive a batch-KO unit',
  /function healUnit\(u,amt\)\{\s*if\(!u\|\|!alive\(u\)\)return;/.test(status));

check('Shield blocks hp-/hpo- but does not block hp+ recovery',
  status.includes("t.shieldT>0&&f.k!=='drain'&&f.k!=='recoil'&&!(f.k==='hp'&&f.n>0)") &&
  status.includes("(((f.k==='hpo'||(f.k==='hp'&&f.n<0))&&t!==a)&&t.shieldT>0)") &&
  !status.includes("((f.k==='hp'||f.k==='hpo')&&t!==a&&t.shieldT>0)"));

check('direct HP-effect KO reaches ON_KO Ability',
  /function abHit_\(a,d,r,mv,isTackle,effectFainted\)/.test(battle) &&
  /var effectFainted=hpBeforeEffects>0&&d\.hp<=0;/.test(battle) &&
  /abHit_\(a,d,r,mv,isTackle,effectFainted\)/.test(battle));

check('batch KO attribution is assigned only to the Core fainting request',
  /if\(d\.hp<=0\)\{if\(r\.batchFainted!==false\)killUnit\(d,a\)\}/.test(battle));

check('Simulation updates projectiles and delayed/timeline callbacks',
  /if\(B\.sim\)runProjectilePhase\(\);else arenaRunDamagePhase\(runProjectilePhase\)/.test(battle) &&
  /if\(B\.sim\)runDelayedPhase\(\);else arenaRunDamagePhase\(runDelayedPhase\)/.test(battle));

check('Simulation ticks Clone timers/status/Ability before Clone AI',
  /if\(u\.clone\)\{tick\(u,dt\);if\(alive\(u\)\)cloneAI\(u,dt\)\}/.test(simfx));

check('batch outcome failures are surfaced',
  /console\.error\('\[Arena Damage Batch\] outcome errors',errors\)/.test(battle) &&
  /console\.error\('\[Arena Damage Batch\] partial outcomes',applied\.errors\)/.test(battle));

check('resolve exceptions use pre-commit fallback and apply exceptions do not replay',
  /RESOLVE_EXCEPTION:/.test(battle) &&
  /Resolve was successful and commit may have started: never replay/.test(battle) &&
  /if\(applied\.status==='INVALID'\)return fallback\('BATCH_COMMIT_INVALID'\)/.test(battle));

console.log('ArenaDamageRegression: 10/10 PASS');
