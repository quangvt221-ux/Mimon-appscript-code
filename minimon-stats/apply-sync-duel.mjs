// Đồng bộ engine game chính vào Lab; chế độ Đối đầu chạy đúng trận 1vs1. Dùng: node apply-sync-duel.mjs [thư mục minimongame]
import fs from 'fs';
const G=process.argv[2]||'../minimongame';
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n');
const out={};
const sub=(s,a,b,n)=>{if(!s.includes(a))throw new Error('Không thấy mốc trong '+n+': '+a);return s.replace(a,()=>b)};
for(const f of fs.readdirSync('.').filter(f=>/^Runtime_.*\.html$/.test(f))){
  const src=G+'/'+f.slice(8);
  if(fs.existsSync(src))out[f]=read(src);
}
out['Runtime_js_assetgate.html']=read(G+'/js_assetgate.html');
let s=out['Runtime_js_core.html'];
s=sub(s,'function boot(){','function boot(){if(window.MBL_RUNTIME_EXTERNAL_BOOT)return;\n','core');
out['Runtime_js_core.html']=s;

const LAB=`/* MBL_DUEL_SYNC: bot đấu bot bằng đúng vòng 1vs1 */
  var labOpt=null,labSpd=1,labPause=false;
  function labAI(dt){
    var A=B.act,u=[A.me,A.foe];
    u.forEach(function(b,i){var m=A.mind[i];Object.assign(A,m);botAI(b,u[1-i],dt);
      if((b.dmg||0)>A.dmgSeen){A.dmgSeen=b.dmg;A.dmgAt=B.t}else if(A.style!=='atk'&&B.t-A.dmgAt>=SWITCH_SEC){A.style='atk';A.ret=0}
      for(var k in m)m[k]=A[k]});
  }
  function labStart(me,foe,opt){
    labOpt=opt;labSpd=1;labPause=false;
    var st=STAGES.filter(function(s){return !s.endless});
    begin({move1:me.moves[0],move2:me.moves[1]},{move1:foe.moves[0],move2:foe.moves[1],id:'',he:foe.type},null,st[Math.floor(Math.random()*st.length)],[me,foe]);
    var mid=ov.querySelector('.ac-mid'),box=ov.querySelector('.lab-ctl');
    ov.querySelector('[data-acauto]').hidden=true;mid.querySelector('[data-ac]').hidden=true;els.pad.hidden=true;els.zone.hidden=true;
    if(box)box.remove();box=document.createElement('div');box.className='lab-ctl';
    box.innerHTML='<button class="btn small" data-s="1">×1</button> <button class="btn small" data-s="2">×2</button> <button class="btn small" data-s="4">×4</button> <button class="btn small" data-s="p">Dừng/Chạy</button> <button class="btn small" data-s="r">Đấu lại</button>';
    box.onclick=function(e){var v=e.target.dataset.s;if(!v)return;if(v==='p')labPause=!labPause;else if(v==='r')labOpt.again();else labSpd=+v};
    mid.appendChild(box);els.res.querySelector('button').hidden=true;
  }
  function labStop(){if(ov)ov.hidden=true}
  return {labStart:labStart,labStop:labStop,`;
const N='action';s=out['Runtime_js_action.html'];
s=sub(s,'function begin(it,fsp,match,bgSt){','function begin(it,fsp,match,bgSt,lab){',N);
s=sub(s,"var me=mkUnit('p',instToBase(it),it.level,{}),foe=mkUnit('c',foeBase(fsp),it.level,{});","var me=lab?lab[0]:mkUnit('p',instToBase(it),it.level,{}),foe=lab?lab[1]:mkUnit('c',foeBase(fsp),it.level,{});",N);
s=sub(s,"['atk','def','satk','sdef','spe'].forEach(function(k){foe[k]*=L.stat});","if(!lab)['atk','def','satk','sdef','spe'].forEach(function(k){foe[k]*=L.stat});",N);
s=sub(s,'box=arenaBox();\n    if(portrait){me.x',"if(lab){B.act.lab=true;B.act.lv='hard';B.act.mind=[me,foe].map(function(u){return {think:0,ret:0,strafe:1,strafeT:0,sees:0,avoid:0,avoidOn:false,style:styleOf(u.range),dmgSeen:0,dmgAt:1.2}})}\n    box=arenaBox();\n    if(portrait){me.x",N);
s=sub(s,"if(!active()||B.over)return;\n    var me=","if(!active()||B.over||B.act.lab)return;\n    var me=",N);
s=sub(s,'playerAI(me,foe,dt);botAI(foe,me,dt);cloneStep(dt);botStyleWatch()','if(A.lab){labAI(dt);cloneStep(dt)}else{playerAI(me,foe,dt);botAI(foe,me,dt);cloneStep(dt);botStyleWatch()}',N);
s=sub(s,'update(dt);draw();drawActionStorm();','for(var n=B.act.lab?(labPause?0:labSpd):1;n>0;n--)update(dt);draw();drawActionStorm();',N);
s=sub(s,'hud();\n    if(els.stage','hud();if(B.act.lab)labOpt.tick();\n    if(els.stage',N);
s=sub(s,"els.title.textContent=res>0?'Chiến thắng!':res<0?'Thất bại':'Hòa';","els.title.textContent=A.lab?(res>0?'A thắng':res<0?'B thắng':'Hòa'):res>0?'Chiến thắng!':res<0?'Thất bại':'Hòa';",N);
s=sub(s,'return {render:render,',LAB+'render:render,',N);
// labStart nằm trong cùng IIFE; chỉ thay return cuối
if(s.indexOf('MBL_DUEL_SYNC')<s.indexOf('function frame('))throw new Error('Chèn sai chỗ');
out['Runtime_js_action.html']=s;

s=read('Runtime_js_duel.html');
if(!s.includes('MBL_DUEL_READY')){
  s=sub(s,"  simOpen=function(){","  if(window.parent&&window.parent!==window)window.parent.postMessage({type:'MBL_DUEL_READY'},'*');\n  simOpen=function(){",'duel-ready');
}
if(!s.includes('AC.labStart')){
  s=sub(s,'speed=1;fitCanvas();t0=B.t;',"if(!vfx){speed=1;AC.labStart(A,Z,{tick:function(){simTick()},again:start});B.duel=1;t0=0;hud.style.display='none';if(C.wx){if(wxRules()[C.wx])weatherStart(A,{wx:C.wx,time:999});else weatherSet(C.wx,{dur:999,i:1});}return;}\n    AC.labStop();speed=1;fitCanvas();t0=B.t;",'duel');
}
out['Runtime_js_duel.html']=s;
let lab=read('RuntimeLab.html');
if(!lab.includes('Runtime_js_assetgate'))lab=sub(lab,"<?!= include('Runtime_js_server'); ?>","<?!= include('Runtime_js_assetgate'); ?>\n<?!= include('Runtime_js_server'); ?>",'RuntimeLab');
out['RuntimeLab.html']=lab;
for(const [f,t] of Object.entries(out)){
  if(fs.existsSync(f)&&!fs.existsSync(f+'.bak-sync'))fs.copyFileSync(f,f+'.bak-sync');
  fs.writeFileSync(f,t);
}
console.log('Đã cập nhật '+Object.keys(out).length+' file. Bản cũ: *.bak-sync');