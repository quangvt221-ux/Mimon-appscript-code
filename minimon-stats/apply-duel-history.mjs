// Chạy SAU apply-sync-duel.mjs, trong thư mục minimon-stats: node apply-duel-history.mjs
import fs from 'fs';
const out={};
const load=f=>out[f]??(out[f]=fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n'));
const sub=(f,a,b,from)=>{const s=load(f),i=s.indexOf(a,from?s.indexOf(from):0);if(i<0)throw new Error(f+': không thấy '+a);out[f]=s.slice(0,i)+b+s.slice(i+a.length)};
if(load('Mã.js').includes('function saveDuelLog'))throw new Error('Đã áp rồi.');

out['Mã.js']+=`
/* ---- Lịch sử test Đối đầu: trùng Key thì ghi đè ---- */
function rebuildDuelStats_(ss,data){
 var st={};(data||[]).forEach(function(r){[[3,'A',5,6,7],[8,'B',10,11,12]].forEach(function(s){
  var id=String(r[s[0]]||''),rar=String(r[1]||''),lv=Number(r[2]||0);if(!id)return;
  var key=[id,lv,r[s[2]]||'',r[s[3]]||'',r[s[4]]||''].join('|');
  var m=st[key]||(st[key]=[id,r[s[0]+1]||id,rar,lv,r[s[2]]||'',r[s[3]]||'',r[s[4]]||'',0,0,0,0,0]);
  m[7]++;if(r[13]==='Draw')m[10]++;else if(r[13]===s[1])m[8]++;else m[9]++;m[11]=Math.round(1000*m[8]/m[7])/10;
 });});
 var order={Legend:0,Ultra:1,Rare:2,Common:3},list=Object.keys(st).map(function(k){return st[k];}).sort(function(a,b){
  return (order[a[2]]==null?9:order[a[2]])-(order[b[2]]==null?9:order[b[2]])||b[3]-a[3]||b[11]-a[11]||b[8]-a[8]||b[7]-a[7];
 });
 var t=ss.getSheetByName('DuelStats')||ss.insertSheet('DuelStats');t.clearContents();
 list.unshift(['ID','Minimon','Rarity','Level','Move1','Move2','Style','Matches','Win','Loss','Draw','Winrate%']);
 t.getRange(1,1,list.length,12).setValues(list);
}
function deleteDuelHistory(kind,value){
 kind=String(kind||'').toLowerCase();value=String(value||'');
 if(!value||['minimon','move'].indexOf(kind)<0)throw new Error('Tham số Change không hợp lệ.');
 var lock=LockService.getScriptLock();lock.waitLock(20000);
 try{
  var ss=SpreadsheetApp.openById(SHEET_ID),sh=ss.getSheetByName('DuelHistory');
  if(!sh||sh.getLastRow()<2)return {deleted:0};
  var rows=sh.getDataRange().getValues(),head=rows.shift(),keep=[head],deleted=0;
  rows.forEach(function(r){var hit=kind==='minimon'?(String(r[3])===value||String(r[8])===value):
   (String(r[5])===value||String(r[6])===value||String(r[10])===value||String(r[11])===value);
   if(hit)deleted++;else keep.push(r);
  });
  sh.clearContents();sh.getRange(1,1,keep.length,head.length).setValues(keep);rebuildDuelStats_(ss,keep.slice(1));
  return {deleted:deleted,kind:kind,value:value};
 }finally{lock.releaseLock();}
}
function saveDuelLog(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 50) return 0;
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var ss = SpreadsheetApp.openById(SHEET_ID), sh = ss.getSheetByName('DuelHistory') || ss.insertSheet('DuelHistory');
    var head = 'Key,Rarity,Level,A_ID,A_Name,A_Move1,A_Move2,A_Style,B_ID,B_Name,B_Move1,B_Move2,B_Style,Winner,A_HP%,B_HP%,Seconds,Source,Time'.split(',');
    sh.getRange(1, 1, 1, head.length).setValues([head]);
    var data = sh.getDataRange().getValues().slice(1).map(function (r) { return r.slice(0, head.length); }), at = {};
    data.forEach(function (r, i) { at[r[0]] = i; });
    rows.forEach(function (r) {
      var v = head.slice(0, -1).map(function (h, i) { var x = r[i]; if (typeof x === 'number') return x; x = String(x == null ? '' : x).slice(0, 120); return /^[=+\\-@]/.test(x) ? "'" + x : x; });
      v.push(new Date());
      if (at[v[0]] === undefined) { at[v[0]] = data.length; data.push(v); } else data[at[v[0]]] = v;
    });
    if (sh.getMaxRows() < data.length + 1) sh.insertRowsAfter(sh.getMaxRows(), data.length + 1 - sh.getMaxRows());
    sh.getRange(2, 1, data.length, head.length).setValues(data);
    rebuildDuelStats_(ss, data);
    return rows.length;
  } finally { lock.releaseLock(); }
}
`;

const A='Runtime_js_action.html';
sub(A,'style:styleOf(u.range),dmgSeen',"style:({near:'atk',snipe:'run',mage:'spell'})[u.stn]||styleOf(u.range),dmgSeen");
sub(A,'function labStop(){',`function labSim(){cancelAnimationFrame(raf);var s=playSfx,k=0;playSfx=function(){};try{while(!B.over&&k++<6000)update(1/30)}finally{playSfx=s}}
  function labStop(){`);
sub(A,'labStop:labStop,','labStop:labStop,labSim:labSim,');

const D='Runtime_js_duel.html';
sub(D,'tick:function(){simTick()}','tick:function(){simTick();labSave()}');
sub(D,'simTick=function(){',`var queue=[],batching=false;
  function row(source){
    var a=[C.a,A],b=[C.b,Z],key=function(s){return [s[0].id,s[0].moves[0],s[0].moves[1],s[0].stn].join('|')};
    if(key(b)<key(a)){var t=a;a=b;b=t;}
    var pa=Math.max(0,a[1].hp/a[1].maxhp),pb=Math.max(0,b[1].hp/b[1].maxhp),side=function(s){return [s[0].id,s[0].nm,s[0].moves[0],s[0].moves[1],s[0].stn]};
    return [key(a)+' vs '+key(b),C.a.rar||'',C.a.lv].concat(side(a),side(b),[pa>pb?'A':pb>pa?'B':'Draw',Math.round(pa*100),Math.round(pb*100),Math.round(B.t),source]);
  }
  function send(rows,say){google.script.run.withFailureHandler(function(e){toast('Không ghi được lịch sử: '+e.message);}).withSuccessHandler(say||function(){}).saveDuelLog(rows);}
  function labSave(){if(batching||!B.over||B.saved)return;B.saved=1;send([row('manual')]);}
  function labBatch(d){
    if(batching)return;batching=true;var rows=[],done=0,total=0,levels=d.levels||[4,3,2,1],roster=d.roster||[],rarity=d.rarity||'';
    levels.forEach(function(lv){var n=roster.filter(function(x){return x.level===lv;}).length;total+=Math.max(0,n-1);});
    function flush(final){if(rows.length){send(rows);rows=[];}toast('Tự đấu '+rarity+': '+done+'/'+total+(final?' · hoàn tất':''));}
    function runLevel(li){
      if(li>=levels.length){flush(true);batching=false;return;}
      var pool=roster.filter(function(x){return x.level===levels[li];}).slice();if(pool.length<2){runLevel(li+1);return;}
      var champion=pool.shift();function next(){
        if(!pool.length){runLevel(li+1);return;}var challenger=pool.shift();
        try{C={a:champion,b:challenger};start();AC.labSim();var result=row('auto');if(result[13]!=='Draw'){var winnerId=result[13]==='A'?result[3]:result[8];champion=String(winnerId)===String(C.a.id)?C.a:C.b;}rows.push(result);done++;if(rows.length>=10)flush(false);}
        catch(e){console.error('[Duel tournament]',e);done++;}setTimeout(next,20);
      }next();
    }runLevel(0);
  }
  simTick=function(){`);
sub(D,"if(d.type==='MBL_DUEL_RELOAD_IMG')","if(d.type==='MBL_DUEL_BATCH'){labBatch(d);return;}\n    if(d.type==='MBL_DUEL_RELOAD_IMG')");

const I='Index.html';
sub(I,".mbl-combo-item:hover,.mbl-combo-item.sel{background:var(--accent-bg);color:var(--accent)}",".mbl-combo-item:hover,.mbl-combo-item.sel{background:var(--accent-bg);color:var(--accent)}\n.mbl-combo-list{max-height:min(420px,62vh);padding:5px;display:none;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}\n.mbl-combo.open .mbl-combo-list{display:grid}\n.mbl-combo-item.mbl-mon-choice{display:flex;align-items:center;gap:8px;min-width:0;padding:7px;border:1px solid var(--line2);border-radius:8px;background:var(--panel2);font-size:12px}\n.mbl-combo-item.mbl-mon-choice:hover,.mbl-combo-item.mbl-mon-choice.sel{border-color:var(--accent);background:var(--accent-bg);color:var(--text)}\n.mbl-choice-avatar{width:48px;height:48px;border-radius:9px;flex:0 0 48px;object-fit:contain;background:var(--panel);border:1px solid var(--line2)}\n.mbl-choice-info{display:flex;flex-direction:column;min-width:0;line-height:1.3;overflow:hidden}\n.mbl-choice-info b,.mbl-choice-info small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.mbl-choice-info b{font-size:12px}.mbl-choice-info small{font-size:10px;color:var(--mute)}\n.mbl-choice-check{margin-left:auto;color:var(--accent);font-weight:800}\n@media(max-width:520px){.mbl-combo-list{grid-template-columns:1fr;max-height:55vh}.mbl-choice-avatar{width:44px;height:44px;flex-basis:44px}}");
sub(I,`return '<div class="mbl-combo-item'+(i===C[s].id?' sel':'')+'" data-combo-pick="'+s+'" data-id="'+esc(i)+'">'+esc(M.mons[i].ten+' ('+i+')')+'</div>';`,`var m=M.mons[i],rar=m.rarity||'Common',types=(m.types||[]).slice(0,2).join(' · ');
      return '<div class="mbl-combo-item mbl-mon-choice'+(i===C[s].id?' sel':'')+'" data-combo-pick="'+s+'" data-id="'+esc(i)+'">'+iconHTML(m,'mbl-choice-avatar')+
        '<span class="mbl-choice-info"><b>'+esc(m.ten||i)+'</b><small>'+esc(i)+' · '+esc(rar)+'</small><small>'+esc(types)+'</small></span>'+
        (i===C[s].id?'<span class="mbl-choice-check">✓</span>':'')+'</div>';`,'function mblDuelPanel');
sub(I,`}).join(''):'<div class="mbl-combo-item">Không tìm thấy</div>';
  }`,`}).join(''):'<div class="mbl-combo-item">Không tìm thấy Minimon</div>';
    paintIcons(el);
  }`,'function mblDuelPanel');
sub(I,".mbl-combo-item:hover,.mbl-combo-item.sel{background:var(--accent-bg);color:var(--accent)}",".mbl-combo-item:hover,.mbl-combo-item.sel{background:var(--accent-bg);color:var(--accent)}\n.mbl-combo-list{max-height:min(420px,62vh);padding:5px;display:none;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}\n.mbl-combo.open .mbl-combo-list{display:grid}\n.mbl-combo-item.mbl-mon-choice{display:flex;align-items:center;gap:8px;min-width:0;padding:7px;border:1px solid var(--line2);border-radius:8px;background:var(--panel2);font-size:12px}\n.mbl-combo-item.mbl-mon-choice:hover,.mbl-combo-item.mbl-mon-choice.sel{border-color:var(--accent);background:var(--accent-bg);color:var(--text)}\n.mbl-choice-avatar{width:48px;height:48px;border-radius:9px;flex:0 0 48px;object-fit:contain;background:var(--panel);border:1px solid var(--line2)}\n.mbl-choice-info{display:flex;flex-direction:column;min-width:0;line-height:1.3;overflow:hidden}\n.mbl-choice-info b,.mbl-choice-info small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.mbl-choice-info b{font-size:12px}.mbl-choice-info small{font-size:10px;color:var(--mute)}\n.mbl-choice-check{margin-left:auto;color:var(--accent);font-weight:800}\n@media(max-width:520px){.mbl-combo-list{grid-template-columns:1fr;max-height:55vh}.mbl-choice-avatar{width:44px;height:44px;flex-basis:44px}}");


sub(I,`    el.innerHTML=hit.length?hit.map(function(i){
      return '<div class="mbl-combo-item'+(i===C[s].id?' sel':'')+'" data-combo-pick="'+s+'" data-id="'+esc(i)+'">'+esc(M.mons[i].ten+' ('+i+')')+'</div>';
    }).join(''):'<div class="mbl-combo-item">Không tìm thấy</div>';
  }`,`    el.innerHTML=hit.length?hit.map(function(i){
      var m=M.mons[i],rar=m.rarity||'Common',types=(m.types||[]).slice(0,2).join(' · ');
      return '<div class="mbl-combo-item mbl-mon-choice'+(i===C[s].id?' sel':'')+'" data-combo-pick="'+s+'" data-id="'+esc(i)+'">'+
        iconHTML(m,'mbl-choice-avatar')+
        '<span class="mbl-choice-info"><b>'+esc(m.ten||i)+'</b><small>'+esc(i)+' · '+esc(rar)+'</small><small>'+esc(types)+'</small></span>'+
        (i===C[s].id?'<span class="mbl-choice-check">✓</span>':'')+
      '</div>';
    }).join(''):'<div class="mbl-combo-item">Không tìm thấy Minimon</div>';
    paintIcons(el);
  }`,'function mblDuelPanel');

sub(I,'return {id:c.id,lv:P.lv,moves:','return {id:c.id,nm:M.mons[c.id].ten,rar:M.mons[c.id].rarity,lv:P.lv,moves:','function mblDuelPanel');
sub(I,'✓ Cập nhật cài đặt</button>\'+','✓ Cập nhật cài đặt</button>\'+\n      \'<button type="button" class="btn sm" data-a="auto">▶ Tự đấu 100 trận cùng độ hiếm</button>\'+');
sub(I,"var t=e.target.closest('button');if(!t)return;",`var t=e.target.closest('button');if(!t)return;
    if(t.dataset.a==='auto'){runBatch();return;}`,'function mblDuelPanel');
sub(I,`<div class="dan" data-dan-box="'+s+'" style="'+(danOpen?'':'display:none')+'">`,`<div class="duel-cfg-row" style="justify-content:flex-end">'+
        '<button type="button" class="btn sm" data-change="minimon" data-side="'+s+'">Change Minimon</button>'+
        '<button type="button" class="btn sm" data-change="move1" data-side="'+s+'">Change Move 1</button>'+
        '<button type="button" class="btn sm" data-change="move2" data-side="'+s+'">Change Move 2</button>'+
      '</div>'+
      '<div class="dan" data-dan-box="'+s+'" style="'+(danOpen?'':'display:none')+'">`,'function mblDuelPanel');
sub(I,"    var t=e.target.closest('button');if(!t)return;",`var change=e.target.closest('[data-change]');
    if(change){
      var side=change.dataset.side,kind=change.dataset.change,value=kind==='minimon'?C[side].id:kind==='move1'?C[side].m1:C[side].m2;
      if(!value||!confirm('Change '+(kind==='minimon'?'Minimon ':'Move ')+value+'? Toàn bộ lịch sử liên quan sẽ bị xóa.'))return;
      google.script.run.withSuccessHandler(function(r){box.querySelector('[data-a="msg"]').textContent='Đã xóa '+(r.deleted||0)+' trận liên quan. Cần kiểm thử lại.';})
      .withFailureHandler(function(err){box.querySelector('[data-a="msg"]').textContent='Change lỗi: '+(err&&err.message||err);})
      .deleteDuelHistory(kind==='minimon'?'minimon':'move',value);return;
    }
    var t=e.target.closest('button');if(!t)return;`,'function mblDuelPanel');
sub(I,'  function startOrUpdate(){',`  function runBatch(){
    var msg=box.querySelector('[data-a="msg"]'),fr=box.querySelector('[data-a="frame"] iframe');
    if(!fr){msg.textContent='Bấm "Cập nhật cài đặt" để mở sân trước.';return;}
    var rar=M.mons[C.a.id].rarity,eligible=ids.filter(function(i){return M.mons[i].rarity===rar;});
    function shuffle(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)),t=a[i];a[i]=a[j];a[j]=t;}return a;}
    function pick(id){
      var c={id:id,lv:4},mv=pool(c);if(!mv.length)return null;
      c.m1=mv[Math.floor(Math.random()*mv.length)];var rest=mv.filter(function(x){return x!==c.m1;});
      c.m2=rest.length?rest[Math.floor(Math.random()*rest.length)]:c.m1;c.stn=['near','snipe','mage'][Math.floor(Math.random()*3)];
      return c;
    }
    function config(choice,level){var x=build(Object.assign({},choice,{lv:level}));return x?Object.assign({level:level},x):null;}
    var selected=shuffle(eligible).slice(0,100).map(pick).filter(Boolean),roster=[];
    [4,3,2,1].forEach(function(level){selected.forEach(function(choice){var x=config(choice,level);if(x)roster.push(x);});});
    if(!roster.length){msg.textContent='Không tìm thấy cấu hình Minimon hợp lệ.';return;}
    var d={type:'MBL_DUEL_BATCH',rarity:rar,levels:[4,3,2,1],roster:roster};
    if(fr.contentWindow)fr.contentWindow.postMessage(d,'*');if(duelCh)duelCh.postMessage(d);
    msg.textContent='Đang xếp hạng '+rar+': '+selected.length+' Minimon, cấp 4 → 1. Nhà vô địch tiếp tục đấu.';
  }
  function startOrUpdate(){`,'function mblDuelPanel');

for(const [f,t] of Object.entries(out)){if(!fs.existsSync(f+'.bak-history'))fs.copyFileSync(f,f+'.bak-history');fs.writeFileSync(f,t)}
console.log('Đã áp lịch sử Đối đầu. Bản cũ: *.bak-history');