import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const gameSourceDir = resolve(scriptDir, '../../minimongame');
const outDir = resolve(scriptDir, '../public');
let html = readFileSync(resolve(gameSourceDir, 'Index.html'), 'utf8');
html = html.replace(/<\?\s*try\s*\{\s*\?>/g, '').replace(/<\?\s*\}\s*catch\s*\(e\)\s*\{\s*\}\s*\?>/g, '');
html = html.replace(/<\?!=\s*include\('([^']+)'\);\s*\?>/g, (_tag, name) => {
  const source = readFileSync(resolve(gameSourceDir, `${name}.html`), 'utf8');
  const contents = name === 'js_core' ? '<script src="/vercel-api.js"></script>\n' + source : source;
  return contents;
});
mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, 'game.html'), html);
console.log('Đã tạo public/game.html từ giao diện Apps Script hiện tại.');
