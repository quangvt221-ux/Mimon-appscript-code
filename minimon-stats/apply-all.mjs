// Chạy MỘT LỆNH trong minimon-stats: node apply-all.mjs
// Áp lần lượt mọi bản vá chưa áp (bản nào đã áp thì tự bỏ qua). Dừng ngay khi có lỗi.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const STEPS = [   // [script, file kiểm tra, dấu hiệu đã áp, bỏ qua nếu thiếu script]
  ['apply-vfx-fix.mjs', 'Mã.js', 'getScriptUrl', true],
  ['apply-type-table-fix.mjs', 'Index.html', 'tySort', true],
  ['apply-embed-fix.mjs', 'Index.html', 'function mblArena('],
  ['apply-ui-fix.mjs', 'Index.html', 'id="mbl-ui"'],
  ['apply-score-fix.mjs', 'Engine.html', 'MBL_SCORE_V1'],
  ['apply-duel-fix.mjs', 'Index.html', 'function mblDuelPanel('],
  ['apply-duel2-fix.mjs', 'Engine.html', 'pickMoves'],
  ['apply-movepool-fix.mjs', 'Engine.html', 'function learnIds('],
  ['apply-learnset-fix.mjs', 'Engine.html', 'function learnable('],
  ['apply-learn-sheet-fix.mjs', 'Mã.js', "getSheetByName('Learn')"],
  ['apply-score2-fix.mjs', 'Engine.html', 'function autoMoves('],
  ['apply-duel3-fix.mjs', 'Runtime_js_duel.html', 'MBL_ROOM_V3'],
  ['apply-clone-fix.mjs', 'Runtime_js_duel.html', 'MBL_CLONE_GUARD'],
  ['apply-vfxroom-fix.mjs', 'Runtime_js_duel.html', 'MBL_VFX_LIVE'],
];
const stop = (m) => { console.error('\nDỪNG: ' + m + '\nCác file đã sao lưu dạng *.bak-all (bản trước khi chạy lệnh này).'); process.exit(1); };
const TRACK = ['Mã.js', 'Index.html', 'Engine.html', 'RuntimeLab.html', 'Runtime_js_duel.html'];
for (const f of TRACK) if (fs.existsSync(f) && !fs.existsSync(f + '.bak-all')) fs.copyFileSync(f, f + '.bak-all');

for (const [script, file, mark, optional] of STEPS) {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes(mark)) { console.log(`- ${script}: đã áp, bỏ qua`); continue; }
  if (!fs.existsSync(script)) { if (optional) { console.log(`- ${script}: không có file, giả định đã áp`); continue; } stop('thiếu ' + script); }
  const r = spawnSync('node', [script], { encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');
  console.log(`> ${script}: ${out.trim().split('\n').pop()}`);
  if (r.status !== 0 || out.includes('KHÔNG GHI GÌ')) stop(`${script} báo lỗi:\n${out}`);
}

/* Kiểm tra cú pháp */
const tmp = path.join(os.tmpdir(), 'ma-check.js'); fs.copyFileSync('Mã.js', tmp);
if (spawnSync('node', ['--check', tmp]).status !== 0) stop('Mã.js lỗi cú pháp');
for (const f of ['Index.html', 'RuntimeLab.html', 'Runtime_js_duel.html', 'Engine.html']) {
  if (!fs.existsSync(f)) continue;
  for (const m of fs.readFileSync(f, 'utf8').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/src=/.test(m[1]) || !m[2].trim()) continue;
    try { new Function(m[2].replace(/<\?!?=[\s\S]*?\?>/g, '0')); } catch (e) { stop(`${f} lỗi cú pháp: ${e.message}`); }
  }
}
console.log('\nXONG, cú pháp đúng. Tiếp theo: git diff để xem, rồi clasp push và tạo Phiên bản mới.');
