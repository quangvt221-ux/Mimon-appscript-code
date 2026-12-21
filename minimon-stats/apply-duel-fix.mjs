// Chạy trong minimon-stats (sau apply-embed-fix.mjs): node apply-duel-fix.mjs
import fs from 'node:fs';
const fail = (m) => { console.error('KHÔNG GHI GÌ: ' + m); process.exit(1); };
let ix = fs.readFileSync('Index.html', 'utf8'), rt = fs.readFileSync('RuntimeLab.html', 'utf8');
if (ix.includes('function mblDuelPanel(')) { console.log('Đã vá rồi.'); process.exit(0); }
const orig = { 'Index.html': ix, 'RuntimeLab.html': rt };
const once = (s, find) => s.split(find).length === 2 || fail('không khớp đúng 1 chỗ: ' + find);
if (!ix.includes('function mblArena(')) fail('chưa chạy apply-embed-fix.mjs');

const RUNTIME = `<script>
(function(){
  var D=null,mkA=simMkMe,mkB=simMkEnemy,brain=simBrain,revive=simRevive,tickSim=simTick,open=simOpen;
  function setup(u,c){
    var as=(u.ab&&u.ab.stat)||{};
    ['atk','def','satk','sdef','spe','crit'].forEach(function(k){u[k]=k==='crit'?c.st[k]+(as[k]||0):c.st[k]*(1+(as[k]||0)/100);});
    u.lv=c.lv;u.maxhp=u.hp=Math.round(c.st.hp*(1+(as.hp||0)/100));u.moves=c.moves;u.mcd=[0,0];u.stn=c.stn;u.duel=true;return u;
  }
  simMkMe=function(){var u=mkA();if(D){u=setup(u,D.a);D.ua=u;D.done=false;}return u;};
  simMkEnemy=function(k){var u=mkB(k);if(D){u=setup(u,D.b);D.ub=u;}return u;};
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
  function banner(text){
    var old=document.getElementById('mbl-end');if(old)old.remove();if(!text)return;
    var d=document.createElement('div');d.id='mbl-end';d.style.cssText='position:fixed;left:50%;top:40%;transform:translate(-50%,-50%);z-index:60;background:#111b2be8;border:1px solid #5ad1ff;border-radius:14px;padding:18px 26px;text-align:center;color:#fff;font-size:20px';
    d.textContent=text;var b=document.createElement('button');b.className='btn pri';b.textContent='Đấu lại';b.style.cssText='display:block;margin:12px auto 0';b.onclick=run;d.appendChild(b);document.body.appendChild(d);
  }
  function run(){
    banner('');SIM.auto=true;SIM.loop=false;SIM.mode='die';SIM.nd=1;SIM.na=0;SIM.pos={};simPlay();
    if(D.wx){if(wxRules()[D.wx])weatherStart(B.units[0],{wx:D.wx,time:999});else weatherSet(D.wx,{dur:999,i:1});}
  }
  simTick=function(dt){
    tickSim(dt);
    if(!D||D.done||!D.ua||!D.ub||(D.ua.hp>0&&D.ub.hp>0))return;
    D.done=true;var a=D.ua.hp>0,b=D.ub.hp>0,w=a?D.ua:D.ub;
    banner(a||b?(a?'A':'B')+' thắng: '+w.name+' (còn '+Math.ceil(w.hp/w.maxhp*100)+'% máu, '+Math.round(B.t-B.simT0)+' giây)':'Hòa: cả hai cùng gục');
  };
  simOpen=function(){
    var c=null;try{c=JSON.parse((window.MBL_PARAMS||{}).duel||'null');}catch(e){}
    if(c){SIM.a=c.a.id;SIM.d=c.b.id;SIM.mv=c.a.moves[0];SIM.abA=c.a.ab;SIM.abD=c.b.ab;}
    open();if(c&&B){D=c;run();}
  };
})();
</script>
`;

const LABJS = `/* ---- Đối đầu: hai Minimon độc lập trong arena ---- */
function mblDuelPanel(root){
  var M=S.M,ids=Object.keys(M.mons),C={};try{C=JSON.parse(localStorage.getItem('mbl_duel2')||'{}');}catch(e){}
  C.a=C.a||{id:ids[0],lv:S.P.lv};C.b=C.b||{id:ids[1]||ids[0],lv:S.P.lv};
  var box=document.createElement('div');box.className='panel';root.insertBefore(box,root.firstChild);
  function opts(list,val){return list.map(function(o){return '<option value="'+esc(o[0])+'"'+(o[0]===val?' selected':'')+'>'+esc(o[1])+'</option>';}).join('');}
  function sel(s,k,label,list,val){return '<div class="row"><label>'+label+'</label><select class="grow" data-s="'+s+'" data-k="'+k+'">'+opts(list,val)+'</select></div>';}
  function pool(c){var m=M.mons[c.id],out=[];((S.data.movePool||{})[c.id]||[]).concat([m.move1,m.move2]).forEach(function(i){if(M.moves[i]&&i!=='MV000'&&out.indexOf(i)<0)out.push(i);});return out;}
  function side(s){
    var c=C[s];if(!M.mons[c.id])c.id=ids[0];
    var mv=pool(c),list=mv.map(function(i){var m=S.data.moves[i]||{};return [i,m.ten||m.name||i];}),iv=[['','—']].concat(E.KEYS.map(function(k){return [k,k.toUpperCase()];}));
    if(mv.indexOf(c.m1)<0)c.m1=mv[0];if(mv.indexOf(c.m2)<0)c.m2=mv[1]||mv[0];
    return '<div><h4>Bên '+s.toUpperCase()+'</h4>'+sel(s,'id','Minimon',ids.map(function(i){return [i,M.mons[i].ten+' ('+i+')'];}),c.id)+
      '<div class="row"><label>Level</label><input type="number" min="1" max="'+S.data.maxLevel+'" data-s="'+s+'" data-k="lv" value="'+c.lv+'"></div>'+
      sel(s,'m1','Chiêu 1',list,c.m1)+sel(s,'m2','Chiêu 2',list,c.m2)+
      sel(s,'ab','Ability',[['','Không']].concat(M.abilities.map(function(a){return [a.id,a.ten||a.id];})),c.ab||'')+
      sel(s,'iv1','IV 1',iv,c.iv1||'')+sel(s,'iv2','IV 2',iv,c.iv2||'')+
      '<div class="row"><label>Đan</label><span class="grow">'+E.KEYS.map(function(k){return '<label class="hint">'+k.toUpperCase()+' <input type="number" min="0" style="width:64px" data-s="'+s+'" data-k="dan_'+k+'" value="'+(c['dan_'+k]||0)+'"></label> ';}).join('')+'</span></div>'+
      sel(s,'stn','Phong cách',[['near','Gần'],['snipe','Tỉa'],['mage','Phép']],c.stn||'near')+'</div>';
  }
  function draw(){
    var wx=[['','Không']].concat((S.data.weather||[]).map(function(w){return [w.code,w.name||w.code];}));
    box.innerHTML='<h4>Đấu thật trong arena</h4><div class="grid2">'+side('a')+side('b')+'</div>'+sel('x','wx','Thời tiết',wx,C.wx||'')+'<button class="btn pri" data-a="go">⚔ Bắt đầu đấu</button><div data-a="msg"></div><div data-a="frame"></div>';
  }
  function build(c){
    var path=M.paths.filter(function(p){return p.ids[p.ids.length-1]===c.id;})[0];if(!path)return null;
    var P=Pm(S.P),dan={};E.KEYS.forEach(function(k){dan[k]=+c['dan_'+k]||0;});
    P.lv=clamp(+c.lv||1,S.P.start,S.data.maxLevel);P.ivMode='pick';P.iv=[c.iv1,c.iv2].filter(Boolean);P.dan=dan;P.ab='-';P.hold='';
    var r=E.statsForPath(M,path,P);if(!r)return null;
    var st={};E.KEYS.forEach(function(k){st[k]=Math.round(r.final[k]*10)/10;});
    return {id:c.id,lv:P.lv,moves:[c.m1,c.m2===c.m1?'':c.m2],ab:c.ab||'',stn:c.stn||'near',st:st};
  }
  box.addEventListener('change',function(e){
    var s=e.target.dataset.s,k=e.target.dataset.k;if(!k)return;
    if(s==='x')C.wx=e.target.value;else C[s][k]=e.target.value;
    try{localStorage.setItem('mbl_duel2',JSON.stringify(C));}catch(x){}
    if(k==='id')draw();
  });
  box.addEventListener('click',function(e){
    if(!e.target.closest('[data-a="go"]'))return;
    var msg=box.querySelector('[data-a="msg"]'),a=build(C.a),b=build(C.b);
    if(!a||!b||!a.moves[0]||!b.moves[0]){msg.textContent='Bên '+(!a||!a.moves[0]?'A':'B')+': level chưa đủ để có dạng này, hoặc chưa có chiêu.';return;}
    msg.textContent='Đang mở arena…';
    mblScriptUrl(function(base){
      if(!base){msg.textContent='Chưa lấy được địa chỉ web app. Hãy mở app bằng link đã triển khai.';return;}
      msg.textContent='';mblArena(box.querySelector('[data-a="frame"]'),mblRunUrl(base,'cast='+encodeURIComponent(a.id)+'&target='+encodeURIComponent(b.id)+'&duel='+encodeURIComponent(JSON.stringify({a:a,b:b,wx:C.wx||''}))));
    });
  });
  draw();
}
`;

once(ix, 'function viewDuel(v)');
ix = ix.replace('function viewDuel(v)', () => LABJS + 'function viewDuel(v){viewDuelBase(v);mblDuelPanel(v);}\nfunction viewDuelBase(v)');
// Sân trên trang dự đoán trở về dạng tĩnh, bấm mới mở mô phỏng
ix = ix.split('LAB.duelArena!==false').join('LAB.duelArena===true')
  .split("LAB.duelArena===false?\\'⚔ Arena thật").join("LAB.duelArena!==true?\\'⚔ Arena thật")
  .split("LAB.duelArena===false?'⚔ Arena thật").join("LAB.duelArena!==true?'⚔ Arena thật")
  .split('LAB.duelArena=LAB.duelArena===false;').join('LAB.duelArena=!LAB.duelArena;');
const mark = /<script>\r?\nwindow\.MBL_RUNTIME_EXTERNAL_BOOT/;
if (!mark.test(rt)) fail('RuntimeLab.html không có mốc MBL_RUNTIME_EXTERNAL_BOOT');
rt = rt.replace(mark, (m) => "<?!= include('Runtime_js_duel'); ?>\n" + m);
for (const [f, s] of [['Index.html', ix], ['RuntimeLab.html', rt]]) { fs.writeFileSync(f + '.bak-duel', orig[f]); fs.writeFileSync(f, s); }
fs.writeFileSync('Runtime_js_duel.html', RUNTIME);
console.log('Đã vá Index.html, RuntimeLab.html và tạo Runtime_js_duel.html.');
