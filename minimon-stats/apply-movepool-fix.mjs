// Chạy trong minimon-stats sau apply-duel2-fix.mjs: node apply-movepool-fix.mjs
import fs from 'node:fs';
const fail = (m) => { console.error('KHÔNG GHI GÌ: ' + m); process.exit(1); };
const F = {}; for (const f of ['Engine.html', 'Index.html']) F[f] = fs.readFileSync(f, 'utf8');
if (F['Engine.html'].includes('function learnIds(')) { console.log('Đã vá rồi.'); process.exit(0); }
if (!F['Engine.html'].includes('pickMoves') || !F['Index.html'].includes('data-pick="pow"')) fail('chưa chạy apply-duel2-fix.mjs');
const orig = { ...F };
const rep = (f, find, to) => { if (F[f].split(find).length !== 2) fail(f + ' không khớp đúng 1 chỗ: ' + find); F[f] = F[f].replace(find, () => to); };
const E = 'Engine.html', I = 'Index.html';

// Chiêu học được = chiêu của dạng này + các dạng tiến hóa trước đó
rep(E, 'function bestMoves(M, stats, mon, lv, opt, metric) {', `function learnIds(M, mon) {
    var chain = [mon.id], out = [];
    (M.paths || []).forEach(function (p) { var i = p.ids.indexOf(mon.id); if (i > 0) p.ids.slice(0, i).forEach(function (id) { if (chain.indexOf(id) < 0) chain.push(id); }); });
    chain.forEach(function (id) { (M.movePool[id] || []).forEach(function (m) { if (out.indexOf(m) < 0) out.push(m); }); });
    return out;
  }
  function bestMoves(M, stats, mon, lv, opt, metric) {`);
rep(E, '(M.movePool[mon.id] || []).concat([mon.move1, mon.move2])', 'learnIds(M, mon).concat([mon.move1, mon.move2])');
rep(E, 'pickMoves: bestMoves,', 'pickMoves: bestMoves, learnIds: learnIds,');

rep(I, "function pool(c){var m=M.mons[c.id],out=[];((S.data.movePool||{})[c.id]||[]).concat([m.move1,m.move2]).forEach(function(i){if(M.moves[i]&&i!=='MV000'&&out.indexOf(i)<0)out.push(i);});return out;}",
  `function pool(c){var m=M.mons[c.id],out=[];(c.all?Object.keys(M.moves):E.learnIds(M,m)).concat([m.move1,m.move2]).forEach(function(i){if(M.moves[i]&&i!=='MV000'&&out.indexOf(i)<0)out.push(i);});return out;}`);
rep(I, `'<div class="row"><button class="btn sm" data-pick="pow"`, `'<div class="row"><span class="hint grow">Học được '+E.learnIds(M,M.mons[c.id]).length+' chiêu</span><label class="hint"><input type="checkbox" data-s="'+s+'" data-k="all"'+(c.all?' checked':'')+'> hiện tất cả</label></div>'+'<div class="row"><button class="btn sm" data-pick="pow"`);
rep(I, 'else C[s][k]=e.target.value;', "else C[s][k]=e.target.type==='checkbox'?e.target.checked:e.target.value;");
rep(I, "if(k==='id')draw();", "if(k==='id'||k==='all')draw();");
for (const f in F) { fs.writeFileSync(f + '.bak-pool', orig[f]); fs.writeFileSync(f, F[f]); }
console.log('Đã vá Engine.html và Index.html (sao lưu *.bak-pool).');
