import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve('..');
const outDir = resolve('public');
let html = await readFile(resolve(root, 'Index.html'), 'utf8');
html = html.replace(/<\? try \{ \?>/g, '').replace(/<\? \} catch \(e\) \{\} \?>/g, '');
const includes = [...html.matchAll(/<\?!= include\('([^']+)'\); \?>/g)];
for (const [, name] of includes) {
  const source = await readFile(resolve(root, `${name}.html`), 'utf8');
  const contents = name === 'js_core' ? '<script src="/vercel-api.js"></script>\n' + source : source;
  html = html.replace(`<?!= include('${name}'); ?>`, contents);
}
if (html.includes('<?')) throw new Error('Index.html còn chứa template tag chưa được xử lý.');
await mkdir(outDir, { recursive: true });
await writeFile(resolve(outDir, 'game.html'), html);
console.log('Đã tạo public/game.html từ giao diện Apps Script hiện tại.');
