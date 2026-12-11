/* Minimon Rating: tham chiếu. Chạy được trên Node và trình duyệt. Khớp công thức trong mã game (nguồn ghi ở từng hàm). */
var KEYS=['hp','atk','def','satk','sdef','spe','crit'];
var DEF_CFG={startLv:5,evoBonus:.10,heri:{max:.27,gap:.05,w:20,floor:0},danPct:10,danPerStat:10,danTotal:20,
  lvBonus:{start:20,step:10,hpMul:10,mul:1},grow:null,      /* grow = {hp,off,spe} = Config GrowHp/GrowOff/GrowSpe; null = công thức cộng phẳng cũ */
  critMul:1.5,stab:.20,critTab0:0};
/* Items.gs levelBonusMax_: số điểm tối đa mỗi cấp; mỗi chỉ số tung 0..N => kỳ vọng N/2, phương sai ((N+1)^2-1)/12 */
function lvBonusMax(L,c){return L<=c.start?1:1+Math.floor((L-c.start-1)/c.step)+1}
function lvBonus(fromLv,toLv,c){var m=0,v=0,mx=0,k=(c.mul==null?1:c.mul);for(var L=fromLv+1;L<=toLv;L++){var N=lvBonusMax(L,c);m+=N/2;v+=((N+1)*(N+1)-1)/12;mx+=N}
  return {mean:m*k,sd:Math.sqrt(v)*k,max:mx*k}}                       /* đơn vị "điểm"; HP nhân hpMul */
/* Evolution.gs: evoHeri_, evoStat_ */
function evoHeri(ob,nb,lv,evoLev,h){if(!(nb>0)||!(ob>nb)||!(h.max>0))return 0;var s=h.max*Math.min(1,((ob-nb)/nb)/h.gap),t=Math.max(h.floor,Math.min(1,1-(lv-evoLev)/h.w));return s*t}
function danStep(base,pct){return base>0?Math.max(1,Math.ceil(base*pct/100-1e-9)):0}
/* chỉ số LƯU của 1 cá thể tại thời điểm vừa tạo (Inventory.gs addInstance_/ivApply_): IV +20% (crit +10 điểm) trên base loài */
function storedFresh(sp,iv){var s={};KEYS.forEach(function(k){var b=sp[k+'_base'];s[k]=iv.indexOf(k)>=0?(k==='crit'?b+10:b*1.2):b});return s}
/* Scaled (js_ui scaled0 / Rpgengine rpgScaled): chỉ số trận ở level lv từ chỉ số LƯU + grow của loài HIỆN TẠI */
function scaledAt(st,grow,lv,g){var L=lv-1;function up(v,c,k){return (g&&g[k]>0)?v*(1+grow*g[k]*L):v+grow*c*L}
  return {hp:Math.round(up(st.hp,10,'hp')),atk:up(st.atk,.6,'off'),def:up(st.def,.6,'off'),satk:up(st.satk,.6,'off'),sdef:up(st.sdef,.6,'off'),spe:up(st.spe,.2,'spe'),crit:st.crit}}
/* chain = [loài0, loài1, ...] (loài sau là tiến hóa của loài trước); evoDelay = số level trễ so với EvoLev cho mỗi lần tiến hóa
   dan = {hp:n,...} số viên theo chỉ số (tính theo loài HIỆN TẠI); mode: 'mean' | 'min' | 'max' | 'sd' cho điểm thưởng ngẫu nhiên */
function statsAt(chain,iv,dan,lv,evoDelay,cfg,mode){
  cfg=cfg||DEF_CFG;dan=dan||{};mode=mode||'mean';var c=cfg;
  var st=storedFresh(chain[0],iv),cur=0,lvNow=c.startLv,stages=[];
  function bonusAdd(from,to){var b=lvBonus(from,to,c.lvBonus),x=mode==='max'?b.max:mode==='min'?0:b.mean;
    ['hp','atk','def','satk','sdef','spe'].forEach(function(k){st[k]+=x*(k==='hp'?c.lvBonus.hpMul:1)});return b}
  while(cur<chain.length-1){
    var sp=chain[cur],nx=chain[cur+1],evoAt=Math.min(lv,sp.evoLev+(evoDelay||0));
    if(!(sp.evoLev>0)||evoAt<sp.evoLev||sp.evoLev>lv)break;
    bonusAdd(lvNow,evoAt);lvNow=evoAt;
    /* trừ đan loài cũ, nhân hệ số, cộng đan loài mới (Evolution.gs / js_evo evoNewStored) */
    var nd={};KEYS.forEach(function(k){var d=dan[k]||0,ob=sp[k+'_base'],nb=nx[k+'_base'];
      var v=(st[k]-d*danStep(ob,c.danPct))*(ob>0?Math.max(1,nb/ob):1)*(1+c.evoBonus)*(1+evoHeri(ob,nb,evoAt,sp.evoLev,c.heri))+d*danStep(nb,c.danPct);nd[k]=v});
    var critNew=nx.crit_base+(iv.indexOf('crit')>=0?10:0),critOld=st.crit-(dan.crit||0)*danStep(sp.crit_base,c.danPct);
    nd.crit=Math.max(critNew,critOld)+(dan.crit||0)*danStep(nx.crit_base,c.danPct);
    st=nd;stages.push({at:evoAt,to:nx.id});cur++;
  }
  var sp2=chain[cur];
  if(lv>lvNow)bonusAdd(lvNow,lv);
  /* đan của loài hiện tại nếu chưa tiến hóa lần nào: cộng phẳng */
  if(cur===0)KEYS.forEach(function(k){st[k]+=(dan[k]||0)*danStep(sp2[k+'_base'],c.danPct)});
  var out=scaledAt(st,sp2.grow,lv,c.grow);out.stored=st;out.species=sp2.id;out.stages=stages;return out;
}
/* Chỉ số chiến đấu phái sinh (js_battle calcDamage / cdScale / critChance) */
function derived(s,lv,opt){opt=opt||{};var c=DEF_CFG,wp=opt.physShare==null?.5:opt.physShare,
  cdScale=Math.min(1.6,Math.max(.6,50/Math.max(s.spe,10))),tempo=1/cdScale,                  /* nhịp đánh: hồi chiêu nhân cdScale */
  critP=Math.min(100,Math.max(0,s.crit))/100,critM=1+(c.critMul-1)*critP,
  lvF=.8+.05*lv,                                                                          /* hệ số level của người đánh */
  off=Math.pow(s.atk,wp)*Math.pow(s.satk,1-wp),                                             /* ATK^wp * SATK^(1-wp) */
  bulk=s.hp*Math.sqrt(s.def*s.sdef);                                                        /* HP * sqrt(DEF*SDEF) */
  var dps=off*tempo*critM*lvF,ehp=bulk;return {tempo:tempo,critM:critM,lvF:lvF,off:off,bulk:bulk,dps:dps,ehp:ehp,power:Math.sqrt(dps*ehp),moveSpd:Math.min(160,s.spe*2.2)}}
if(typeof module!=='undefined')module.exports={statsAt:statsAt,derived:derived,lvBonus:lvBonus,DEF_CFG:DEF_CFG,danStep:danStep,evoHeri:evoHeri,scaledAt:scaledAt,KEYS:KEYS};