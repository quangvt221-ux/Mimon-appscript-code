'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../minimongame/Code.js'), 'utf8');
function makeSheet(values) {
  return {
    getLastRow: () => values.length,
    getLastColumn: () => Math.max(...values.map((row) => row.length)),
    getRange: () => ({ getValues: () => values }),
  };
}
function makeContext(sheets) {
  const ss = { getSheetByName: (name) => sheets[name] || null };
  const context = { Logger: { log() {} } };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: 'Code.js' });
  // Override Apps Script spreadsheet helpers after loading the production source.
  context.getSS_ = () => ss;
  context.str_ = (value, fallback = '') => {
    const text = value == null ? '' : String(value).trim();
    return text || fallback;
  };
  return context;
}

const matrix = [
  ['Tên chiêu \\ Minimon', '', 'Bita', 'Chita'],
  ['Tên chiêu', 'Move ID \\ Minimon ID', 'M001', 'M012'],
  ['Growl', 'MV038', 'b', 'y'],
  ['Ember', 'MV001', 'b', 'y'],
  ['Fire Punch', 'MV002', 6, 8],
  ['Fire Ball', 'MV056', '', 24],
  ['Move X', 'MV900', 'x', ''],
  ['Zero', 'MV901', 0, 0],
  ['Decimal', 'MV902', 1.5, '2.5'],
  ['Negative', 'MV903', -2, '-3'],
];
const ctx = makeContext({ Movesheet: makeSheet(matrix) });
const pool = ctx.movePoolRead_();
const learnset = ctx.moveLearnsetRead_();
assert.deepEqual(Array.from(pool.M001), ['MV002', 'MV900']);
assert.deepEqual(Array.from(pool.M012), ['MV002', 'MV056']);
assert.equal(learnset.hasMovesheet, true);
assert.equal(learnset.levels.M001.MV002, 6);
assert.equal(learnset.levels.M012.MV002, 8);
assert.equal(learnset.levels.M012.MV056, 24);
assert.equal(learnset.levels.M001.MV900, undefined);
assert.equal(pool.M001.includes('MV038'), false);
assert.equal(pool.M012.includes('MV001'), false);
assert.equal(pool.M001.includes('MV901'), false);
assert.equal(pool.M001.includes('MV902'), false);
assert.equal(pool.M001.includes('MV903'), false);

const legacy = makeContext({ 'Move Pool': {
  getLastRow: () => 2,
  getRange: () => ({ getValues: () => [['M001', 'MV007,MV008']] }),
} });
const legacyPool = legacy.movePoolRead_();
const legacyLearnset = legacy.moveLearnsetRead_();
assert.deepEqual(Array.from(legacyPool.M001), ['MV007', 'MV008']);
assert.equal(legacyLearnset.hasMovesheet, false);
assert.deepEqual(Object.keys(legacyLearnset.levels), []);
console.log('MovesheetLearnset self-test: PASS');
