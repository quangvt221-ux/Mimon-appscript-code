const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const e=read('minimongame/Rpgengine.js'),b=read('minimongame/js_rpgengine.html').replace(/^<script>\s*/,'').replace(/\s*<\/script>\s*$/,'');
const r=read('minimongame/Rpg.js'),t=read('minimongame/Tsstatic.js'),d=read('minimongame/Tdstatic.js'),i=read('minimongame/Index.html');
function c(s,v){assert.ok(v,s);console.log('PASS '+s)}
new Function(e);new Function(b);
c('RPG engine parses',true);c('browser/server engine sync',e.trim()===b.trim());
c('RPG uses DamageCore Base Damage',/rpgBaseDamage_[\s\S]*?damageCoreCalculateBaseDamage\(/.test(e));
c('RPG keeps existing modifiers',/base \* mult \* \(crit \? rpgCritDmgMult\(\) : 1\) \* rpgRange\(st, 0\.85, 1\) \* \(st\.dm \|\| 1\) \* mm \* hd \* stab \* \(1 \+ dby \/ 100\) \* ab\.mul/.test(e));
c('Summon uses shared Base Damage',/rpgBaseDamage_\(sm\.lv/.test(e));
c('RPG reads formula keys',/DamageFormulaDivisor/.test(r)&&/DamageLevelCoefficient/.test(r));
c('RPG cache bumped',/rpg_dc_v2/.test(r)&&!/got\.rpg_dc\b/.test(r));
c('TS forwards formula keys',/damageFormulaDivisor:\s*r\.damageFormulaDivisor/.test(t)&&/damageLevelCoefficient:\s*r\.damageLevelCoefficient/.test(t));
c('TD inherits TS config and keeps TD multiplier',/tsData_\(/.test(d)&&/cfg\.dmgMul\s*=\s*tc\.dmgMul/.test(d));
c('Index includes RPG TS TD and DamageCore',/include\('js_rpgengine'\)/.test(i)&&/include\('js_tsengine'\)/.test(i)&&/include\('js_tdengine'\)/.test(i)&&/include\('js_damagecore'\)/.test(i));
console.log('OtherModesDamageRegression: 10/10 PASS');
