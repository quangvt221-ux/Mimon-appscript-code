import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve('..');
const outDir = resolve('public');
let html = readFileSync(resolve(root, 'Index.html'), 'utf8');
html = html.replace(/<\?\s*try\s*\{\s*\?>/g, '').replace(/<\?\s*\}\s*catch\s*\(e\)\s*\{\s*\}\s*\?>/g, '');
html = html.replace(/<\?!=\s*include\('([^']+)'\);\s*\?>/g, (_tag, name) => {
  const source = readFileSync(resolve(root, `${name}.html`), 'utf8');
  const contents = name === 'js_core' ? '<script src="/vercel-api.js"></script>\n' + source : source;
  return contents;
});
mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, 'game.html'), html);
console.log('Đã tạo public/game.html từ giao diện Apps Script hiện tại.');
