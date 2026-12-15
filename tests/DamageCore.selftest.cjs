const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sourcePath = path.resolve(__dirname, '../minimongame/DamageCore.js');
const source = fs.readFileSync(sourcePath, 'utf8');
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(source, sandbox, { filename: 'DamageCore.js' });

const result = sandbox.damageCoreSelfTest();
console.log(JSON.stringify(result, null, 2));

if (!result || result.failed !== 0 || result.total !== 38) {
  process.exitCode = 1;
}
