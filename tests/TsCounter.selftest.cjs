/* Chiến thuật: phản đòn bằng Tackle + số ô đi theo cột StaticMove. Chạy: node tests/TsCounter.selftest.cjs */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const bare=p=>read(p).replace(/^<script>\s*/,'').replace(/\s*<\/script>\s*$/,'');
const sync=bare('minimongame/js_tsengine.html').trim()===read('minimongame/Tsengine.js').trim();
assert.ok(sync,'engine máy chủ và trình duyệt phải giống nhau');console.log('PASS engine đồng bộ');
for(const [ten,files] of [['server',['DamageCore.js','Rpgengine.js','Tsengine.js']],['browser',['js_damagecore.html','js_rpgengine.html','js_tsengine.html']]]){
  const x={console,Math,Object,JSON,String,Number,Array,parseInt,parseFloat,isFinite,isNaN};vm.createContext(x);
  for(const f of files) vm.runInContext(bare('minimongame/'+f),x,{filename:f});
  const run=code=>vm.runInContext(code,x);
  run(`var mv={id:'M2',ten:'Xa',he:'Fire',power:60,accuracy:100,category:'Physical',effect:'',target:'',srange:'A3',cooldown:0};
  var T={id:'MV000',ten:'Tackle',he:'Normal',power:40,accuracy:100,category:'Physical',effect:'',target:'',srange:'A1',cooldown:0};
  var sp={id:'A',ten:'A',he:'Fire',he2:'',hp_base:5000,atk_base:60,def_base:60,satk_base:60,sdef_base:60,spe_base:40,crit_base:0,grow:'',move1:'M2',move2:'M2'};
  var D={moves:{M2:mv,MV000:T},mons:{A:sp,B:Object.assign({},sp,{id:'B',steps:2})},chart:{},drops:[],weather:[],cfg:{stepDiv:10,cdSec:5,stab:20,damageFormulaDivisor:3,damageLevelCoefficient:2,dmgMul:1,maxTurns:40,waveHeal:0,hpMul:1,spawnMinDist:3,corpseHeal:0,bossSteps:2,bossHpMul:4},
    stage:{id:'S',map:'',waves:[{n:1,lv:10}],pool:['B']}};
  var T3=[{iid:'i',sid:'A',lv:10,move1:'M2',move2:'M2',stats:{hp:5000,atk:60,def:60,satk:60,sdef:60,spe:40,crit:0}}];
  function setup(dist){var st=tsNew(D,T3,5),p=st.units[0],e=st.units[1];p.pos=50;e.pos=50+dist;e.hp=e.maxhp=5000;return {st:st,p:p,e:e}}
  function act(o,mi){var ev=[];o.p.done=false;tsDoAct_(o.st,D,o.p,o.p.pos,mi,o.e.pos,ev);return ev}
  function n(ev){return ev.filter(function(x){return x.t==='counter'}).length}`);
  const ok=(s,c)=>{assert.ok(c,ten+': '+s);console.log('PASS '+ten+' · '+s)};
  ok('đánh sát bên bị phản, mất máu', run(`var o=setup(1),h=o.p.hp,ev=act(o,0);n(ev)===1&&o.p.hp<h`));
  ok('mỗi lượt đối thủ chỉ phản 1 lần', run(`n(act(o,0))===0`));
  ok('sang phase mới được phản lại', run(`tsStartPhase_(o.st,'e');n(act(o,0))===1`));
  ok('đứng xa 2 ô: Tackle không với tới', run(`var o=setup(2),h=o.p.hp;n(act(o,1))===0&&o.p.hp===h`));
  ['sleep','freeze','flinch','recharge'].forEach(c=>ok('đang '+c+' thì không phản', run(`var o=setup(1);o.e.s['${c}']=3;n(act(o,0))===0`)));
  ok('đòn phản không bị phản tiếp', run(`var o=setup(1),ev=act(o,0);ev.filter(function(x){return x.t==='counter'}).length===1&&!o.p.ct`));
  ok('hạ gục thì không phản', run(`var o=setup(1);o.e.hp=1;n(act(o,0))===0&&o.e.hp===0`));
  ok('người chơi phản đòn hạ được quái: tính công', run(`var o=setup(1);o.e.hp=1;var ev=[];tsDoAct_(o.st,D,o.e,o.e.pos,0,o.p.pos,ev);n(ev)===1&&o.e.hp===0&&o.st.kills.length===1&&o.st.kills[0].by===o.p.uid`));
  ok('Tackle không có hồi chiêu, chiêu khác vẫn hồi', run(`D.moves.MV000.cooldown=60;D.moves.M2.cooldown=60;var o=setup(1);act(o,0);var a=o.p.mv[0].cd===0&&tsBlock(o.st,D,o.p,0)==='';var q=setup(1);act(q,1);var b=q.p.mv[1].cd===12;D.moves.MV000.cooldown=0;D.moves.M2.cooldown=0;a&&b`));
  ok('StaticMove được ưu tiên hơn SPE', run(`tsStepsOf(D,'B')===2&&tsStepsOf(D,'A')===4`));
  ok('chơi tự động 40 ván không lỗi, cùng seed cùng kết quả', run(`(function(){function play(seed){var D2=JSON.parse(JSON.stringify(D));D2.moves.M2.srange='A1';D2.stage.waves=[{n:4,lv:10}];D2.mons.B.hp_base=600;D2.mons.A.hp_base=600;var st=tsNew(D2,[0,1,2].map(function(i){return Object.assign({},T3[0],{iid:'i'+i,stats:Object.assign({},T3[0].stats,{hp:500})})}),seed),c=0,g=0;
    while(!st.over&&g++<600){var u=tsSide(st,'p').filter(function(u){return !u.done&&tsCanAct(st,D2,u)})[0];var r;if(u){var pl=tsAiPlan(st,D2,u);r=tsStep(st,D2,{k:'act',u:u.uid,to:pl.to,mi:pl.mi,tg:pl.tg})}else r=tsStep(st,D2,{k:'end'});if(r.error)throw new Error(r.error);c+=n(r.ev)}
    return JSON.stringify([st.result,st.turn,st.rng,c,st.over])}
    var total=0;for(var s=1;s<=40;s++){var a=play(s),b=play(s);if(a!==b)throw new Error("seed "+s+" lech "+a+" "+b);var j=JSON.parse(a);if(!j[4])throw new Error("seed "+s+" chua xong "+a);total+=j[3]}return total>0})()`));
}
console.log('TsCounter: PASS');
