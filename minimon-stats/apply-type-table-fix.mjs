#!/usr/bin/env node
/* =====================================================================
 * apply-type-table-fix.mjs  –  Thay bảng "Thống kê song hệ 18×18" (tab Theo hệ & nhóm) bằng:
 *   - bảng số Minimon theo hệ, KHÔNG phân biệt hệ chính / hệ phụ (song hệ tính cho cả hai hệ)
 *   - ma trận tổ hợp đối xứng + danh sách tổ hợp song hệ còn trống
 * Dùng trong thư mục minimon-stats:  node apply-type-table-fix.mjs [--dry] [--dir <đường dẫn>]
 * Có sao lưu Index.html.bak-typefix; kiểm tra trước khi ghi; chạy lại an toàn.
 * ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';

const EDITS = {"Index.html": [["  // Bảng 18x18 song hệ\n  var rarSet = { Common: 1, Rare: 1, Ultra: 1, Legend: 1 };\n  S.M.list.forEach(function (m) { if (m.rarity) rarSet[m.rarity] = 1; });\n  var rarOpts = [''].concat(Object.keys(rarSet));\n  var dRar = U.dualRar || '';\n  var mat = {}, matNames = {}, rowTot = {};\n  E.TYPES.forEach(function (r) { mat[r] = {}; matNames[r] = {}; rowTot[r] = 0; E.TYPES.forEach(function (c) { mat[r][c] = 0; matNames[r][c] = []; }); });\n  S.M.list.forEach(function (m) {\n    if (dRar && (m.rarity || 'Common') !== dRar) return;\n    var t1 = m.types[0], t2 = m.types[1] || t1;\n    if (mat[t1] && mat[t1][t2] !== undefined) { mat[t1][t2]++; matNames[t1][t2].push(m.ten || m.id); rowTot[t1]++; }\n  });\n  html += '<div class=\"panel\" style=\"margin-top:12px\"><div class=\"bar\" style=\"margin-bottom:8px\"><h4 style=\"margin:0\">Bảng thống kê song hệ (18 × 18)</h4><span class=\"sp\"></span><label class=\"hint\">Độ hiếm</label><select id=\"dualRar\">' + rarOpts.map(function (r) { return '<option value=\"' + esc(r) + '\"' + (dRar === r ? ' selected' : '') + '>' + esc(r || 'Tất cả') + '</option>'; }).join('') + '</select></div>';\n  html += '<div class=\"tw\" style=\"max-height:none\"><table class=\"mini\"><thead><tr><th class=\"l\">Hệ 1 \\\\ Hệ 2</th>' + E.TYPES.map(function (t) { return '<th title=\"' + esc(TVN[t] || t) + '\">' + esc((TVN[t] || t).slice(0, 4)) + '</th>'; }).join('') + '<th>Tổng</th></tr></thead><tbody>';\n  E.TYPES.forEach(function (r) {\n    html += '<tr style=\"cursor:default\"><td class=\"l\"><b>' + esc(TVN[r] || r) + '</b></td>' + E.TYPES.map(function (c) {\n      var n = mat[r][c], ns = matNames[r][c];\n      return '<td class=\"n\" style=\"' + (n ? 'font-weight:700;background:var(--accent-bg);color:var(--accent)' : 'color:var(--faint)') + '\" title=\"' + esc(ns.join(', ')) + '\">' + (n || '·') + '</td>';\n    }).join('') + '<td class=\"n\"><b>' + rowTot[r] + '</b></td></tr>';\n  });\n  html += '</tbody></table></div><div class=\"hint\" style=\"margin-top:6px\">Ô đường chéo là Minimon đơn hệ. Rê chuột vào ô để xem tên Minimon.</div></div>';", "// Bảng số Minimon theo hệ: Minimon song hệ được tính cho CẢ HAI hệ; không phân biệt hệ chính / hệ phụ\n  var rarSet = { Common: 1, Rare: 1, Ultra: 1, Legend: 1 };\n  S.M.list.forEach(function (m) { if (m.rarity) rarSet[m.rarity] = 1; });\n  var rarOpts = [''].concat(Object.keys(rarSet));\n  var dRar = U.dualRar || '', tySort = U.tySort || 'few';\n  var pool = S.M.list.filter(function (m) { return !dRar || (m.rarity || 'Common') === dRar; });\n  var mvCnt = {};\n  E.TYPES.forEach(function (t) { mvCnt[t] = 0; });\n  Object.keys(S.M.moves).forEach(function (id) { var h = S.M.moves[id].he; if (mvCnt[h] !== undefined) mvCnt[h]++; });\n  var ts = {}, pairs = {}, only = {}, canon = {};\n  E.TYPES.forEach(function (t) { canon[t.toLowerCase()] = t; });\n  E.TYPES.forEach(function (t) { ts[t] = { t: t, all: 0, single: 0, dual: 0, names: [] }; });\n  pool.forEach(function (m) {\n    var set = (m.types || []).map(function (t) { return canon[String(t).toLowerCase()]; }).filter(function (t, i, a) { return t && a.indexOf(t) === i; });\n    set.forEach(function (t) { var r = ts[t]; r.all++; r.names.push(m.ten || m.id); if (set.length === 1) r.single++; else r.dual++; });\n    if (set.length === 1) (only[set[0]] = only[set[0]] || []).push(m.ten || m.id);\n    if (set.length === 2) { var pk = set.slice().sort().join('/'); (pairs[pk] = pairs[pk] || []).push(m.ten || m.id); }\n  });\n  var tRows = E.TYPES.map(function (t) { return ts[t]; }), tAvg = tRows.reduce(function (s, r) { return s + r.all; }, 0) / (tRows.length || 1);\n  var tMax = Math.max.apply(null, tRows.map(function (r) { return r.all; }).concat([1]));\n  if (tySort === 'few') tRows.sort(function (x, y) { return x.all - y.all || E.TYPES.indexOf(x.t) - E.TYPES.indexOf(y.t); });\n  else if (tySort === 'many') tRows.sort(function (x, y) { return y.all - x.all || E.TYPES.indexOf(x.t) - E.TYPES.indexOf(y.t); });\n  html += '<div class=\"panel\" style=\"margin-top:12px\"><div class=\"bar\" style=\"margin-bottom:8px\"><h4 style=\"margin:0\">Số Minimon theo hệ (không phân biệt hệ chính / hệ phụ)</h4><span class=\"sp\"></span>' +\n    '<label class=\"hint\">Sắp xếp</label><select id=\"tySort\"><option value=\"few\"' + (tySort === 'few' ? ' selected' : '') + '>Ít Minimon nhất trước</option><option value=\"many\"' + (tySort === 'many' ? ' selected' : '') + '>Nhiều nhất trước</option><option value=\"type\"' + (tySort === 'type' ? ' selected' : '') + '>Theo thứ tự hệ</option></select>' +\n    '<label class=\"hint\">Độ hiếm</label><select id=\"dualRar\">' + rarOpts.map(function (r) { return '<option value=\"' + esc(r) + '\"' + (dRar === r ? ' selected' : '') + '>' + esc(r || 'Tất cả') + '</option>'; }).join('') + '</select></div>';\n  html += '<div class=\"hint\" style=\"margin-bottom:8px\">Tổng ' + pool.length + ' Minimon. Minimon song hệ (vd. Lửa/Nước) được đếm cho cả Lửa và Nước nên tổng các hệ lớn hơn số Minimon. Trung bình mỗi hệ: <b>' + nf(tAvg, 1) + '</b> Minimon. Hệ có ít Minimon hơn mức trung bình là chỗ còn nhiều đất để sáng tạo.</div>';\n  html += '<div class=\"tw\" style=\"max-height:none\"><table><thead><tr><th class=\"l\">Hệ</th><th>Số Minimon có hệ này</th><th class=\"l\" style=\"min-width:140px\"></th><th>Đơn hệ</th><th>Song hệ</th><th>% Minimon</th><th>So với TB</th><th>Số Move hệ này</th><th class=\"l\">Gợi ý</th></tr></thead><tbody>' + tRows.map(function (r) {\n    var diff = r.all - tAvg, lvl = r.all < tAvg * 0.7 ? 'few' : r.all > tAvg * 1.3 ? 'many' : 'mid';\n    var tip = lvl === 'few' ? 'Ít Minimon: nên ưu tiên' : lvl === 'many' ? 'Đã nhiều' : 'Vừa';\n    var col = lvl === 'few' ? 'var(--ok)' : lvl === 'many' ? 'var(--faint)' : 'inherit';\n    return '<tr style=\"cursor:default\"><td class=\"l\">' + tpChips([r.t]) + '</td><td class=\"n\" title=\"' + esc(r.names.join(', ')) + '\"><b>' + r.all + '</b></td>' +\n      '<td><div style=\"height:8px;background:var(--line2);border-radius:4px\"><i style=\"display:block;height:8px;border-radius:4px;width:' + (r.all / tMax * 100) + '%;background:' + (TCOL[r.t] || 'var(--accent)') + '\"></i></div></td>' +\n      '<td class=\"n\">' + r.single + '</td><td class=\"n\">' + r.dual + '</td><td class=\"n\">' + (pool.length ? nf(r.all / pool.length * 100, 1) : '0') + '%</td>' +\n      '<td class=\"n\" style=\"color:' + col + '\">' + (diff > 0 ? '+' : '') + nf(diff, 1) + '</td><td class=\"n\">' + mvCnt[r.t] + '</td><td class=\"l\" style=\"color:' + col + ';font-weight:' + (lvl === 'few' ? '700' : '400') + '\">' + tip + '</td></tr>';\n  }).join('') + '</tbody></table></div></div>';\n  // Ma trận đối xứng: ô (A,B) = (B,A) = số Minimon có đúng hai hệ A và B, không phân biệt thứ tự\n  html += '<div class=\"panel\" style=\"margin-top:12px\"><h4>Tổ hợp hệ (đối xứng, không phân biệt thứ tự)</h4><div class=\"tw\" style=\"max-height:none\"><table class=\"mini\"><thead><tr><th class=\"l\">Hệ</th>' + E.TYPES.map(function (t) { return '<th title=\"' + esc(TVN[t] || t) + '\">' + esc((TVN[t] || t).slice(0, 4)) + '</th>'; }).join('') + '<th>Tổng</th></tr></thead><tbody>';\n  E.TYPES.forEach(function (r) {\n    html += '<tr style=\"cursor:default\"><td class=\"l\"><b>' + esc(TVN[r] || r) + '</b></td>' + E.TYPES.map(function (c) {\n      var ns, n;\n      if (r === c) { ns = only[r] || []; n = ns.length; } else { ns = pairs[[r, c].sort().join('/')] || []; n = ns.length; }\n      return '<td class=\"n\" style=\"' + (n ? 'font-weight:700;background:var(--accent-bg);color:var(--accent)' : 'color:var(--faint)') + '\" title=\"' + esc(ns.join(', ')) + '\">' + (n || '·') + '</td>';\n    }).join('') + '<td class=\"n\"><b>' + ts[r].all + '</b></td></tr>';\n  });\n  html += '</tbody></table></div><div class=\"hint\" style=\"margin-top:6px\">Đường chéo = Minimon đơn hệ. Ô (Lửa, Nước) và ô (Nước, Lửa) là cùng một tổ hợp. Cột «Tổng» = mọi Minimon có hệ đó (đơn hệ + song hệ). Rê chuột vào ô để xem tên Minimon.</div>';\n  var emptyPairs = []; for (var ei = 0; ei < E.TYPES.length; ei++) for (var ej = ei + 1; ej < E.TYPES.length; ej++) if (!(pairs[[E.TYPES[ei], E.TYPES[ej]].sort().join('/')] || []).length) emptyPairs.push([E.TYPES[ei], E.TYPES[ej]]);\n  html += '<details style=\"margin-top:8px\"><summary class=\"hint\" style=\"cursor:pointer\">Tổ hợp song hệ chưa có Minimon nào: <b>' + emptyPairs.length + '</b> / ' + (E.TYPES.length * (E.TYPES.length - 1) / 2) + ' (bấm để xem)</summary><div class=\"chips\" style=\"margin-top:6px\">' + emptyPairs.map(function (p) { return '<span class=\"chip static\">' + tpChips(p) + '</span>'; }).join('') + '</div></details></div>';"], ["if ($('#dualRar', v)) $('#dualRar', v).onchange = function (e) { U.dualRar = e.target.value; save(); render(); };", "if ($('#dualRar', v)) $('#dualRar', v).onchange = function (e) { U.dualRar = e.target.value; save(); render(); };\n  if ($('#tySort', v)) $('#tySort', v).onchange = function (e) { U.tySort = e.target.value; save(); render(); };"]]};

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const val = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const DIR = path.resolve(val('--dir') || process.cwd());
const DRY = flag('--dry');
const SYNC = null;

const rd = (f) => fs.readFileSync(f, 'utf8');
function applyAll() {
  const plan = [], problems = [];
  for (const name of Object.keys(EDITS)) {
    const f = path.join(DIR, name);
    if (!fs.existsSync(f)) { problems.push(`Không thấy file ${f}`); continue; }
    const raw = rd(f), crlf = raw.includes('\r\n');
    let txt = raw.replace(/\r\n/g, '\n'), applied = 0, skipped = 0;
    EDITS[name].forEach(([oldS, newS], i) => {
      if (txt.includes(newS)) { skipped++; return; }               // đã áp trước đó
      const cOld = txt.split(oldS).length - 1;
      if (cOld === 1) { txt = txt.replace(oldS, () => newS); applied++; return; }
      problems.push(`${name}: bước #${i + 1} không khớp (tìm thấy ${cOld} chỗ). File đã bị sửa khác bản dự kiến: "${oldS.slice(0, 60).replace(/\n/g, '⏎')}…"`);
    });
    plan.push({ name, f, out: crlf ? txt.replace(/\n/g, '\r\n') : txt, applied, skipped });
  }
  return { plan, problems };
}
function runSync(runtimeLabText) {
  const game = path.resolve(SYNC), incs = [...runtimeLabText.matchAll(/include\('(Runtime_[^']+)'\)/g)].map((m) => m[1]);
  const res = [];
  for (const inc of incs) {
    const base = inc.replace(/^Runtime_/, ''), src = path.join(game, base + '.html'), dst = path.join(DIR, inc + '.html');
    if (!fs.existsSync(src)) { res.push(`BỎ QUA ${inc}: game không có ${base}.html`); continue; }
    let t = rd(src);
    if (base === 'js_simfx') t = t.split("$('#dock details').forEach").join("$$('#dock details').forEach"); // lỗi trong game: $ -> $$
    if (fs.existsSync(dst) && rd(dst) === t) { res.push(`giống sẵn ${inc}`); continue; }
    if (!DRY) { if (fs.existsSync(dst) && !fs.existsSync(dst + '.bak-typefix')) fs.copyFileSync(dst, dst + '.bak-typefix'); fs.writeFileSync(dst, t); }
    res.push(`${DRY ? '[dry] ' : ''}cập nhật ${inc}`);
  }
  return res;
}

const { plan, problems } = applyAll();
if (problems.length) {
  console.error('KHÔNG GHI GÌ vì có vấn đề:\n - ' + problems.join('\n - '));
  process.exit(1);
}
for (const p of plan) {
  console.log(`${p.name}: áp ${p.applied} bước, bỏ qua ${p.skipped} (đã có)`);
  if (!DRY && p.applied) {
    if (!fs.existsSync(p.f + '.bak-typefix')) fs.copyFileSync(p.f, p.f + '.bak-typefix');
    fs.writeFileSync(p.f, p.out);
  }
}
if (SYNC) {
  const lab = plan.find((p) => p.name === 'RuntimeLab.html');
  runSync(lab ? lab.out : rd(path.join(DIR, 'RuntimeLab.html'))).forEach((l) => console.log('  sync: ' + l));
}
console.log(DRY ? '\n(Chế độ --dry: chưa ghi gì.)' : '\nXong. Sao lưu: *.bak-typefix. Việc tiếp theo: clasp push, rồi Triển khai > Quản lý > Phiên bản mới (nếu dùng Apps Script).');
