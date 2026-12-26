/* Chiến thuật: chọn quái theo độ hiếm và level giống Đấu trường. Chạy: node tests/TsWave.selftest.cjs */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..','minimongame');
const x={console,Math,Object,JSON,String,Number,Array,parseInt,parseFloat,isFinite,isNaN};vm.createContext(x);
for(const f of ['DamageCore.js','Rpgengine.js','Tsengine.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x);
const sp=(id,he,doHiem)=>({id,ten:id,he,he2:'',doHiem,hp_base:500,atk_base:50,def_base:50,satk_base:50,sdef_base:50,spe_base:40,crit_base:0,grow:'',move1:'MV000',move2:'MV000'});
const mons={};[['c1','Common'],['c2','Common'],['c3','Common'],['c4','Common'],['r1','Rare'],['r2','Rare'],['u1','Ultra'],['l1','Legend']].forEach(([id,r])=>mons[id]=sp(id,'Fire',r));
const D={moves:{MV000:{id:'MV000',ten:'Tackle',he:'Normal',power:40,accuracy:100,category:'Physical',effect:'',target:'',srange:'A1',cooldown:0}},mons,chart:{},drops:[],weather:[],
  cfg:{stepDiv:10,cdSec:5,stab:20,damageFormulaDivisor:3,damageLevelCoefficient:2,dmgMul:1,maxTurns:40,waveHeal:20,hpMul:1,spawnMinDist:3,corpseHeal:10,itemTurns:5,itemHeal:30,bossSteps:2,bossHpMul:4},
  stage:{id:'S',map:'',arena:{creep:7,boss:12},typePool:[{type:'Fire',weight:1}],pool:Object.keys(mons),waves:[{n:2,lv:1},{n:3,lv:2},{n:3,lv:3,hasBoss:1}]}};
const ok=(s,c)=>{assert.ok(c,s);console.log('PASS '+s)},rar=q=>mons[q.sid].doHiem;
for(let seed=1;seed<=200;seed++){
  const st=x.tsNew(D,[{iid:'i',sid:'c1',lv:10,move1:'MV000',move2:'MV000',stats:{hp:500,atk:50,def:50,satk:50,sdef:50,spe:40,crit:0}}],seed),[a,b,c]=st.plan;
  assert.ok(a.length===2&&a.every(q=>rar(q)==='Common'&&q.lv===7),'wave 1 '+seed);
  assert.ok(b.length===3&&b.filter(q=>rar(q)==='Rare').length===1&&b.filter(q=>rar(q)==='Common').length===2&&b.every(q=>q.lv===8),'wave 2 '+seed);
  const boss=c.filter(q=>q.boss),rest=c.filter(q=>!q.boss);
  assert.ok(boss.length===1&&['Ultra','Legend'].includes(rar(boss[0]))&&boss[0].lv===12,'boss '+seed);
  assert.ok(rest.length===3&&rest.filter(q=>rar(q)==='Rare').length===1&&rest.every(q=>q.lv===9),'wave 3 '+seed);
  assert.ok([a,b,c].every(w=>new Set(w.map(q=>q.sid)).size===w.length),'trùng loài '+seed);
  assert.equal(st.tot,2+3+3+4);
}
ok('200 seed: đúng độ hiếm, level, boss ở wave 3, không trùng loài trong wave',true);
console.log('TsWave: PASS');
