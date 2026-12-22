'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../minimongame/Code.js'), 'utf8');
const trainingSource = fs.readFileSync(path.join(__dirname, '../minimongame/Training.js'), 'utf8');
function makeSheet(values) {
  return { getDataRange: () => ({ getValues: () => values }), getLastRow: () => values.length, getLastColumn: () => Math.max(...values.map((row) => row.length)), getRange: (row, col, numRows, numCols) => ({ getValues: () => values.slice(row - 1, row - 1 + numRows).map((line) => line.slice(col - 1, col - 1 + numCols)) }) };
}
function makeContext(sheets) {
  const context = { Logger: { log() {} } };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: 'Code.js' });
  context.getSS_ = () => ({ getSheetByName: (name) => sheets[name] || null });
  context.str_ = (value, fallback = '') => { const valueText = value == null ? '' : String(value).trim(); return valueText || fallback; };
  context.memo_ = (_key, _ttl, fn) => fn();
  context.minimonList_ = () => [{ id: 'M001' }, { id: 'M012' }];
  context.moveList_ = () => [
    { id: 'MV001', he: 'Fire', category: 'Physical' },
    { id: 'MV002', he: 'Water', category: 'Special' },
    { id: 'MV003', he: 'Fire', category: 'Status' },
    { id: 'SM004', he: 'Normal', category: 'Special' },
  ];
  return context;
}
const learn = [
  ['MinimonID', 'MoveID', 'LearnType', 'RequiredLevel', 'Name minimon', 'Name Move'],
  ['Any', 'MV001', 'X', '', '', ''],
  ['M001', 'MV002', '', 8, '', ''],
  ['Any', 'Fire', 'X', '', '', ''],
  ['M012', 'Special', '', 12, '', ''],
  ['M001', 'MV003', 'b', '', '', ''], // b/y rows are ignored; basic moves are derived separately.
];
const ctx = makeContext({ Learn: makeSheet(learn) });
const pool = ctx.movePoolRead_();
const learnset = ctx.moveLearnsetRead_();
assert.equal(learnset.hasLearn, true);
assert.deepEqual(Array.from(pool.M001).sort(), ['MV001', 'MV002', 'MV003'].sort());
assert.deepEqual(Array.from(pool.M012).sort(), ['MV001', 'MV002', 'MV003', 'SM004'].sort());
assert.equal(learnset.levels.M001.MV002, 8);
assert.equal(learnset.levels.M012.SM004, 12);
assert.equal(learnset.levels.M001.MV001, undefined);
assert.equal(pool.M001.includes('MV003'), true); // Fire wildcard covers this move; b row itself is ignored.
assert.equal(learnset.levels.M012.MV002, 12);

const allMoves = makeContext({ Learn: makeSheet([
  ['MinimonID', 'MoveID', 'LearnType', 'RequiredLevel'],
  ['Any', 'Any', 'X', ''],
]) });
for (const id of ['M001', 'M012']) assert.deepEqual(Array.from(allMoves.movePoolRead_()[id]).sort(), ['MV001', 'MV002', 'MV003', 'SM004'].sort());
assert.throws(() => makeContext({ Learn: makeSheet([
  ['MinimonID', 'MoveID', 'LearnType', 'RequiredLevel'], ['M001', 'MV001', 'INVALID', ''],
]) }).movePoolRead_(), /LearnType không hợp lệ/);
assert.throws(() => makeContext({ Learn: makeSheet([
  ['MinimonID', 'MoveID', 'LearnType', 'RequiredLevel'], ['M001', 'MV001', '', '1.5'],
]) }).movePoolRead_(), /RequiredLevel phải là số nguyên/);

const legacy = makeContext({ 'Move Pool': makeSheet([['MinimonID', 'Moves'], ['M001', 'MV007,MV008']]) });
assert.deepEqual(Array.from(legacy.movePoolRead_().M001), ['MV007', 'MV008']);
assert.equal(legacy.moveLearnsetRead_().hasLearn, false);

const trainingContext = { isFinite, Number, Math, Error };
vm.createContext(trainingContext);
const helperStart = trainingSource.indexOf('function learnCostOf_(');
const helperEnd = trainingSource.indexOf('function learnedSet_(', helperStart);
assert.ok(helperStart >= 0 && helperEnd > helperStart, 'pricing helper source exists');
vm.runInContext(trainingSource.slice(helperStart, helperEnd), trainingContext);
const fixedCosts = { MV: 200, SM: 600, UL: 1500, perLevel: 50 };
assert.equal(trainingContext.learnCostForMove_('MV002', 0, true, fixedCosts), 200);
assert.equal(trainingContext.learnCostForMove_('MV002', 6, true, fixedCosts), 300);
assert.equal(trainingContext.learnCostForMove_('SM002', 8, true, fixedCosts), 400);
assert.equal(trainingContext.learnCostForMove_('MV002', 8, false, fixedCosts), 200);
assert.throws(() => trainingContext.learnCostForMove_('MV002', 6, true, { ...fixedCosts, perLevel: 0 }), /Movecostperlevel/);
console.log('Learn sheet parser + move pricing self-test: PASS');
