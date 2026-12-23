// Chạy sau apply-learnset-fix.mjs: node apply-duel3-fix.mjs
// Bỏ giao diện cũ ở Đối đầu, bỏ đăng nhập, nút tải lại dữ liệu/ảnh, log sát thương, phòng VFX độc lập.
import fs from 'node:fs';
const fail = (m) => { console.error('KHÔNG GHI GÌ: ' + m); process.exit(1); };
const raw = {}, F = {}, crlf = {};
for (const f of ['Index.html', 'RuntimeLab.html', 'Runtime_js_duel.html']) { if (!fs.existsSync(f)) fail('thiếu ' + f); raw[f] = fs.readFileSync(f, 'utf8'); crlf[f] = raw[f].includes('\r\n'); F[f] = raw[f].replace(/\r\n/g, '\n'); }
if (F['Runtime_js_duel.html'].includes('MBL_ROOM_V3')) { console.log('Đã vá rồi.'); process.exit(0); }
if (!F['Index.html'].includes('mblDuelPanel')) fail('chưa chạy apply-duel-fix.mjs / apply-duel2-fix.mjs');
const rep = (f, find, to) => { if (F[f].split(find).length !== 2) fail(f + ' không khớp đúng 1 chỗ: ' + find.slice(0, 80)); F[f] = F[f].replace(find, () => to); };
const I = 'Index.html', R = 'RuntimeLab.html';

/* 1. Đối đầu chỉ còn khối đấu mới */
rep(I, 'function viewDuel(v){viewDuelBase(v);mblDuelPanel(v);}', 'function viewDuel(v){mblDuelPanel(v);}');
/* nút tải lại ngay trong khối Đối đầu */
rep(I, `<h4 style="margin:0">Đấu thật trong arena</h4><button class="btn sm" data-a="fold">`, `<h4 style="margin:0">Đấu thật trong arena</h4><span><button class="btn sm" data-a="rdata">↻ Dữ liệu</button> <button class="btn sm" data-a="rimg">↻ Hình ảnh</button> <button class="btn sm" data-a="fold">`);
rep(I, `'Thu gọn ▴')+'</button></div><div data-a="body"`, `'Thu gọn ▴')+'</button></span></div><div data-a="body"`);
rep(I, "if(t.dataset.a==='fold'){", "if(t.dataset.a==='rdata'){var rb=document.getElementById('reload');if(rb)rb.click();return;}\n    if(t.dataset.a==='rimg'){IMG={};if(window.mblRecompute)window.mblRecompute();return;}\n    if(t.dataset.a==='fold'){");

/* 4. VFX Lab: phòng arena độc lập (cùng giao diện với Đối đầu) */
rep(I, 'function mblDuelPanel(root){', `function mblStatsOf(id,lv){
  var M=S.M,paths=M.paths.filter(function(p){return p.ids[p.ids.length-1]===id;});if(!paths.length)paths=M.paths.filter(function(p){return p.ids.indexOf(id)>=0;});
  for(var l=lv;l<=S.data.maxLevel;l+=10){var P=Pm(S.P);P.lv=Math.max(l,S.P.start);P.ivMode='pick';P.iv=[];P.dan={};P.ab='-';P.hold='';
    var r=paths[0]&&E.statsForPath(M,paths[0],P);if(r){var st={};E.KEYS.forEach(function(k){st[k]=Math.round(r.final[k]*10)/10;});return {lv:P.lv,st:st};}}
  return null;
}
function mblVfxDuel(castId,targetId,moveId){
  var a=mblStatsOf(castId,S.P.lv),b=mblStatsOf(targetId,S.P.lv);if(!a||!b)return '';
  return JSON.stringify({mode:'vfx',a:{id:castId,lv:a.lv,moves:[moveId,''],ab:'',stn:'near',st:a.st},b:{id:targetId,lv:b.lv,moves:['',''],ab:'',stn:'near',st:b.st}});
}
function mblDuelPanel(root){`);
{ // chỉ sửa trong viewVfxGame (viewVfx cũ cũng có dòng giống hệt)
  const anchor = "  var ct=String(LAB.tlCt||'').trim();if(ct!==''&&isFinite(+ct))p.push('ct='+encodeURIComponent(ct));";
  const g = F[I].indexOf('function viewVfxGame('); const at = g < 0 ? -1 : F[I].indexOf(anchor, g);
  if (at < 0) fail('không tìm thấy dòng ct= trong viewVfxGame');
  F[I] = F[I].slice(0, at) + anchor + "\n  var vd=mblVfxDuel(LAB.tlCast,LAB.tlTarget,LAB.tlMove);if(vd)p.push('duel='+encodeURIComponent(vd));" + F[I].slice(at + anchor.length);
}

/* 5. Bỏ màn đăng nhập; 2. nạp lại dữ liệu trong arena */
rep(R, '<div class="result" id="login" style="position:fixed;z-index:30">', '<div class="result" id="login" hidden style="position:fixed;z-index:30">');
rep(R, 'var P=window.MBL_PARAMS||{};', `var P=window.MBL_PARAMS||{};
  window.MBL_RELOAD=function(force){
    if(!(window.google&&google.script&&google.script.run)){toast('Chỉ tải lại được khi chạy trong Apps Script.');return;}
    google.script.run.withSuccessHandler(function(d){d=d||{};d.cast=P.cast;d.target=P.target;d.move=P.move;d.tl=P.tl;d.ct=P.ct;booted=false;initRuntime(d);toast('Đã tải lại dữ liệu.');})
      .withFailureHandler(function(e){toast('Không tải được dữ liệu: '+((e&&e.message)||e));}).getData(!!force);
  };`);

F['Runtime_js_duel.html'] = `<script>
/* MBL_ROOM_V3: phòng arena độc lập (Đối đầu và VFX), không dùng giao diện Gallery */
(function(){
  var open=simOpen,tickSim=simTick,revive=simRevive,brain=simBrain,up=update,hitC=hitCommitOutcome,fixD=arenaApplyFixedDamage;
  var C=null,A=null,Z=null,hud=null,speed=1,paused=false,done=false,t0=0,shown=0,LOG=[],logOpen=true,logDirty=false,auto=true,castNow=false,vfx=false;
  var SRC={BURN:'Burn',POISON:'Poison',BLIND:'Blind',WEATHER:'Thời tiết',REFLECT:'Reflect',THORN:'Thorn',RECOIL:'Recoil',CLONE:'Clone',CONFUSED:'Confused'};
  var DOT=['BURN','POISON','BLIND','WEATHER','CONFUSED'];
  function e2(t){return String(t).replace(/[&<>"]/g,function(c){return '&#'+c.charCodeAt(0)+';';});}
  function who(u){return u===A?'A':u===Z?'B':'?';}
  function el(q){return hud.querySelector(q);}
  function make(side,c,x){
    var sp=getSp(c.id),ab=simAbP(c.ab),as=(ab&&ab.stat)||{};
    var u=mkUnit(side,{ab:ab,name:sp.ten,type:sp.he,type2:sp.he2||'',hp:c.st.hp,atk:c.st.atk,def:c.st.def,satk:c.st.satk,sdef:c.st.sdef,spe:c.st.spe,crit:c.st.crit,grow:sp.grow,range:sp.range_basic,moves:c.moves,sp:sp},c.lv,{r:30});
    ['atk','def','satk','sdef','spe'].forEach(function(k){u[k]=c.st[k]*(1+(as[k]||0)/100);});
    u.crit=c.st.crit+(as.crit||0);u.maxhp=u.hp=Math.round(c.st.hp*(1+(as.hp||0)/100));
    u.moves=c.moves;u.mcd=[0,0];u.stn=c.stn;u.duel=true;u.x=W*x;u.y=H*.58;u.face='side';u.flip=x>.5;return u;
  }
  /* ---- Log sát thương, gộp các đòn giống nhau ---- */
  function logDmg(by,to,label,amt,dot,crit){
    if(!(amt>=.5))return;
    var t=B.t-t0,bw=dot?'':who(by),tw=who(to),last=LOG.length-1,lim=dot?1.7:2.5;
    for(var i=last;i>=0&&i>last-8;i--){var e=LOG[i];
      if(e.by===bw&&e.to===tw&&e.label===label&&t-e.t1<=lim&&(dot||Math.abs(amt-e.avg)<=Math.max(1,e.avg*.12))){
        e.n++;e.sum+=amt;e.avg=e.sum/e.n;e.min=Math.min(e.min,amt);e.max=Math.max(e.max,amt);e.t1=t;if(crit)e.crit++;logDirty=true;return;}}
    LOG.push({by:bw,to:tw,label:label,dot:dot,t0:t,t1:t,n:1,sum:amt,avg:amt,min:amt,max:amt,crit:crit?1:0});if(LOG.length>200)LOG.shift();logDirty=true;
  }
  function fmt(e){
    var n=Math.round,tm=Math.floor(e.t0/60)+':'+('0'+Math.floor(e.t0%60)).slice(-2)+' ';
    if(e.dot){var iv=e.n>1?Math.max(.2,(e.t1-e.t0)/(e.n-1)):1;return tm+e.to+' chịu '+e.label+': '+n(e.sum/(e.n*iv))+' dame/giây × '+n(e.n*iv)+' giây (tổng '+n(e.sum)+')';}
    var v=e.max-e.min>=1?n(e.min)+'–'+n(e.max):n(e.avg);
    return tm+e.by+' '+e.label+' → '+e.to+': '+v+' dame'+(e.n>1?' × '+e.n+' lần (tổng '+n(e.sum)+')':'')+(e.crit?' · chí mạng '+e.crit:'');
  }
  function drawLog(){
    var sum={A:0,B:0};LOG.forEach(function(e){var k=e.dot?'':e.by;if(k)sum[k]+=e.sum;});
    el('.dl h5').textContent='Log sát thương · A gây '+Math.round(sum.A)+' · B gây '+Math.round(sum.B);
    var b=el('.dl .lb');b.innerHTML=LOG.slice(-80).map(function(e){return '<div>'+e2(fmt(e))+'</div>';}).join('');b.scrollTop=b.scrollHeight;logDirty=false;
  }
  hitCommitOutcome=function(ctx,r,o){
    if(!B||!B.duel)return hitC(ctx,r,o);
    var d=ctx.d,b=d.hp,res=hitC(ctx,r,o);
    logDmg(ctx.a,d,ctx.isTackle?'Tackle':((ctx.mv&&ctx.mv.name)||'Chiêu'),Math.max(0,b-Math.max(0,d.hp)),false,r&&r.crit);return res;
  };
  arenaApplyFixedDamage=function(owner,target,amount,source){
    if(!B||!B.duel)return fixD.apply(null,arguments);
    var b=target?target.hp:0,res=fixD.apply(null,arguments);
    if(target)logDmg(owner,target,SRC[source]||source||'Sát thương',Math.max(0,b-Math.max(0,target.hp)),DOT.indexOf(source)>=0);return res;
  };
  /* ---- Hành vi ---- */
  simRevive=function(u){if(!u.duel)revive(u);};
  simBrain=function(u,dt,foes,mode){
    if(!u.duel)return brain(u,dt,foes,mode);
    tick(u,dt);if(!alive(u)||fearRun(u,dt)||u.passive)return;
    if(u.lock>0){u.lock-=dt;return;}
    u.state='idle';var en=nearest(u,foes);if(!en)return;
    if(u.vfxCaster){
      setFace(u,en.x-u.x,en.y-u.y);
      if(castNow)u.mcd[0]=0;
      if((auto||castNow)&&u.mcd[0]<=0&&MOVES[u.moves[0]]){castNow=false;if(isSelfMove(MOVES[u.moves[0]]))castSelf(u,0);else cast(u,en,0);}
      return;
    }
    var best=-1,score=0;
    for(var i=0;i<2;i++){var mv=MOVES[u.moves[i]];if(!mv||u.mcd[i]>0||u.silentT>0)continue;
      if(isSelfMove(mv)){castSelf(u,i);return;}
      var s=mv.power>0?mv.power*typeMult(mv.type,en.type,en.type2):5;if(s>score){score=s;best=i;}}
    var e=edge(u,en);
    if(best>=0&&e<=mvReach(u,MOVES[u.moves[best]])){cast(u,en,best);return;}
    if(u.stn==='snipe'||u.stn==='mage'){kiteAI(u,en,dt,u.stn);return;}
    if(e<=u.range){setFace(u,en.x-u.x,en.y-u.y);if(u.cd<=0)tackle(u,en);return;}
    moveToward(u,en.x,en.y,dt,chaseMul(u));
  };
  update=function(dt){if(!B||!B.duel)return up(dt);if(paused||done)return;for(var i=0;i<speed;i++)up(dt);};
  simTick=function(){
    if(!B||!B.duel)return tickSim.apply(null,arguments);
    var sec=B.t-t0,pa=Math.max(0,A.hp/A.maxhp),pz=Math.max(0,Z.hp/Z.maxhp);
    if(!vfx&&!done&&(pa<=0||pz<=0||sec>180)){done=true;var r=el('.dr');r.hidden=false;
      r.querySelector('b').textContent=pa===pz?'Hòa':(pa>pz?'A thắng: '+A.name:'B thắng: '+Z.name);
      r.querySelector('p').textContent=Math.round(sec)+' giây · A còn '+Math.ceil(pa*100)+'% · B còn '+Math.ceil(pz*100)+'%';}
    if(!done&&performance.now()-shown<100)return;shown=performance.now();
    el('.dt').textContent=Math.floor(sec)+'s';
    [['.da',A],['.dz',Z]].forEach(function(p){
      var u=p[1],c=el(p[0]);
      c.querySelector('.hp i').style.width=Math.max(0,u.hp/u.maxhp*100)+'%';
      c.querySelector('small').textContent=u.passive?'Bia tập · không đánh trả':Math.max(0,Math.ceil(u.hp))+' / '+u.maxhp+' HP';
      Array.prototype.forEach.call(c.querySelectorAll('.mv'),function(m,i){var cd=u.mcd[i]||0;m.querySelector('em').textContent=cd>0?cd.toFixed(1)+'s':'sẵn sàng';m.style.opacity=cd>0?.5:1;});
    });
    if(logDirty)drawLog();
  };
  /* ---- Giao diện ---- */
  function card(cls,u,label){
    var st={near:'Gần',snipe:'Tỉa',mage:'Phép'}[u.stn]||'';
    return '<div class="dc '+cls+'"><strong>'+label+' · '+e2(u.name)+'</strong><span>Lv '+u.lv+' · '+e2(u.type+(u.type2?'/'+u.type2:''))+(u.passive?'':' · '+st)+'</span><div class="hp"><i></i></div><small></small>'+
      u.moves.filter(function(id){return MOVES[id];}).map(function(id){return '<div class="mv">'+e2(MOVES[id].name)+' <em></em></div>';}).join('')+'</div>';
  }
  function reloadImages(){
    [function(){IMGS={};},function(){ASIMG={};},function(){VFXS.cache={};},function(){VFXV3.cfg={};}].forEach(function(f){try{f();}catch(e){}});
    toast('Đã xóa bộ nhớ ảnh, đang nạp lại…');start();
  }
  function reloadData(){if(window.MBL_RELOAD)window.MBL_RELOAD(true);else toast('Chỉ dùng được trong Apps Script.');}
  function start(){
    cancelAnimationFrame(raf);done=false;paused=false;LOG=[];logDirty=true;castNow=false;vfx=C.mode==='vfx';
    B={fok:1,sim:1,duel:1,bg:null,pt:[],sfx:[],idx:-1,stage:simStageObj(),t:0,portrait:false,units:[],creeps:[],proj:[],fl:[],fx:[],flows:[],tls:[],wx:[],weather:null,wave:0,phase:'sim',restT:0,mark:null,over:false,endT:0,result:null,banner:'',bannerT:0,later:[]};
    $$('.view').forEach(function(v){v.hidden=true;});$('#tabs').hidden=true;$('#login').hidden=true;$('#loader').hidden=true;$('#v-arena').hidden=false;$('#result').hidden=true;$('#prep').hidden=true;
    $('#v-arena .hud').style.display='none';$('#dock').style.display='none';
    var box=$('.arena');B.portrait=box.clientHeight>box.clientWidth*1.05;W=B.portrait?540:960;H=B.portrait?960:540;
    cv=$('#cv');ctx=cv.getContext('2d');var dpr=Math.min(2,window.devicePixelRatio||1);cv.width=W*dpr;cv.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
    SIM.always=false;SIM.auto=true;SIM.loop=false;SIM.amb=false;SIM.drag=null;BSPD=1;
    A=make('p',C.a,.25);Z=make('c',C.b,.75);
    if(vfx){A.vfxCaster=true;Z.passive=true;Z.maxhp=Z.hp=999999;}
    B.units=[A];B.creeps=[Z];
    simAI=function(dt){B.units.concat(B.creeps).forEach(function(u){var foes=u.side==='p'?B.creeps:B.units;if(u.clone){tick(u,dt);if(alive(u))cloneAI(u,dt);}else simBrain(u,dt,foes,'both');});};
    if(hud)hud.remove();hud=document.createElement('div');hud.id='duel-hud';
    hud.innerHTML='<style>#duel-hud{position:fixed;inset:0;z-index:50;pointer-events:none;color:#fff;font-size:14px}#duel-hud button{pointer-events:auto;background:#1b2636;color:#fff;border:1px solid #5ad1ff;border-radius:8px;padding:8px 12px;cursor:pointer}#duel-hud button.on{background:#167f91}'+
      '#duel-hud .dc{position:absolute;top:8px;width:min(300px,44vw);background:#111b2be6;border:1px solid #34445a;border-radius:12px;padding:10px}#duel-hud .da{left:8px}#duel-hud .dz{right:8px;text-align:right}#duel-hud .dc strong,#duel-hud .dc span,#duel-hud .dc small{display:block}'+
      '#duel-hud .hp{height:12px;background:#0b0f17;border-radius:9px;overflow:hidden;margin:6px 0 2px}#duel-hud .hp i{display:block;height:100%;background:#43d47b}#duel-hud .dz .hp i{margin-left:auto;background:#f35e64}#duel-hud .mv{margin-top:4px}#duel-hud em{color:#ffc857;font-style:normal}'+
      '#duel-hud .bt{position:absolute;left:0;right:0;bottom:0;display:flex;flex-direction:column;gap:6px;padding:8px}#duel-hud .db{display:flex;gap:6px;justify-content:center;align-items:center;flex-wrap:wrap}'+
      '#duel-hud .dl{pointer-events:auto;align-self:flex-start;width:min(420px,92vw);background:#0b1019ee;border:1px solid #34445a;border-radius:10px}#duel-hud .dl h5{margin:0;padding:7px 10px;font-size:13px;cursor:pointer}#duel-hud .lb{max-height:26vh;overflow:auto;padding:0 10px 8px;font-size:12.5px;line-height:1.5}#duel-hud .dl.off .lb{display:none}'+
      '#duel-hud .dr{position:absolute;left:50%;top:45%;transform:translate(-50%,-50%);background:#111b2bf2;border:1px solid #5ad1ff;border-radius:14px;padding:18px 26px;text-align:center}#duel-hud .dr b{font-size:22px}</style>'+
      card('da',A,'A')+card('dz',Z,'B')+
      '<div class="bt"><div class="dl'+(logOpen?'':' off')+'"><h5></h5><div class="lb"></div></div><div class="db"><span class="dt"></span>'+
      (vfx?'<button data-do="cast">✦ Tung chiêu</button><button data-do="auto" class="on">Tự lặp: Bật</button>':'')+
      '<button data-sp="1" class="on">×1</button><button data-sp="2">×2</button><button data-sp="4">×4</button><button data-do="pause">Tạm dừng</button><button data-do="again">'+(vfx?'Đặt lại':'Đấu lại')+'</button><button data-do="rdata">↻ Dữ liệu</button><button data-do="rimg">↻ Hình ảnh</button></div></div>'+
      '<div class="dr" hidden><b></b><p></p><button data-do="again">Đấu lại</button></div>';
    document.body.appendChild(hud);
    hud.onclick=function(e){
      if(e.target.closest('.dl h5')){logOpen=!logOpen;el('.dl').classList.toggle('off',!logOpen);return;}
      var b=e.target.closest('button');if(!b)return;
      if(b.dataset.sp){speed=+b.dataset.sp;Array.prototype.forEach.call(hud.querySelectorAll('[data-sp]'),function(x){x.classList.toggle('on',x===b);});return;}
      var a=b.dataset['do'];
      if(a==='pause'){paused=!paused;b.textContent=paused?'Tiếp tục':'Tạm dừng';}
      else if(a==='cast')castNow=true;
      else if(a==='auto'){auto=!auto;b.classList.toggle('on',auto);b.textContent='Tự lặp: '+(auto?'Bật':'Tắt');}
      else if(a==='rdata')reloadData();
      else if(a==='rimg')reloadImages();
      else start();
    };
    speed=1;fitCanvas();t0=B.t;
    if(C.wx){if(wxRules()[C.wx])weatherStart(A,{wx:C.wx,time:999});else weatherSet(C.wx,{dur:999,i:1});}
    lastTs=performance.now();raf=requestAnimationFrame(loop);
  }
  simOpen=function(){
    try{C=JSON.parse((window.MBL_PARAMS||{}).duel||'null');}catch(e){C=null;}
    if(C)start();else open.apply(null,arguments);
  };
})();
</script>
`;
for (const f of Object.keys(F)) { fs.writeFileSync(f + '.bak-duel3', raw[f]); fs.writeFileSync(f, crlf[f] ? F[f].replace(/\n/g, '\r\n') : F[f]); }
console.log('Đã vá Index.html, RuntimeLab.html, Runtime_js_duel.html (sao lưu *.bak-duel3).');
