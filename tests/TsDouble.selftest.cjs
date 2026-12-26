/* Chiến thuật: kiểu đối tượng -D (đánh thêm 1 mục tiêu). Chạy: node tests/TsDouble.selftest.cjs */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),bare=p=>fs.readFileSync(path.join(root,p),'utf8').replace(/^<script>\s*/,'').replace(/\s*<\/script>\s*$/,'');
for(const [ten,files] of [['server',['DamageCore.js','Rpgengine.js','Tsengine.js']],['browser',['js_damagecore.html','js_rpgengine.html','js_tsengine.html']]]){
  const x={console,Math,Object,JSON,String,Number,Array,parseInt,parseFloat,isFinite,isNaN};vm.createContext(x);
  for(const f of files) vm.runInContext(bare('minimongame/'+f),x,{filename:f});
  const run=code=>vm.runInContext(code,x);
  run(`var mv={id:'M2',ten:'Doi',he:'Fire',power:60,accuracy:100,category:'Physical',effect:'',target:'',srange:'A4-D',cooldown:0};
  var T={id:'MV000',ten:'Tackle',he:'Normal',power:40,accuracy:100,category:'Physical',effect:'',target:'',srange:'A1',cooldown:0};
  var sp={id:'A',ten:'A',he:'Fire',he2:'',hp_base:5000,atk_base:60,def_base:60,satk_base:60,sdef_base:60,spe_base:40,crit_base:0,grow:'',move1:'M2',move2:'M2'};
  var D={moves:{M2:mv,MV000:T},mons:{A:sp,B:Object.assign({},sp,{id:'B'})},chart:{},drops:[],weather:[],cfg:{stepDiv:10,cdSec:5,stab:20,damageFormulaDivisor:3,damageLevelCoefficient:2,dmgMul:1,maxTurns:40,waveHeal:20,hpMul:1,spawnMinDist:3,corpseHeal:10,itemTurns:5,itemHeal:30,bossSteps:2,bossHpMul:4},stage:{id:'S',map:'',waves:[{n:2,lv:10}],pool:['B']}};
  function setup(seed){var st=tsNew(D,[{iid:'i',sid:'A',lv:10,move1:'M2',move2:'M2',stats:{hp:5000,atk:60,def:60,satk:60,sdef:60,spe:40,crit:0}}],seed||5),p=st.units[0],e=st.units.filter(function(u){return u.side==='e'});
    while(e.length<2){var c=JSON.parse(JSON.stringify(e[0]));c.uid='x';st.units.push(c);e.push(c)}p.pos=50;e[0].pos=52;e[1].pos=53;e.forEach(function(u){u.hp=u.maxhp=5000;u.s={}});return {st:st,p:p,a:e[0],b:e[1]}}
  function act(o){var ev=[];tsDoAct_(o.st,D,o.p,50,1,52,ev);return ev}
  function has(ev,t,u){return ev.some(function(x){return x.t===t&&(x.tgt===u.uid||x.who===u.uid)})}`);
  const ok=(s,c)=>{assert.ok(c,ten+': '+s);console.log('PASS '+ten+' · '+s)};
  ok('trúng mục tiêu đầu thì mục tiêu phụ luôn trúng (accuracy 50, 200 seed)', run(`(function(){mv.accuracy=50;var hit=0,miss=0;for(var s=1;s<=200;s++){var o=setup(s);act(o);var x=o.a.hp<5000,y=o.b.hp<5000;if(x!==y)return false;if(x)hit++;else miss++}mv.accuracy=100;return hit>0&&miss>0})()`));
  ok('mục tiêu phụ đang ẩn thân thì không bị chọn', run(`var o=setup();o.b.s.hidden=2;var ev=act(o);o.a.hp<5000&&o.b.hp===5000&&!has(ev,'aim',o.b)`));
  ok('mục tiêu chính đang ẩn thân: hụt cả đòn', run(`var o=setup();o.a.s.hidden=2;act(o);o.a.hp===5000&&o.b.hp===5000`));
  ok('mục tiêu phụ có khiên: được miễn', run(`var o=setup();o.b.s.shield=2;var ev=act(o);o.a.hp<5000&&o.b.hp===5000&&has(ev,'shield',o.b)`));
  ok('mục tiêu chính có khiên: được miễn, mục tiêu phụ vẫn chịu đòn', run(`var o=setup();o.a.s.shield=2;var ev=act(o);o.a.hp===5000&&o.b.hp<5000&&has(ev,'shield',o.a)`));
  ok('mục tiêu phụ có mirror: được miễn', run(`var o=setup();o.b.s.mirror=2;var ev=act(o);o.a.hp<5000&&o.b.hp===5000&&has(ev,'mirror',o.b)`));
  ok('Target=Double: Chiến thuật và Tháp thủ đều chỉ đánh mỗi mục tiêu 1 lần', run(`(function(){mv.srange='A4';function dame(td){mv.target=td===null?'':'double';var o=setup(9);if(td)o.st.tdMode=1;var n=act(o).filter(function(x){return x.t==='hit'||x.t==='dmg'}).length,h=5000-o.a.hp;mv.target='';return [n,h]}var one=dame(null),ts=dame(false),td=dame(true);mv.srange='A4-D';return ts[1]===one[1]&&td[1]===one[1]&&ts[1]>0})()`));
}
console.log('TsDouble: PASS');
