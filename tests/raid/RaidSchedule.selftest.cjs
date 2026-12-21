'use strict';
// RAID-06 — lịch đi/về: lượt đi = lượt về (số sự kiện bằng nhau), môi trường đi xuôi/về ngược, chỉ nhận mốc đã duyệt. Mặc định TẮT (twoLeg=0) giữ nguyên hành vi cũ.
const path = require('node:path');
const { createSuite, assert } = require('./harness.cjs');
const F = require('./fixtures.cjs');
const root = path.resolve(__dirname, '..', '..');
const suite = createSuite('RaidSchedule'); const { test } = suite;
const RC = require(path.join(root, 'minimongame/RaidCombat.js'));
const cfgRows = (extra) => [['key', 'value'], ['eventIntervalSec', '120'], ['maxDurationSec', '28800']].concat(extra || []);

['minimongame/Raidengine.js', 'vercel-app/src/lib/raid-engine.js'].forEach((f) => {
  const E = require(path.join(root, f)), P = '[' + (f.startsWith('vercel') ? 'VERCEL' : 'GAS') + '] ';
  const run = (dur, two, seed) => E.run(E.parseSheets(F.legacySheets({ config: cfgRows(two ? [['twoLeg', '1']] : []), events: [['Id', 'Type', 'Weight', 'Enabled', 'Params', 'Text', 'Name'], ['Q', 'nothing', '1', 1, '', '', 'Quiet']] })), F.opts(seed || 's', { durationSec: dur }));
  test(P + 'DEFAULT twoLeg off: no leg field, steps = floor(duration/interval) (old behavior)', () => {
    const r = run(1200, false); assert.equal(r.log.length, 10); assert.ok(r.log.every((l) => !('leg' in l)));
  });
  test(P + 'TWO-LEG: outbound 10..60 min => total 2x, 1 event / 120s, out events == return events', () => {
    [10, 20, 30, 40, 50, 60].forEach((m) => { const r = run(m * 120, true, 'k' + m); const out = r.log.filter((l) => l.leg === 'out').length, back = r.log.filter((l) => l.leg === 'return').length;
      assert.equal(out, m * 60 / 120, m + 'min out'); assert.equal(back, out, m + 'min symmetry'); assert.equal(r.log.length, 2 * out); });
  });
  test(P + 'TWO-LEG: legs are contiguous (all out first, then all return) and steps odd-safe', () => {
    const r = run(1250, true); const legs = r.log.map((l) => l.leg).join(''); assert.match(legs, /^(out)+(return)+$/); assert.equal(r.log.filter((l) => l.leg === 'out').length, r.log.filter((l) => l.leg === 'return').length);
  });
  test(P + 'TWO-LEG deterministic: same seed => same log', () => { assert.equal(JSON.stringify(run(2400, true, 'd')), JSON.stringify(run(2400, true, 'd'))); });
});

test('ENV out: Rừng→Cầu→Hang in equal thirds; return: Hang→Cầu→Rừng in equal thirds', () => {
  const steps = 60, seq = []; for (let s = 1; s <= steps; s++) seq.push(RC.environmentAt(s, steps, true).id[0]);   // f b c
  assert.equal(seq.slice(0, 30).join(''), 'f'.repeat(10) + 'b'.repeat(10) + 'c'.repeat(10));
  assert.equal(seq.slice(30).join(''), 'c'.repeat(10) + 'b'.repeat(10) + 'f'.repeat(10));
});
test('ENV without twoLeg is unchanged (single pass Rừng→Cầu→Hang)', () => {
  const seq = []; for (let s = 1; s <= 30; s++) seq.push(RC.environmentAt(s, 30).id[0]); assert.equal(seq.join(''), 'f'.repeat(10) + 'b'.repeat(10) + 'c'.repeat(10));
});
module.exports = suite.finish();
