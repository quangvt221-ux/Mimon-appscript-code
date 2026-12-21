'use strict';
// RAID-05 — Chuyển 4 file RAID-EVENT-CATALOG-0*.jsonl thành bảng TSV để Owner DÁN vào tab "Raid" (script KHÔNG ghi Google Sheet).
// Cột: Id, Family, Category, Name, Enabled, Weight, RandomVariables, LogTemplate, Resolver, Effects, Status.
// Enabled luôn 0 và Weight luôn trống (Owner chưa duyệt bật/trọng số). Số trong RandomVariables là ĐỀ XUẤT, giữ nguyên.
// Chạy:  node tools/raid-catalog-to-sheet.cjs [out.tsv]
const fs = require('node:fs'), path = require('node:path');
const dir = path.resolve(__dirname, '..', 'docs', 'tasks');
const COLS = ['Id', 'Family', 'Category', 'Name', 'Enabled', 'Weight', 'RandomVariables', 'LogTemplate', 'Resolver', 'Effects', 'Status'];
const q = (v) => { const s = String(v === undefined || v === null ? '' : v); return /[\t\n"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
function build() {
  const recs = fs.readdirSync(dir).filter((f) => /^RAID-EVENT-CATALOG-\d+\.jsonl$/.test(f)).sort()
    .flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
  const ids = new Set(); recs.forEach((r) => { if (ids.has(r.id)) throw new Error('trùng id ' + r.id); ids.add(r.id); });
  const rows = recs.map((r) => [r.id, r.family, r.category, r.name, 0, '', JSON.stringify(r.randomVariables), r.logTemplate, r.resolver, r.effects, r.status]);
  return { recs, tsv: [COLS].concat(rows).map((r) => r.map(q).join('\t')).join('\n') + '\n' };
}
if (require.main === module) {
  const out = process.argv[2] || path.join(dir, 'RAID-CATALOG-SHEET.tsv'), b = build();
  fs.writeFileSync(out, b.tsv); console.log('OK ' + b.recs.length + ' dòng → ' + out);
}
module.exports = { build, COLS };
