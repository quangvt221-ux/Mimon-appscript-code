// Chạy trong minimon-stats sau apply-score-fix.mjs và apply-duel-fix.mjs: node apply-duel2-fix.mjs
import fs from 'node:fs';
const fail = (m) => { console.error('KHÔNG GHI GÌ: ' + m); process.exit(1); };
const F = {}; for (const f of ['Engine.html', 'Index.html', 'Runtime_js_duel.html']) { if (!fs.existsSync(f)) fail('thiếu ' + f); F[f] = fs.readFileSync(f, 'utf8'); }
if (F['Engine.html'].includes('pickMoves')) { console.log('Đã vá rồi.'); process.exit(0); }
if (!F['Engine.html'].includes('MBL_SCORE_V1')) fail('chưa chạy apply-score-fix.mjs');
const orig = { ...F };
const rep = (f, find, to) => { if (F[f].split(find).length !== 2) fail(f + ' không khớp đúng 1 chỗ: ' + find); F[f] = F[f].replace(find, () => to); };
const E = 'Engine.html', I = 'Index.html';

rep(E, 'status: .5 };', 'status: .5, recoil: 1 };');
rep(E, 'u.cloneDpsMul += (f.n != null', 'src.clonePct = f.n != null ? f.n / 100 : (c.cloneDmg != null ? c.cloneDmg : .5); u.cloneDpsMul += (f.n != null');
rep(E, 'Q.dotPS = 0; Q.statusOff = 0;', 'Q.dotPS = 0; Q.statusOff = 0; Q.cloneDpsMul = 0; Q.src = P.src.map(function (s) { var n = copy(s); n.recoil = 0; return n; });');
rep(E, 'r.off = base * (1 + SCORE.buff', `var rec = 0, clone = 0;
    P.src.forEach(function (s) {
      if (!s.tackle) rec += s.recoil || 0;
      if (s.clonePct) r.parts.forEach(function (p, i) { if (P.src[i] !== s) clone += s.clonePct * p.dps; });
    });
    r.off = clone + base * (1 + SCORE.buff`);
rep(E, 'r.reflectDps = base * refl;', 'r.ehp *= Math.max(0, 1 - SCORE.recoil * rec); r.cloneDps = clone; r.reflectDps = base * refl;');
rep(E, 'function bestMoves(M, stats, mon, lv, opt) {', 'function bestMoves(M, stats, mon, lv, opt, metric) {');
rep(E, 'if (M.best[mon.id]) return M.best[mon.id];', 'if (!metric && M.best[mon.id]) return M.best[mon.id];');
rep(E, "return rating(M, makeProfile0(M, stats, m, lv, opt), ref, tw, .5, {}).off; }", "var r = rating(M, makeProfile0(M, stats, m, lv, opt), ref, tw, .5, {}); return metric === 'tank' ? r.ehp + r.off * .001 : r.off; }");
rep(E, 'return (M.best[mon.id] = [first || mon.move1, second || first || mon.move2]);', `if (second) first = top(ids.filter(function (id) { return id !== second; }), function (id) { return pow(id, second); });
    var two = [first || mon.move1, second || first || mon.move2];
    if (!metric) M.best[mon.id] = two;
    return two;`);
rep(E, 'SCORE_DEF: SCORE_DEF,', 'SCORE_DEF: SCORE_DEF, pickMoves: bestMoves,');

rep(I, "['status','TANK: trạng thái (gồm burn)']", "['status','TANK: trạng thái (gồm burn)'],['recoil','TANK: trừ do recoil']");
rep(I, 'id="dArena"', 'id="dArena" style="display:none"');

// Khối chọn: thu gọn, tìm tên, nút chọn chiêu
rep(I, "return '<div><h4>Bên '+s.toUpperCase()+'</h4>'+sel(", `return '<div><h4>Bên '+s.toUpperCase()+'</h4><div class="row"><label>Tìm tên</label><input type="search" class="grow" data-find="'+s+'" placeholder="Gõ tên hoặc mã…"></div>'+sel(`);
rep(I, "sel(s,'m1','Chiêu 1',list,c.m1)", `'<div class="row"><button class="btn sm" data-pick="pow" data-side="'+s+'">Chiêu POW cao nhất</button><button class="btn sm" data-pick="tank" data-side="'+s+'">Chiêu TANK cao nhất</button></div>'+sel(s,'m1','Chiêu 1',list,c.m1)`);
rep(I, `box.innerHTML='<h4>Đấu thật trong arena</h4><div class="grid2">'`, `box.innerHTML='<div class="row" style="justify-content:space-between"><h4 style="margin:0">Đấu thật trong arena</h4><button class="btn sm" data-a="fold">'+(C.fold?'Mở ▾':'Thu gọn ▴')+'</button></div><div data-a="body"'+(C.fold?' hidden':'')+'><div class="grid2">'`);
rep(I, `<div data-a="msg"></div><div data-a="frame"></div>';`, `<div data-a="msg"></div></div><div data-a="frame"></div>';`);
rep(I, "function build(c){", `function plain(t){return String(t).toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/đ/g,'d');}
  box.addEventListener('input',function(e){
    var s=e.target.dataset.find;if(!s)return;var q=plain(e.target.value);
    var hit=ids.filter(function(i){return plain(M.mons[i].ten+' '+i).indexOf(q)>=0;}),el=box.querySelector('select[data-s="'+s+'"][data-k="id"]');
    el.innerHTML=opts(hit.map(function(i){return [i,M.mons[i].ten+' ('+i+')'];}),C[s].id);
    if(hit.length&&hit.indexOf(C[s].id)<0)el.options[0].selected=false,el.selectedIndex=-1;
  });
  box.addEventListener('keydown',function(e){
    var s=e.target.dataset.find;if(!s||e.key!=='Enter')return;var el=box.querySelector('select[data-s="'+s+'"][data-k="id"]');
    if(el.options.length){C[s].id=el.options[0].value;draw();}
  });
  box.addEventListener('click',function(e){
    var t=e.target.closest('button');if(!t)return;
    if(t.dataset.a==='fold'){C.fold=!C.fold;box.querySelector('[data-a="body"]').hidden=C.fold;t.textContent=C.fold?'Mở ▾':'Thu gọn ▴';}
    else if(t.dataset.pick){var c=C[t.dataset.side],b=build(c);if(!b){box.querySelector('[data-a="msg"]').textContent='Level chưa đủ cho dạng này.';return;}
      var two=E.pickMoves(M,b.st,M.mons[c.id],b.lv,{},t.dataset.pick);c.m1=two[0];c.m2=two[1];draw();}
    else return;
    try{localStorage.setItem('mbl_duel2',JSON.stringify(C));}catch(x){}
  });
  function build(c){`);

// Màn đấu mới, không dùng giao diện Gallery / Mô phỏng
F['Runtime_js_duel.html'] = `<script>
(function(){
  var open=simOpen,tickSim=simTick,revive=simRevive,brain=simBrain,up=update;
  var C=null,A=null,Z=null,hud=null,speed=1,paused=false,done=false,t0=0,shown=0;
  function el(q){return hud.querySelector(q);}
  function esc2(t){return String(t).replace(/[&<>"]/g,function(c){return '&#'+c.charCodeAt(0)+';';});}
  function make(side,c,x){
    var sp=getSp(c.id),ab=simAbP(c.ab),as=(ab&&ab.stat)||{};
    var u=mkUnit(side,{ab:ab,name:sp.ten,type:sp.he,type2:sp.he2||'',hp:c.st.hp,atk:c.st.atk,def:c.st.def,satk:c.st.satk,sdef:c.st.sdef,spe:c.st.spe,crit:c.st.crit,grow:sp.grow,range:sp.range_basic,moves:c.moves,sp:sp},c.lv,{r:30});
    ['atk','def','satk','sdef','spe'].forEach(function(k){u[k]=c.st[k]*(1+(as[k]||0)/100);});
    u.crit=c.st.crit+(as.crit||0);u.maxhp=u.hp=Math.round(c.st.hp*(1+(as.hp||0)/100));
    u.stn=c.stn;u.duel=true;u.x=W*x;u.y=H*.58;u.face='side';u.flip=x>.5;return u;
  }
  simRevive=function(u){if(!u.duel)revive(u);};
  simBrain=function(u,dt,foes,mode){
    if(!u.duel)return brain(u,dt,foes,mode);
    tick(u,dt);if(!alive(u)||fearRun(u,dt))return;
    if(u.lock>0){u.lock-=dt;return;}
    u.state='idle';var en=nearest(u,foes);if(!en)return;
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
    if(!done&&(pa<=0||pz<=0||sec>180)){done=true;var r=el('.dr');r.hidden=false;
      r.querySelector('b').textContent=pa===pz?'Hòa':(pa>pz?'A thắng: '+A.name:'B thắng: '+Z.name);
      r.querySelector('p').textContent=Math.round(sec)+' giây · A còn '+Math.ceil(pa*100)+'% · B còn '+Math.ceil(pz*100)+'%';}
    if(!done&&performance.now()-shown<100)return;shown=performance.now();
    el('.dt').textContent=Math.floor(sec)+'s';
    [['.da',A],['.dz',Z]].forEach(function(p){
      var u=p[1],c=el(p[0]);
      c.querySelector('.hp i').style.width=Math.max(0,u.hp/u.maxhp*100)+'%';
      c.querySelector('small').textContent=Math.max(0,Math.ceil(u.hp))+' / '+u.maxhp+' HP';
      Array.prototype.forEach.call(c.querySelectorAll('.mv'),function(m,i){var cd=u.mcd[i]||0;m.querySelector('em').textContent=cd>0?cd.toFixed(1)+'s':'sẵn sàng';m.style.opacity=cd>0?.5:1;});
    });
  };
  function card(cls,u,label){
    var st={near:'Gần',snipe:'Tỉa',mage:'Phép'}[u.stn]||'';
    return '<div class="dc '+cls+'"><strong>'+label+' · '+esc2(u.name)+'</strong><span>Lv '+u.lv+' · '+esc2(u.type+(u.type2?'/'+u.type2:''))+' · '+st+'</span><div class="hp"><i></i></div><small></small>'+
      u.moves.filter(function(id){return MOVES[id];}).map(function(id){return '<div class="mv">'+esc2(MOVES[id].name)+' <em></em></div>';}).join('')+'</div>';
  }
  function start(){
    cancelAnimationFrame(raf);done=false;paused=false;
    B={fok:1,sim:1,duel:1,bg:null,pt:[],sfx:[],idx:-1,stage:simStageObj(),t:0,portrait:false,units:[],creeps:[],proj:[],fl:[],fx:[],flows:[],tls:[],wx:[],weather:null,wave:0,phase:'sim',restT:0,mark:null,over:false,endT:0,result:null,banner:'',bannerT:0,later:[]};
    $$('.view').forEach(function(v){v.hidden=true;});$('#tabs').hidden=true;$('#v-arena').hidden=false;$('#result').hidden=true;$('#prep').hidden=true;
    $('#v-arena .hud').style.display='none';$('#dock').style.display='none';
    var box=$('.arena');B.portrait=box.clientHeight>box.clientWidth*1.05;W=B.portrait?540:960;H=B.portrait?960:540;
    cv=$('#cv');ctx=cv.getContext('2d');var dpr=Math.min(2,window.devicePixelRatio||1);cv.width=W*dpr;cv.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
    SIM.always=false;SIM.auto=true;SIM.loop=false;SIM.amb=false;SIM.drag=null;BSPD=1;
    A=make('p',C.a,.25);Z=make('c',C.b,.75);B.units=[A];B.creeps=[Z];
    simAI=function(dt){B.units.concat(B.creeps).forEach(function(u){var foes=u.side==='p'?B.creeps:B.units;if(u.clone){tick(u,dt);if(alive(u))cloneAI(u,dt);}else simBrain(u,dt,foes,'both');});};
    if(hud)hud.remove();hud=document.createElement('div');hud.id='duel-hud';
    hud.innerHTML='<style>#duel-hud{position:fixed;inset:0;z-index:50;pointer-events:none;color:#fff;font-size:14px}#duel-hud button{pointer-events:auto;background:#1b2636;color:#fff;border:1px solid #5ad1ff;border-radius:8px;padding:8px 12px;cursor:pointer}#duel-hud button.on{background:#167f91}'+
      '#duel-hud .dc{position:absolute;top:8px;width:min(300px,44vw);background:#111b2be6;border:1px solid #34445a;border-radius:12px;padding:10px}#duel-hud .da{left:8px}#duel-hud .dz{right:8px;text-align:right}#duel-hud .dc strong,#duel-hud .dc span,#duel-hud .dc small{display:block}'+
      '#duel-hud .hp{height:12px;background:#0b0f17;border-radius:9px;overflow:hidden;margin:6px 0 2px}#duel-hud .hp i{display:block;height:100%;background:#43d47b}#duel-hud .dz .hp i{margin-left:auto;background:#f35e64}#duel-hud .mv{margin-top:4px}#duel-hud em{color:#ffc857;font-style:normal}'+
      '#duel-hud .db{position:absolute;bottom:10px;left:0;right:0;display:flex;gap:6px;justify-content:center;align-items:center;flex-wrap:wrap}#duel-hud .dr{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:#111b2bf2;border:1px solid #5ad1ff;border-radius:14px;padding:18px 26px;text-align:center}#duel-hud .dr b{font-size:22px}</style>'+
      card('da',A,'A')+card('dz',Z,'B')+'<div class="db"><span class="dt"></span><button data-sp="1" class="on">×1</button><button data-sp="2">×2</button><button data-sp="4">×4</button><button data-do="pause">Tạm dừng</button><button data-do="again">Đấu lại</button></div><div class="dr" hidden><b></b><p></p><button data-do="again">Đấu lại</button></div>';
    document.body.appendChild(hud);
    hud.onclick=function(e){var b=e.target.closest('button');if(!b)return;
      if(b.dataset.sp){speed=+b.dataset.sp;Array.prototype.forEach.call(hud.querySelectorAll('[data-sp]'),function(x){x.classList.toggle('on',x===b);});}
      else if(b.dataset.do==='pause'){paused=!paused;b.textContent=paused?'Tiếp tục':'Tạm dừng';}
      else start();};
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
for (const f in F) { fs.writeFileSync(f + '.bak-duel2', orig[f]); fs.writeFileSync(f, F[f]); }
console.log('Đã vá Engine.html, Index.html, Runtime_js_duel.html (sao lưu *.bak-duel2).');
