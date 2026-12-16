const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sourcePath = path.resolve(__dirname, '../minimongame/DamageCore.js');
const browserPath = path.resolve(__dirname, '../minimongame/js_damagecore.html');
const source = fs.readFileSync(sourcePath, 'utf8').trim();
const browserHtml = fs.readFileSync(browserPath, 'utf8');
const match = browserHtml.match(/<script>\s*([\s\S]*?)\s*<\/script>/);

if (!match || match[1].trim() !== source) {
  console.error('DamageCore.js and js_damagecore.html are out of sync.');
  process.exitCode = 1;
} else {
  console.log('Browser include is byte-for-byte synchronized with DamageCore.js.');
}

function runSelfTest(label, code) {
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: label });
  const result = sandbox.damageCoreSelfTest();
  console.log(label + ': ' + JSON.stringify({ total: result.total, passed: result.passed, failed: result.failed }));
  if (!result || result.failed !== 0 || result.total !== 50) process.exitCode = 1;
}

runSelfTest('DamageCore.js', source);
if (match) runSelfTest('js_damagecore.html', match[1]);
