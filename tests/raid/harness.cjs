'use strict';
// Minimal dependency-free test harness shared by the Raid self-tests.
// Unlike the existing *.selftest.cjs files it does NOT abort on the first failure:
// every test is run, then a PASS/FAIL summary is printed and the exit code reflects the result.
const assert = require('node:assert/strict');

function createSuite(name) {
  const results = [];
  function test(label, fn) {
    try { fn(); results.push({ label, ok: true }); console.log('PASS  ' + label); }
    catch (e) { results.push({ label, ok: false, err: e }); console.log('FAIL  ' + label + '\n      ' + String(e && e.message || e).split('\n').join('\n      ')); }
  }
  test.skip = function (label, reason) { results.push({ label, ok: true, skipped: true }); console.log('SKIP  ' + label + '  (' + reason + ')'); };
  function finish() {
    const failed = results.filter((r) => !r.ok), skipped = results.filter((r) => r.skipped).length;
    console.log('\n[' + name + '] ' + (results.length - failed.length - skipped) + ' PASS / ' + failed.length + ' FAIL / ' + skipped + ' SKIP / ' + results.length + ' total');
    if (failed.length) process.exitCode = 1;
    return { name, total: results.length, failed: failed.length, skipped };
  }
  return { test, finish, assert };
}

/** Return the source text of `function name(...) {...}` (brace-matched, string/comment unaware but good enough for this repo). */
function fnBody(src, name) {
  const re = new RegExp('(?:async\\s+)?function\\s+' + name + '\\s*\\(');
  const m = re.exec(src);
  if (!m) return '';
  let i = src.indexOf('{', m.index + m[0].length), depth = 0, start = m.index;
  for (; i < src.length; i++) {
    const c = src[i];
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return src.slice(start, i + 1); }
  }
  return '';
}
/** Return the text between two markers (first occurrence of `from`, up to the next `to` after it). */
function between(src, from, to) {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = src.indexOf(to, a + from.length);
  return b < 0 ? src.slice(a) : src.slice(a, b);
}
function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(deepFreeze); }
  return o;
}

module.exports = { createSuite, fnBody, between, deepFreeze, assert };
