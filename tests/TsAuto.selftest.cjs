/* Chiến thuật: Tự động không được kẹt (hai bên né nhau mãi / dừng khi có con đang khựng). Chạy: node tests/TsAuto.selftest.cjs */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..','minimongame'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const x={console,Math,Object,JSON,String,Number,Array,parseInt,parseFloat,isFinite,isNaN};vm.createContext(x);
for(const f of ['DamageCore.js','Rpgengine.js','Tsengine.js'])vm.runInContext(read(f),x);
const run=c=>vm.runInContext(c,x),ok=(s,c)=>{assert.ok(c,s);console.log('PASS '+s)};
run(`var mv={id:'M',ten:'Xa',he:'Fire',power:10,accuracy:100,category:'Physical',effect:'',target:'',srange:'A4',cooldown:0};
var sp={id:'A',ten:'A',he:'Fire',he2:'',hp_base:5000,atk_base:10,def_base:60,satk_base:10,sdef_base:60,spe_base:20,crit_base:0,grow:'',move1:'M',move2:'M'};
var D={moves:{M:mv,MV000:Object.assign({},mv,{id:'MV000',ten:'Tackle',srange:'A1'})},mons:{A:sp,B:Object.assign({},sp,{id:'B'})},chart:{},drops:[],weather:[],cfg:{stepDiv:10,cdSec:5,stab:20,damageFormulaDivisor:3,damageLevelCoefficient:2,dmgMul:1,maxTurns:40,waveHeal:20,hpMul:1,spawnMinDist:3,corpseHeal:10,itemTurns:5,itemHeal:30,bossSteps:2,bossHpMul:4},stage:{id:'S',map:'',waves:[{n:1,lv:10}],pool:['B']}};
function game(){return tsNew(D,[{iid:'i',sid:'A',lv:10,move1:'M',move2:'M',stats:{hp:5000,atk:10,def:60,satk:10,sdef:60,spe:20,crit:0}}],3)}`);
ok('cả hai bên yếu máu, đứng ngoài tầm: sau vài lượt phải lao vào đánh', run(`(function(){var st=game(),p=st.units[0],e=st.units.filter(function(u){return u.side==='e'})[0];st.terrain=new Array(101).join('P');p.pos=0;e.pos=99;p.hp=e.hp=100;p.maxhp=e.maxhp=5000;
  for(var t=0;t<10;t++){var u=tsSide(st,'p').filter(function(a){return tsCanAct(st,D,a)})[0],pl=tsAiPlan(st,D,u),r=tsStep(st,D,{k:'act',u:u.uid,to:pl.to,mi:pl.mi,tg:pl.tg});if(r.error)return false;if(r.ev.some(function(x){return x.t==='hit'||x.t==='dmg'}))return true}return false})()`));
ok('Tự động bỏ qua con đang khựng / hồi sức', /tsSide\(g\.st, 'p'\)\.filter\(function \(x\) \{ return tsCanAct\(g\.st, g\.D, x\)/.test(read('js_static.html')));
console.log('TsAuto: PASS');
