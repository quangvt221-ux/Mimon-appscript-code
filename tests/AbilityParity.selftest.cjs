// GAS và Vercel phải đọc cùng dòng sheet ra cùng kết quả (cần: npm ci trong vercel-app).
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
let ts;
try{ts=require(path.resolve(__dirname,'../vercel-app/node_modules/typescript'));}catch(e){console.log('SKIP (chưa cài vercel-app/node_modules)');process.exit(0);}
const src=fs.readFileSync(path.resolve(__dirname,'../vercel-app/src/lib/google-sheets.ts'),'utf8').replace(/\r/g,'');
const grab=n=>{const m=src.match(new RegExp('^function '+n+'\\([\\s\\S]*?\\n}\\n','m'));assert(m,'thiếu hàm '+n);return m[0];};
const web={};vm.createContext(web);
vm.runInContext(ts.transpileModule(['text','number','key','field','resolveAbilityCode','abilityEffect','abilityModeEffects','abilityGoldCap'].map(grab).join('\n'),{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText,web);
let rows,cap='';
const gas={console,memo_:(k,t,f)=>f(),CACHE_TTL:1,configGet_:()=>cap,
  str_:(v,d)=>{const s=v==null?'':String(v).trim();return s===''?(d===undefined?'':d):s;},
  num_:(v,d)=>v===''||v==null?d:(isFinite(Number(v))?Number(v):d),
  sheet_:()=>({getDataRange:()=>({getValues:()=>rows})})};
vm.createContext(gas);vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../minimongame/Ability.js'),'utf8'),gas);
const head=['ID','Effect','MaCode','MaCode_TD','MaCode_Arena','ChiSo1','ChiSo2','ChiSo3'];
const data=[
  ['A','stat:atk+1','stat:atk{+1}; stat:def{+2}','','',14,-6,''],
  ['B','stat:spe+15','stat:spe{+1}','','','','',''],
  ['C','dmgout:+50~ice?hp<34','dmgout:+{1}~ice?hp<{2}','dmgout:+{3}~ice','',50,34,30],
  ['D','absorb:fire+25','absorb:fire{+1}','','','2,5','',''],
  ['E','stat:atk+3','stat:atk{x}','stat:atk{+9}','stat:atk{+1}',7,'',''],
];
rows=[head,...data];
const list=vm.runInContext('abilityRead_()',gas);
data.forEach((r,i)=>{
  const row=Object.fromEntries(head.map((h,c)=>[web.key(h),r[c]]));
  assert.strictEqual(web.abilityEffect(row),list[i].effect,r[0]);
  assert.deepStrictEqual({...web.abilityModeEffects(row)},{...list[i].modeFx},r[0]);
});
for(const v of ['','100','250%','12,5','0','-3','abc']){cap=v;assert.strictEqual(web.abilityGoldCap(v),vm.runInContext('abGoldCap_()',gas),'cap '+v);}
console.log('OK parity');
