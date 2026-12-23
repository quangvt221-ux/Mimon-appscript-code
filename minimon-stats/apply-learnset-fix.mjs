// Sửa theo project_knowledge/05_MOVE_LEARNING.md. Chạy sau apply-movepool-fix.mjs: node apply-learnset-fix.mjs
import fs from 'node:fs';
const fail = (m) => { console.error('KHÔNG GHI GÌ: ' + m); process.exit(1); };
const raw = {}, F = {}, crlf = {};
for (const f of ['Mã.js', 'Engine.html', 'Index.html']) { raw[f] = fs.readFileSync(f, 'utf8'); crlf[f] = raw[f].includes('\r\n'); F[f] = raw[f].replace(/\r\n/g, '\n'); }
if (F['Engine.html'].includes('function learnable(')) { console.log('Đã vá rồi.'); process.exit(0); }
if (!F['Engine.html'].includes('function learnIds(')) fail('chưa chạy apply-movepool-fix.mjs');
const rep = (f, find, to) => { if (F[f].split(find).length !== 2) fail(f + ' không khớp đúng 1 chỗ: ' + find.slice(0, 80)); F[f] = F[f].replace(find, () => to); };

/* Mã.js: đọc cả ô số (khóa level), hasMovesheet; bỏ cache cũ */
const M = 'Mã.js';
rep(M, "var CACHE_KEY = 'mbl_data_v3';", "var CACHE_KEY = 'mbl_data_v4';");
rep(M, '  var movePool = {};', '  var movePool = {}, moveLearnLevels = {}, hasMovesheet = false;');
rep(M, 'var mvGrid = ms.getRange(1, 1, ms.getLastRow(), ms.getLastColumn()).getValues();', 'hasMovesheet = true;\n    var mvGrid = ms.getRange(1, 1, ms.getLastRow(), ms.getLastColumn()).getValues();');
rep(M, "if (String(mvGrid[mr][mc]).trim().toLowerCase() !== 'x') continue;", "var mark = String(mvGrid[mr][mc] == null ? '' : mvGrid[mr][mc]).trim().toLowerCase();\n        if (mark !== 'x' && !/^[1-9][0-9]*$/.test(mark)) continue;   // b/y xử lý riêng; chỉ x hoặc số nguyên dương là chiêu học được");
rep(M, 'var moveId = str_(mvGrid[mr][1]);', "var moveId = str_(mvGrid[mr][1]);\n        if (moveId && mark !== 'x') (moveLearnLevels[monId] || (moveLearnLevels[monId] = {}))[moveId] = Number(mark);");
rep(M, 'mons: mons, moves: moves, movePool: movePool, evo: evo,', 'mons: mons, moves: moves, movePool: movePool, moveLearnLevels: moveLearnLevels, hasMovesheet: hasMovesheet, evo: evo,');

/* Engine: b (chiêu cơ bản) + y (cơ bản của tiến hóa trước) miễn phí; x không khóa; số N cần level >= N; không có Movesheet thì dùng Move.LvR */
const E = 'Engine.html', s = F[E];
const a = s.indexOf('function learnIds(M, mon) {'), b = s.indexOf('function bestMoves(');
if (a < 0 || b < a) fail('không tìm thấy learnIds/bestMoves');
F[E] = s.slice(0, a) + `function learnable(M, mon, lv) {
    var out = [], seen = {};
    function add(id, src, need) { if (!id || id === 'MV000' || !M.moves[id] || seen[id]) return; seen[id] = 1; out.push({ id: id, src: src, need: need || 0, ok: !need || lv >= need }); }
    add(mon.move1, 'b'); add(mon.move2, 'b');
    (M.paths || []).forEach(function (p) {
      var i = p.ids.indexOf(mon.id);
      if (i > 0) p.ids.slice(0, i).forEach(function (aid) { var an = M.mons[aid]; if (an) { add(an.move1, 'y'); add(an.move2, 'y'); } });
    });
    var lvls = (M.learnLv || {})[mon.id] || {};
    (M.movePool[mon.id] || []).forEach(function (id) {
      var need = M.hasMS ? (lvls[id] || 0) : ((M.moveLvr || {})[id] || 0);
      add(id, need ? 'lv' : 'x', need);
    });
    return out;
  }
  function learnIds(M, mon, lv) { return learnable(M, mon, lv == null ? 9999 : lv).filter(function (x) { return x.ok; }).map(function (x) { return x.id; }); }
  ` + s.slice(b);
rep(E, 'if (!metric && M.best[mon.id]) return M.best[mon.id];', "var ids0 = learnIds(M, mon, lv), bkey = mon.id + '|' + ids0.join(',');\n    if (!metric && M.best[bkey]) return M.best[bkey];");
rep(E, 'learnIds(M, mon).concat([mon.move1, mon.move2])', 'ids0');
rep(E, 'if (!metric) M.best[mon.id] = two;', 'if (!metric) M.best[bkey] = two;');
rep(E, 'pickMoves: bestMoves, learnIds: learnIds,', 'pickMoves: bestMoves, learnIds: learnIds, learnable: learnable,');
rep(E, 'M.movePool = data.movePool || {}; M.best = {};', `M.movePool = data.movePool || {}; M.best = {};
    M.learnLv = data.moveLearnLevels || {}; M.hasMS = !!data.hasMovesheet; M.moveLvr = {};
    Object.keys(data.moves || {}).forEach(function (id) { var m = data.moves[id] || {}; M.moveLvr[id] = +((m.g && m.g.lvr) || m.lvr || 0); });`);

/* Index: danh sách chiêu theo level, chiêu khóa hiện mờ */
const I = 'Index.html';
rep(I, "function pool(c){var m=M.mons[c.id],out=[];(c.all?Object.keys(M.moves):E.learnIds(M,m)).concat([m.move1,m.move2]).forEach(function(i){if(M.moves[i]&&i!=='MV000'&&out.indexOf(i)<0)out.push(i);});return out;}",
 `function pool(c){var m=M.mons[c.id],lv=clamp(+c.lv||1,S.P.start,S.data.maxLevel);c._lock={};c._nlock=0;
    if(c.all)return Object.keys(M.moves).filter(function(i){return i!=='MV000';});
    var L=E.learnable(M,m,lv);L.forEach(function(x){if(!x.ok){c._lock[x.id]=x.need;c._nlock++;}});
    return L.filter(function(x){return x.ok;}).map(function(x){return x.id;});}`);
rep(I, "var mv=pool(c),list=mv.map(function(i){var m=S.data.moves[i]||{};return [i,m.ten||m.name||i];}),", "var mv=pool(c),list=mv.map(function(i){var m=S.data.moves[i]||{};return [i,m.ten||m.name||i];}).concat(Object.keys(c._lock||{}).map(function(i){var m=S.data.moves[i]||{};return [i,'🔒 Lv '+c._lock[i]+' · '+(m.ten||m.name||i),true];})),");
rep(I, "'+E.learnIds(M,M.mons[c.id]).length+' chiêu</span>", "'+mv.length+' chiêu'+(c._nlock?' · '+c._nlock+' khóa level':'')+'</span>");
rep(I, "(o[0]===val?' selected':'')+'>'", "(o[0]===val?' selected':'')+(o[2]?' disabled':'')+'>'");
rep(I, "if(k==='id'||k==='all')draw();", "if(k==='id'||k==='all'||k==='lv')draw();");
rep(I, 'hiện tất cả</label>', 'hiện tất cả (bỏ qua điều kiện)</label>');

for (const f of Object.keys(F)) { fs.writeFileSync(f + '.bak-learn', raw[f]); fs.writeFileSync(f, crlf[f] ? F[f].replace(/\n/g, '\r\n') : F[f]); }
console.log('Đã vá Mã.js, Engine.html, Index.html (sao lưu *.bak-learn). Nhớ clasp push và tạo Phiên bản mới; dữ liệu cache đã đổi khóa v4.');
