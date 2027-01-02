// Chạy SAU apply-sync-duel.mjs, trong thư mục minimon-stats: node apply-duel-history.mjs
import fs from 'fs';
const out={};
const load=f=>out[f]??(out[f]=fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n'));
const sub=(f,a,b,from)=>{const s=load(f),i=s.indexOf(a,from?s.indexOf(from):0);if(i<0)throw new Error(f+': không thấy '+a);out[f]=s.slice(0,i)+b+s.slice(i+a.length)};
if(load('Mã.js').includes('function saveDuelLog'))throw new Error('Đã áp rồi.');

out['Mã.js']+=`
/* ---- Lịch sử test Đối đầu: trùng Key thì ghi đè ---- */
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
    var st = {};
    data.forEach(function (r) {
      [[3, 'A'], [8, 'B']].forEach(function (s) {
        var m = st[r[s[0]]] || (st[r[s[0]]] = [r[s[0]], r[s[0] + 1], r[1], 0, 0, 0, 0, 0]);
        m[3]++; m[r[13] === 'Draw' ? 6 : r[13] === s[1] ? 4 : 5]++; m[7] = Math.round(1000 * m[4] / m[3]) / 10;
      });
    });
    var list = Object.keys(st).map(function (k) { return st[k]; }).sort(function (a, b) { return b[7] - a[7]; });
    var t = ss.getSheetByName('DuelStats') || ss.insertSheet('DuelStats');
    t.clearContents();
    list.unshift(['ID', 'Minimon', 'Rarity', 'Matches', 'Win', 'Loss', 'Draw', 'Winrate%']);
    t.getRange(1, 1, list.length, 8).setValues(list);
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
    if(batching)return;batching=true;queue=d.list.slice();var rows=[],n=0,total=queue.length;
    (function next(){
      try{C=queue.shift();start();AC.labSim();rows.push(row('auto'));n++;}catch(e){console.error(e);}
      if(rows.length>=10||!queue.length){if(rows.length)send(rows);rows=[];toast('Tự đấu: '+n+'/'+total);}
      if(queue.length)setTimeout(next,30);else batching=false;
    })();
  }
  simTick=function(){`);
sub(D,"if(d.type==='MBL_DUEL_RELOAD_IMG')","if(d.type==='MBL_DUEL_BATCH'){labBatch(d);return;}\n    if(d.type==='MBL_DUEL_RELOAD_IMG')");

const I='Index.html';
sub(I,'return {id:c.id,lv:P.lv,moves:','return {id:c.id,nm:M.mons[c.id].ten,rar:M.mons[c.id].rarity,lv:P.lv,moves:','function mblDuelPanel');
sub(I,'✓ Cập nhật cài đặt</button>\'+','✓ Cập nhật cài đặt</button>\'+\n      \'<button type="button" class="btn sm" data-a="auto">▶ Tự đấu 100 trận cùng độ hiếm</button>\'+');
sub(I,"var t=e.target.closest('button');if(!t)return;",`var t=e.target.closest('button');if(!t)return;
    if(t.dataset.a==='auto'){runBatch();return;}`,'function mblDuelPanel');
sub(I,'  function startOrUpdate(){',`  function runBatch(){
    var msg=box.querySelector('[data-a="msg"]'),fr=box.querySelector('[data-a="frame"] iframe');
    if(!fr){msg.textContent='Bấm "Cập nhật cài đặt" để mở sân trước.';return;}
    var rar=M.mons[C.a.id].rarity,lv=C.a.lv,same=ids.filter(function(i){return M.mons[i].rarity===rar;}),list=[];
    function any(a){return a[Math.floor(Math.random()*a.length)];}
    function pick(id){var c={id:id,lv:lv},mv=pool(c);c.m1=any(mv);c.m2=any(mv.filter(function(x){return x!==c.m1;}))||'';c.stn=any(['near','snipe','mage']);return c.m1&&build(c);}
    for(var k=0;list.length<100&&k<1000&&same.length>1;k++){var x=any(same),y=any(same);if(x===y)continue;var a=pick(x),b=pick(y);if(a&&b)list.push({a:a,b:b,wx:''});}
    if(!list.length){msg.textContent='Không đủ Minimon cùng độ hiếm.';return;}
    var d={type:'MBL_DUEL_BATCH',list:list};
    if(fr.contentWindow)fr.contentWindow.postMessage(d,'*');if(duelCh)duelCh.postMessage(d);
    msg.textContent='Đang tự đấu '+list.length+' trận '+rar+' Lv'+lv+'. Giữ tab mở.';
  }
  function startOrUpdate(){`,'function mblDuelPanel');

for(const [f,t] of Object.entries(out)){if(!fs.existsSync(f+'.bak-history'))fs.copyFileSync(f,f+'.bak-history');fs.writeFileSync(f,t)}
console.log('Đã áp lịch sử Đối đầu. Bản cũ: *.bak-history');