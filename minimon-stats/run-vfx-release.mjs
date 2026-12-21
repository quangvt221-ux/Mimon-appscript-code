// Chạy: node run-vfx-release.mjs   (đặt file này trong minimon-stats)
// Dừng ngay khi có bước không như mô tả. Không stash/reset/force, không clasp.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';

const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8' });
const stop = (msg) => { console.error('\nDỪNG: ' + msg); process.exit(1); };
const root = run('git', ['rev-parse', '--show-toplevel']).trim();
const git = (...a) => run('git', ['-c', 'core.quotepath=false', ...a], root);
const show = (...a) => process.stdout.write(git(...a));
const stats = path.join(root, 'minimon-stats');
const [MA, RT, IX] = ['Mã.js', 'RuntimeLab.html', 'Index.html'].map(f => 'minimon-stats/' + f);
const SIM = 'minimongame/js_simfx.html';
const MSG = [
  'fix(vfx-lab): Runtime tự lấy dữ liệu, nạp đủ cột VFX như game, tab VFX mở simulator thật',
  'feat(lab): bảng số Minimon theo hệ không phân biệt hệ chính/phụ',
  'fix(game): simBuildDock dùng $$ cho #dock details',
];
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const changed = () => new Set([
  ...git('diff', '--name-only', '-z', 'HEAD').split('\0'),
  ...git('ls-files', '--others', '--exclude-standard', '-z').split('\0'),
].filter(Boolean));
const need = (f, words) => words.forEach(w => { if (!read(f).includes(w)) stop(`${f} thiếu "${w}"`); });
const syntax = () => {
  const tmp = path.join(os.tmpdir(), 'ma-check.js');
  fs.copyFileSync(path.join(root, MA), tmp);
  run('node', ['--check', tmp]);
  fs.unlinkSync(tmp);
};
const apply = (script) => {
  const dry = spawnSync('node', [script, '--dry'], { cwd: stats, encoding: 'utf8' });
  process.stdout.write(dry.stdout + dry.stderr);
  if (dry.status !== 0 || (dry.stdout + dry.stderr).includes('KHÔNG GHI GÌ')) stop(script + ' dry-run không sạch');
  process.stdout.write(run('node', [script], stats));
};
const onlyNew = (before, allowed) => {
  const extra = [...changed()].filter(f => !before.has(f) && !allowed.includes(f) && !/\.bak-|\.mjs$/.test(f));
  if (extra.length) stop('có file ngoài dự kiến bị đổi: ' + extra.join(', '));
};
const commit = (msg, files) => {
  if (!files.some(f => changed().has(f))) return console.log('Bỏ qua (không có gì mới): ' + msg);
  git('add', '--', ...files);
  git('commit', '-m', msg, '--', ...files);
  console.log('Đã commit: ' + msg);
};

console.log('== 1. Trạng thái');
show('status', '--short');
show('log', '-1', '--oneline');
if (git('branch', '--show-current').trim() !== 'main') stop('không ở nhánh main');
const dirty = [MA, RT, IX, SIM].filter(f => changed().has(f));
if (dirty.length) { show('diff', '--stat', 'HEAD'); stop('đang có thay đổi chưa commit: ' + dirty.join(', ')); }
for (const s of ['apply-vfx-fix.mjs', 'apply-type-table-fix.mjs'])
  if (!fs.existsSync(path.join(stats, s))) stop('thiếu ' + s + ' trong minimon-stats');

console.log('== 2. Cập nhật từ origin');
git('fetch', 'origin', 'main');
const [ahead, behind] = git('rev-list', '--left-right', '--count', 'HEAD...origin/main').trim().split(/\s+/).map(Number);
if (behind) {
  try { show('pull', '--rebase', 'origin', 'main'); }
  catch (e) { stop('pull --rebase lỗi (xung đột, hoặc file khác chưa commit):\n' + e.stderr); }
} else console.log(`Không cần pull (hơn origin ${ahead} commit).`);

console.log('== 3-4. Vá VFX');
let before = changed();
apply('apply-vfx-fix.mjs');
syntax();
need(MA, ['getScriptUrl', 'gMon_', 'gMove_']);
need(RT, ['MBL_PARAMS', 'legacyMon']);
need(IX, ['viewVfxGame']);
onlyNew(before, [MA, RT, IX]);
console.log('== 5');
commit(MSG[0], [MA, RT, IX]);

console.log('== 6-7. Bảng theo hệ');
before = changed();
apply('apply-type-table-fix.mjs');
need(IX, ['tySort']);
if (read(IX).includes('Bảng thống kê song hệ (18 × 18)')) stop('tiêu đề bảng cũ vẫn còn');
onlyNew(before, [IX]);
commit(MSG[1], [IX]);

console.log('== 8. Sửa js_simfx');
const bad = /(?<!\$)\$\('#dock details'\)\.forEach/g;
const text = read(SIM);
const hits = (text.match(bad) || []).length;
if (hits === 1) {
  fs.writeFileSync(path.join(root, SIM), text.replace(bad, () => "$$('#dock details').forEach"));
  if (!git('diff', '--numstat', '--', SIM).startsWith('1\t1\t')) stop('js_simfx đổi nhiều hơn 1 dòng');
  commit(MSG[2], [SIM]);
} else if (hits === 0 && text.includes("$$('#dock details').forEach")) console.log('Đã sửa sẵn.');
else stop(`dòng #dock details không như mô tả (${hits} chỗ)`);

console.log('\n== 10. Sẽ push');
show('log', '--oneline', 'origin/main..HEAD');
show('diff', '--stat', 'origin/main..HEAD');
const subjects = git('log', '--format=%s', 'origin/main..HEAD').split('\n').filter(Boolean);
if (!subjects.length) { console.log('Không có gì để push.'); process.exit(0); }
if (subjects.some(s => !MSG.includes(s))) stop('có commit lạ chưa push, hãy xem lại');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const answer = await rl.question('Push lên origin main? (y/N) ');
rl.close();
if (answer.trim().toLowerCase() !== 'y') stop('chưa push (commit vẫn nằm trên máy)');
let push = spawnSync('git', ['push', 'origin', 'main'], { cwd: root, encoding: 'utf8' });
process.stdout.write(push.stderr);
if (push.status !== 0) {
  if (!/protected|GH006|GH013/i.test(push.stderr)) stop('push bị từ chối');
  push = spawnSync('git', ['push', 'origin', 'HEAD:refs/heads/vfx-lab-fix'], { cwd: root, encoding: 'utf8' });
  process.stdout.write(push.stderr);
  if (push.status !== 0) stop('push nhánh vfx-lab-fix cũng lỗi');
  console.log('Nhánh main được bảo vệ: đã đẩy lên vfx-lab-fix.');
}
console.log('\nXONG. Việc còn lại: tự chạy "clasp push" trong minimon-stats rồi tạo Phiên bản mới.');
