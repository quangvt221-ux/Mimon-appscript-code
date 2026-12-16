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

const damageCoreSource = readFileSync(resolve(gameSourceDir, 'DamageCore.js'), 'utf8');
const engineFiles = ['Rpgengine.js', 'Tsengine.js', 'Tdenegine.js'];
const engineSource = engineFiles.map((name) => readFileSync(resolve(gameSourceDir, name), 'utf8')).join('\n\n');
const generatedEngine = [
  'let RPG_GROW_CONFIG = { hp: 0, off: 0, spe: 0 };',
  'function rpgGrowCfg_() { return RPG_GROW_CONFIG; }',
  'function setRpgGrowConfig(value) { RPG_GROW_CONFIG = Object.assign({ hp: 0, off: 0, spe: 0 }, value || {}); }',
  damageCoreSource,
  engineSource,
  'export { setRpgGrowConfig, rpgScaled, rpgRegen, rpgRegenPP, rpgKillReward_, rpgNew, rpgStep, rpgSig, TS_ENG, TS_N, tsNew, tsStep, TD_ENG, TD_DT, tdParseMap, tdLineage, tdShownSid, tdWaveSpec, tdSimNew, tdSimResult, tdSimReplay };',
].join('\n\n');
const libDir = resolve(scriptDir, '../src/lib');
mkdirSync(libDir, { recursive: true });
writeFileSync(resolve(libDir, 'game-engines.generated.js'), generatedEngine);
console.log('Đã tạo shared gameplay engines từ Rpgengine.js, Tsengine.js và Tdenegine.js.');

