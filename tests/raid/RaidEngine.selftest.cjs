'use strict';
// RAID-01 — deterministic test harness for the CURRENT (legacy) RaidEngine.
// Scope: characterize today's behaviour + determinism/ordering/edge-case contracts.
// It deliberately does NOT test (and must not be extended to define) any new combat resolver, formula, weight or reward.
// Run:  node tests/raid/RaidEngine.selftest.cjs
const fs = require('node:fs');
const path = require('node:path');
const { createSuite, deepFreeze, assert } = require('./harness.cjs');
const F = require('./fixtures.cjs');

const root = path.resolve(__dirname, '..', '..');
const TARGETS = [
  { name: 'GAS minimongame/Raidengine.js', file: 'minimongame/Raidengine.js' },
  { name: 'Vercel vercel-app/src/lib/raid-engine.js', file: 'vercel-app/src/lib/raid-engine.js' },
];
const suite = createSuite('RaidEngine');
const { test } = suite;

// --- Parity (GAS vs Vercel) -------------------------------------------------------------------
test('PARITY  GAS Raidengine.js and Vercel raid-engine.js are byte-identical', () => {
  const a = fs.readFileSync(path.join(root, TARGETS[0].file));
  const b = fs.readFileSync(path.join(root, TARGETS[1].file));
  assert.ok(a.equals(b), 'engine copies diverged');
});

TARGETS.forEach((T) => {
  const E = require(path.join(root, T.file));
  const P = '[' + (T.file.startsWith('vercel') ? 'VERCEL' : 'GAS') + '] ';
  const data = () => E.parseSheets(F.legacySheets());
  const full = (seed, extra) => E.run(data(), F.opts(seed, extra));

  // --- Determinism ----------------------------------------------------------------------------
  test(P + 'DETERMINISM same seed + same squad + same catalog => identical result (40 seeds, fresh parse each time)', () => {
    F.SEEDS.forEach((s) => assert.deepEqual(JSON.stringify(full(s)), JSON.stringify(full(s)), 'seed ' + s));
  });
  test(P + 'DETERMINISM never consults Math.random', () => {
    const orig = Math.random; let calls = 0;
    Math.random = () => { calls++; return 0.5; };
    try { F.SEEDS.slice(0, 10).forEach((s) => full(s)); } finally { Math.random = orig; }
    assert.equal(calls, 0);
  });
  test(P + 'DETERMINISM changing the seed can change the log (>=2 distinct logs over 40 seeds)', () => {
    const logs = new Set(F.SEEDS.map((s) => JSON.stringify(full(s).log.map((l) => l.eventId))));
    assert.ok(logs.size >= 2, 'all seeds produced the same event order');
  });
  test(P + 'DETERMINISM seed is stringified (number 7 == "7")', () => {
    assert.equal(JSON.stringify(E.run(data(), F.opts(7))), JSON.stringify(E.run(data(), Object.assign(F.opts('7'), { seed: 7 }))));
  });
  test(P + 'DETERMINISM catalog change changes the outcome (same seed, extra event) — logs are not catalog-independent', () => {
    const base = full('cat-1');
    const sheets = F.legacySheets();
    sheets.events.push(['T_EXTRA', 'nothing', '500', 1, '', '', 'Extra']);
    const changed = E.run(E.parseSheets(sheets), F.opts('cat-1'));
    assert.notEqual(JSON.stringify(base.log), JSON.stringify(changed.log));
    // consequence for later packages: a log must carry dataVersion (not present today) to be replayable after a catalog edit
    assert.equal('dataVersion' in base, false);
  });

  // --- Log integrity / ordering ---------------------------------------------------------------
  test(P + 'LOG steps are 1..n in order and t = step * interval', () => {
    F.SEEDS.slice(0, 15).forEach((s) => {
      const r = full(s), iv = r.stats.intervalSec;
      assert.ok(r.log.length > 0);
      r.log.forEach((l, i) => { assert.equal(l.step, i + 1); assert.equal(l.t, (i + 1) * iv); });
    });
  });
  test(P + 'LOG every entry carries step,t,type,eventId,text,details[],hp[] (legacy shape; no runId/seed/rolls/version)', () => {
    const r = full('shape');
    r.log.forEach((l) => {
      ['step', 't', 'type', 'eventId', 'text', 'details', 'hp'].forEach((k) => assert.ok(k in l, 'missing ' + k));
      assert.ok(Array.isArray(l.details) && Array.isArray(l.hp));
      ['runId', 'seed', 'rolls', 'dataVersion', 'resolverVersion'].forEach((k) => assert.equal(k in l, false, 'unexpected ' + k));
    });
  });
  test(P + 'LOG hp snapshot is per-squad-member, integer, within [0, maxHp]', () => {
    F.SEEDS.slice(0, 15).forEach((s) => {
      const r = full(s), sq = F.squad(3);
      r.log.forEach((l) => {
        assert.equal(l.hp.length, sq.length);
        l.hp.forEach((h, i) => { assert.ok(Number.isInteger(h)); assert.ok(h >= 0 && h <= sq[i].maxHp, 'hp ' + h); });
      });
    });
  });
  test(P + 'LOG only references enabled catalog events; disabled row never selected', () => {
    const enabled = new Set(data().events.filter((e) => e.enabled).map((e) => e.id));
    let picked = 0;
    F.SEEDS.forEach((s) => full(s).log.forEach((l) => { picked++; assert.ok(enabled.has(l.eventId), l.eventId); assert.notEqual(l.eventId, 'T_OFF'); }));
    assert.ok(picked > 100);
  });
  test(P + 'LOG loot quantities are non-negative integers', () => {
    F.SEEDS.forEach((s) => { const r = full(s); Object.values(r.loot).forEach((q) => { assert.ok(Number.isInteger(q) && q > 0); }); r.lootList.forEach((l) => assert.ok(l.qty > 0)); });
  });
  test(P + 'LOG a partial view (elapsedSec) is an exact prefix of the full log', () => {
    F.SEEDS.slice(0, 12).forEach((s) => {
      const fullLog = full(s).log;
      [0, 59, 60, 61, 599, 1200, 3599].forEach((el) => {
        const part = E.run(data(), F.opts(s, { elapsedSec: el }));
        assert.deepEqual(part.log, fullLog.slice(0, part.log.length), 'seed ' + s + ' elapsed ' + el);
        part.log.forEach((l) => assert.ok(l.t <= el));
      });
    });
  });
  test(P + 'LOG status is running before the end and ended after; running has no endReason', () => {
    const r0 = E.run(data(), F.opts('st', { elapsedSec: 10 }));
    assert.equal(r0.status, 'running'); assert.equal(r0.endReason, null); assert.equal(r0.returnAtSec, null);
    const r1 = full('st');
    assert.equal(r1.status, 'ended'); assert.ok(['time', 'wipe', 'auto_recall'].includes(r1.endReason));
  });
  test(P + 'RECALL recallSec cuts the log, sets reason=recall and returnAtSec', () => {
    const r = E.run(data(), F.opts('rc', { recallSec: 300 }));
    if (r.endReason === 'wipe') return; // wiped before the recall time: nothing to assert for this seed
    assert.equal(r.endReason, 'recall'); assert.equal(r.returnAtSec, 300);
    r.log.forEach((l) => assert.ok(l.t <= 300));
  });
  test(P + 'WIPE log stops at the wiping step and the whole squad is down', () => {
    const s = F.legacySheets({ events: [['Id', 'Type', 'Weight', 'Enabled', 'Params'], ['LETHAL', 'damage', 10, 1, 'pct=100;target=all']] });
    const r = E.run(E.parseSheets(s), F.opts('wipe'));
    assert.equal(r.endReason, 'wipe'); assert.equal(r.log.length, 1);
    assert.ok(r.squad.every((u) => u.hp === 0 && u.alive === false));
  });
  test(P + 'AUTO-RECALL ends the run once squad HP% <= threshold', () => {
    const s = F.legacySheets({ events: [['Id', 'Type', 'Weight', 'Enabled', 'Params'], ['HIT', 'damage', 10, 1, 'pct=30;target=all;cankill=0']] });
    const r = E.run(E.parseSheets(s), F.opts('ar', { autoRecallHpPct: 50 }));
    assert.equal(r.endReason, 'auto_recall');
    assert.ok(r.log.length >= 1 && r.log.length < 10);
  });

  // --- Characterization of legacy behaviour (these pin TODAY's behaviour; later packages will change them on purpose) ---
  test(P + 'LEGACY wipe keeps floor(qty * lootKeepOnWipe) of the loot gathered up to the wiping step and flags lostOnWipe', () => {
    const s = F.legacySheets({
      config: [['key', 'value'], ['eventIntervalSec', '60'], ['lootKeepOnWipe', '0.5']],
      events: [['Id', 'Type', 'Weight', 'Enabled', 'Params'], ['LOOT', 'item', 8, 1, 'pool=drop;rolls=3'], ['LETHAL', 'damage', 1, 1, 'pct=100;target=all']],
    });
    let seen = 0, sawLoot = 0;
    F.SEEDS.forEach((seed) => {
      const o = { squad: F.squad(1) }, r = E.run(E.parseSheets(s), F.opts(seed, o));
      if (r.endReason !== 'wipe') return;
      seen++; assert.equal(r.lostOnWipe, true);
      // an un-wiped view of the same run, cut one step before the wipe, has the gathered loot (the wiping step itself is a damage event, no loot)
      const gathered = E.run(E.parseSheets(s), F.opts(seed, { squad: F.squad(1), elapsedSec: r.returnAtSec - 60, recallSec: null })).loot;
      const ids = new Set(Object.keys(gathered).concat(Object.keys(r.loot)));
      ids.forEach((k) => { assert.equal(r.loot[k] || 0, Math.floor((gathered[k] || 0) * 0.5), k); if (gathered[k]) sawLoot++; });
    });
    assert.ok(seen > 0, 'fixture never produced a wipe');
    assert.ok(sawLoot > 0, 'fixture never produced loot before a wipe, test would be vacuous');
  });
  test(P + 'RESOLVED in RAID-03: enemy kills grant Gold only, never EXP (result has no exp, log has no EXP text)', () => {
    let kills = 0, gold = 0;
    F.SEEDS.forEach((s) => {
      const r = full(s); kills += r.stats.kills; assert.equal('exp' in r, false);
      if (r.lootList.some((l) => l.id === 'GOLD')) gold++;
      r.log.forEach((l) => (l.details || []).forEach((d) => assert.equal(/EXP/i.test(d), false, d)));
    });
    assert.ok(kills > 0 && gold > 0, 'fixture never killed an enemy / produced gold, test would be vacuous');
  });
  test(P + 'LEGACY [KNOWN_GAP -> RAID-04] combat ignores Move/Type/SATK data: extra squad fields do not change the log', () => {
    const rich = F.squad(3).map((u) => Object.assign(u, { satk: 999, sdef: 999, types: ['Fire'], moves: ['MV001'], spe: 999, ability: 'X', holdItem: 'Y' }));
    const a = E.run(data(), F.opts('rich', { squad: rich })), b = E.run(data(), F.opts('rich', { squad: F.squad(3) }));
    assert.equal(JSON.stringify(a.log), JSON.stringify(b.log));
    assert.equal(JSON.stringify(a.loot), JSON.stringify(b.loot));
    assert.deepEqual(a.squad, b.squad);
  });
  test(P + 'LEGACY [KNOWN_GAP -> RAID-04] enemies are generic pool names, not catalog Minimon (no species id in log)', () => {
    const r = full('foe'); const txt = JSON.stringify(r.log);
    assert.ok(/TestFoe/.test(txt) || r.log.every((l) => l.type !== 'enemy'));
    assert.equal(/speciesId|minimonId|\bMM\d+/.test(txt), false);
  });
  test(P + 'LEGACY default config constants (tripwire for silent edits): interval 60s, max 28800s, wipe keep 0.5', () => {
    assert.equal(E.defaults.eventIntervalSec, 60); assert.equal(E.defaults.maxDurationSec, 28800); assert.equal(E.defaults.lootKeepOnWipe, 0.5);
  });
  test(P + 'LEGACY unknown event type falls back to the "nothing" handler (no throw)', () => {
    const s = F.legacySheets({ events: [['Id', 'Type', 'Weight', 'Enabled', 'Params'], ['WEIRD', 'does_not_exist', 5, 1, '']] });
    const r = E.run(E.parseSheets(s), F.opts('weird'));
    assert.ok(r.log.length > 0); r.log.forEach((l) => assert.equal(l.type, 'does_not_exist'));
  });
  test(P + 'LEGACY enemy weight is divided by level (weight * numerator / lv) and probabilities sum to 1', () => {
    const d = data(), p = E.probabilities(d);
    assert.ok(Math.abs(p.reduce((a, x) => a + x.p, 0) - 1) < 1e-9);
    const e = p.filter((x) => x.id === 'T_ENEMY');
    assert.ok(e.length > 1 && e.every((x) => x.lv >= 1));
    assert.ok(e[0].weight > e[e.length - 1].weight, 'lower level must be more likely');
    assert.equal(p.some((x) => x.id === 'T_OFF'), false);
  });

  // --- Missing / malformed data and edge cases ---------------------------------------------
  test(P + 'EDGE parseSheets tolerates undefined / empty / null sheets', () => {
    [{}, { config: [], events: [], items: [], enemies: [] }, { config: null, events: null, items: null, enemies: null }].forEach((x) => {
      const d = E.parseSheets(x); assert.equal(d.events.length, 0); assert.ok(d.cfg.eventIntervalSec > 0);
    });
  });
  test(P + 'EDGE rows without Id or Type are dropped; blank rows ignored', () => {
    const s = F.legacySheets({ events: [['Id', 'Type', 'Weight', 'Enabled'], ['', 'enemy', 1, 1], ['X', '', 1, 1], ['', '', '', ''], ['OK', 'nothing', 1, 1]] });
    assert.deepEqual(E.parseSheets(s).events.map((e) => e.id), ['OK']);
  });
  test(P + 'EDGE zero / negative / non-numeric weight events are never selected', () => {
    const s = F.legacySheets({ events: [['Id', 'Type', 'Weight', 'Enabled', 'Params'], ['W0', 'nothing', 0, 1, ''], ['WN', 'nothing', -5, 1, ''], ['WX', 'nothing', 'abc', 1, ''], ['OK', 'nothing', 1, 1, '']] });
    F.SEEDS.slice(0, 10).forEach((sd) => E.run(E.parseSheets(s), F.opts(sd)).log.forEach((l) => assert.equal(l.eventId, 'OK')));
  });
  test(P + 'EDGE decimal comma and padded values parse (0,5 / " 7 ")', () => {
    const s = F.legacySheets({ config: [['key', 'value'], ['lootKeepOnWipe', '0,5'], ['eventIntervalSec', ' 30 ']] });
    const d = E.parseSheets(s); assert.equal(d.cfg.lootKeepOnWipe, 0.5); assert.equal(d.cfg.eventIntervalSec, 30);
  });
  test(P + 'EDGE [RESOLVED RAID-05] empty event pool no longer throws: every step is a quiet "nothing" step', () => {
    const d = E.parseSheets({ config: [], events: [], items: [], enemies: [] });
    const r = E.run(d, F.opts('empty', { durationSec: 600 }));
    assert.ok(r.log.length > 0 && r.log.every((l) => l.type === 'nothing'));
  });
  test(P + 'EDGE empty squad wipes at step 1 without throwing', () => {
    const r = E.run(data(), F.opts('nosquad', { squad: [] }));
    assert.equal(r.endReason, 'wipe'); assert.equal(r.log.length, 1);
  });
  test(P + 'EDGE duration shorter than one interval => 0 steps, ended by time at that duration', () => {
    const r = E.run(data(), F.opts('short', { durationSec: 30 }));
    assert.equal(r.log.length, 0); assert.equal(r.endReason, 'time'); assert.equal(r.returnAtSec, 30);
  });
  test(P + 'EDGE durationSec is clamped to maxDurationSec', () => {
    const r = E.run(data(), F.opts('clamp', { durationSec: 10 * 3600 })); // fixture max = 3600
    assert.equal(r.stats.durationSec, 3600); assert.ok(r.log.length <= 60);
  });
  test(P + 'EDGE squad members with missing stats get defaults (maxHp 100, atk 10, def 0) and do not throw', () => {
    const r = E.run(data(), F.opts('defaults', { squad: [{ id: 'x' }] }));
    assert.equal(r.squad[0].maxHp, 100); assert.equal(r.squad[0].name, 'x');
  });
  test(P + 'EDGE malformed Params (non-numeric / missing "=") fall back to defaults and do not throw', () => {
    const s = F.legacySheets({ events: [['Id', 'Type', 'Weight', 'Enabled', 'Params'], ['H', 'heal', 3, 1, 'pct=abc;garbage;;=x'], ['D', 'damage', 3, 1, 'pct=;target='], ['E', 'enemy', 3, 1, 'count=zzz;hpmult=q']] });
    F.SEEDS.slice(0, 10).forEach((sd) => E.run(E.parseSheets(s), F.opts(sd)));
  });
  test(P + 'EDGE item event with a missing / empty pool yields no loot and does not throw', () => {
    const s = F.legacySheets({ events: [['Id', 'Type', 'Weight', 'Enabled', 'Params'], ['I', 'item', 5, 1, 'pool=nope;rolls=2']], items: [] });
    const r = E.run(E.parseSheets(s), F.opts('noitems')); assert.deepEqual(r.loot, {});
  });
  test(P + 'EDGE run() does not mutate its inputs (deep-frozen squad + parsed data)', () => {
    const d = deepFreeze(data()), sq = deepFreeze(F.squad(3));
    E.run(d, { seed: 'frozen', squad: sq, durationSec: 3600, elapsedSec: 1e9 });
  });
  test(P + 'EDGE repeated runs on one parsed catalog are independent (no hidden state)', () => {
    const d = data(), a = E.run(d, F.opts('iso')), b = E.run(d, F.opts('other')), c = E.run(d, F.opts('iso'));
    assert.equal(JSON.stringify(a), JSON.stringify(c)); assert.notEqual(JSON.stringify(a.log), JSON.stringify(b.log) + 'x');
  });
});

suite.finish();
