'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../minimongame/Code.js'), 'utf8');
const trainingSource = fs.readFileSync(path.join(__dirname, '../minimongame/Training.js'), 'utf8');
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
// Exercise the production pricing helper, not a duplicated test formula.
const trainingContext = { isFinite, Number, Math, Error };
vm.createContext(trainingContext);
const helperStart = trainingSource.indexOf('function learnCostOf_(');
const helperEnd = trainingSource.indexOf('function learnedSet_(', helperStart);
assert.ok(helperStart >= 0 && helperEnd > helperStart, 'pricing helper source exists');
vm.runInContext(trainingSource.slice(helperStart, helperEnd), trainingContext);
const fixedCosts = { MV: 200, SM: 600, UL: 1500, perLevel: 50 };
assert.equal(trainingContext.learnCostForMove_('MV002', 0, true, fixedCosts), 200, 'x uses fixed Config price');
assert.equal(trainingContext.learnCostForMove_('MV002', 6, true, fixedCosts), 300, 'numeric Movesheet level uses level × multiplier');
assert.equal(trainingContext.learnCostForMove_('SM002', 8, true, fixedCosts), 400, 'numeric cost is independent of move ID prefix');
assert.equal(trainingContext.learnCostForMove_('MV002', 8, false, fixedCosts), 200, 'legacy fallback keeps fixed price');
assert.throws(() => trainingContext.learnCostForMove_('MV002', 6, true, { ...fixedCosts, perLevel: 0 }), /Movecostperlevel/);
console.log('MovesheetLearnset + move pricing self-test: PASS');
