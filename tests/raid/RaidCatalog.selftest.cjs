'use strict';
// RAID-05 — Event Catalog adapter: nạp 200 dòng, mặc định TẮT, các họ non-combat, log/rolls tất định, không đụng XP/HP chung.
const path = require('node:path');
const { createSuite, assert } = require('./harness.cjs');
const F = require('./fixtures.cjs');
const { build, COLS } = require('../../tools/raid-catalog-to-sheet.cjs');
const root = path.resolve(__dirname, '..', '..');
const suite = createSuite('RaidCatalog'); const { test } = suite;

function parseTsv(t) { const rows = []; let row = [], cell = '', q = false; for (let i = 0; i < t.length; i++) { const c = t[i];
  if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
  else if (c === '"') q = true; else if (c === '\t') { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else cell += c; }
  return rows; }
const CAT = parseTsv(build().tsv);
const header = CAT[0], body = CAT.slice(1);
const withCat = (mut) => { const c = CAT.map((r) => r.slice()); if (mut) mut(c); return c; };
const setCols = (c, pred, o) => c.forEach((r, i) => { if (i && pred(r)) Object.keys(o).forEach((k) => { r[header.indexOf(k)] = o[k]; }); });

['GAS minimongame/Raidengine.js', 'Vercel vercel-app/src/lib/raid-engine.js'].forEach((nm) => {
  const E = require(path.join(root, nm.split(' ')[1])), P = '[' + nm.split(' ')[0].toUpperCase() + '] ';
  const NOLEGACY = () => F.legacySheets({ events: [F.legacySheets().events[0]] });
  const parse = (cat, over) => E.parseSheets(Object.assign(NOLEGACY(), over || {}, { catalog: cat }));
  const only = (fam, w) => withCat((c) => { setCols(c, (r) => r[0].indexOf(fam) === 0, { Enabled: 1, Weight: w || 5 }); });
  const run = (data, seed, sq) => E.run(data, F.opts(seed, sq ? { squad: sq } : {}));

  test(P + 'INGEST 200 catalog rows load; every one is disabled with weight 0', () => {
    assert.equal(body.length, 200); assert.deepEqual(header, COLS);
    const d = parse(CAT), cats = d.events.filter((e) => e.type === 'catalog');
    assert.equal(cats.length, 200); assert.ok(cats.every((e) => e.enabled === false && e.weight === 0));
    assert.equal(new Set(cats.map((e) => e.id)).size, 200);
  });
  test(P + 'OFF BY DEFAULT: with the 200 rows loaded, runs are identical to runs without them', () => {
    F.SEEDS.slice(0, 15).forEach((s) => assert.equal(JSON.stringify(run(E.parseSheets(Object.assign(F.legacySheets(), { catalog: CAT })), s)), JSON.stringify(run(E.parseSheets(F.legacySheets()), s)), s));
  });
  test(P + 'NO WEIGHT => never picked even when Enabled=1', () => {
    const c = withCat((cc) => setCols(cc, () => true, { Enabled: 1 }));
    F.SEEDS.slice(0, 10).forEach((s) => assert.ok(run(E.parseSheets(Object.assign(F.legacySheets(), { catalog: c })), s).log.every((l) => l.type !== 'catalog')));
  });
  test(P + 'EMPTY POOL (nothing enabled) does not crash: quiet steps', () => {
    const r = run(parse(CAT), 'e1'); assert.equal(r.log.length, 60); assert.ok(r.log.every((l) => l.type === 'nothing'));
  });
  test(P + 'BLANK Enabled cell means OFF (catalog default differs from legacy events, which default ON)', () => {
    const c = withCat((cc) => setCols(cc, () => true, { Enabled: '', Weight: 5 }));
    F.SEEDS.slice(0, 5).forEach((s) => assert.ok(run(E.parseSheets(Object.assign(F.legacySheets(), { catalog: c })), s).log.every((l) => l.type !== 'catalog')));
  });
  test(P + 'ROWS WITHOUT Family/Id (other tab layout) are ignored safely', () => {
    const d = E.parseSheets(Object.assign(F.legacySheets(), { catalog: [['Foo', 'Bar'], ['x', 'y']] })); assert.equal(d.events.filter((e) => e.type === 'catalog').length, 0);
  });
  test(P + 'REST heals by the rolled %, Raid-local, rolls are logged', () => {
    const c = withCat((cc) => { setCols(cc, (r) => /^(REST|HAZARD)_/.test(r[0]), { Enabled: 1, Weight: 5 }); }); let healed = 0;
    F.SEEDS.slice(0, 12).forEach((s) => run(parse(c), s).log.forEach((l) => { if (l.eventId.indexOf('REST_') === 0) { assert.ok(l.rolls.healPct >= 5 && l.rolls.healPct <= 18, 'range'); if (l.details.some((d) => d.indexOf('💚') === 0)) healed++; } }));
    assert.ok(healed > 0);
  });
  test(P + 'HAZARD never knocks anyone out (HP stays >= 1 even after many hits) and respects targetCount', () => {
    let floor = 0;
    const h = ['Id', 'Family', 'Enabled', 'Weight', 'RandomVariables', 'LogTemplate'], cat = [h, ['H1', 'HAZARD', 1, 5, '{"damagePct":[50,60],"targetCount":[3,3],"avoidChance":[0,0.01]}', 'x']];
    F.SEEDS.slice(0, 10).forEach((s) => { const r = run(E.parseSheets(Object.assign(F.legacySheets({ events: [F.legacySheets().events[0]] }), { catalog: cat })), s); r.log.forEach((l) => { l.hp.forEach((x) => { assert.ok(x >= 1, 'KO by hazard at ' + l.step); if (x <= 8) floor++; }); }); });
    assert.ok(floor > 0, 'cap never exercised');
    F.SEEDS.slice(0, 6).forEach((s) => run(parse(only('HAZARD_', 9)), s).log.forEach((l) => assert.ok(l.details.filter((d) => d.indexOf('💥') === 0 || d.indexOf('🛡') === 0).length <= 3)));
  });
  test(P + 'TREASURE adds Gold in the rolled range (+ item only from RaidItems), no EXP anywhere', () => {
    let gold = 0, items = 0; F.SEEDS.slice(0, 20).forEach((s) => { const r = run(parse(only('TREASURE_', 9), s), s);
      r.log.forEach((l) => { assert.ok(l.rolls.gold >= 0); gold += l.rolls.gold; if (l.details.some((d) => d.indexOf('🎁') === 0)) items++; });
      r.lootList.forEach((x) => assert.ok(x.id === 'GOLD' || /^TEST_ITEM_/.test(x.id), 'invented item ' + x.id)); assert.equal('exp' in r, false); });
    assert.ok(gold > 0 && items > 0);
  });
  test(P + 'MYSTERY pays only on success', () => {
    let ok = 0, ko = 0; F.SEEDS.slice(0, 30).forEach((s) => run(parse(only('MYSTERY_', 9), s), s).log.forEach((l) => { const paid = l.details.some((d) => /^\+\d+ xu/.test(d)); if (l.rolls.success) ok++; else { ko++; assert.equal(paid, false); } }));
    assert.ok(ok > 0 && ko > 0);
  });
  test(P + 'BUFF is log-only until RaidConfig catalogBuffAllow lists the stat (Owner not approved)', () => {
    const none = run(parse(only('BUFF_', 9), 'b1'), 'b1'); assert.ok(none.log.every((l) => l.details[0].indexOf('chưa được Owner duyệt') >= 0));
    const cfgRows = [['key', 'value'], ['eventIntervalSec', '60'], ['maxDurationSec', '3600'], ['catalogBuffAllow', 'loot']];
    const d = E.parseSheets(Object.assign(F.legacySheets({ config: cfgRows, events: [F.legacySheets().events[0]] }), { catalog: only('BUFF_', 9) })); const r = run(d, 'b1');
    assert.ok(r.log.some((l) => l.rolls.stat === 'loot' && l.details[0].indexOf('chưa được Owner duyệt') < 0));
  });
  test(P + 'ROUTE is flavor-only: no time change, no rolls consumed beyond selection', () => {
    const r = run(parse(only('ROUTE_', 9), 'r1'), 'r1'); assert.ok(r.log.every((l) => l.rolls === undefined && l.details[0].indexOf('Chỉ minh họa') >= 0)); assert.equal(r.log.length, 60);
  });
  test(P + 'COMBAT families without combat data => safe skip + warning, squad HP untouched', () => {
    const r = run(parse(only('COMBAT_', 9), 'c1'), 'c1'); assert.ok(r.log.length > 0);
    r.log.forEach((l) => { assert.ok(l.details[0].indexOf('Không có dữ liệu combat') >= 0); assert.ok('levelOffset' in l.rolls); }); assert.ok(r.squad.every((u) => u.hp === u.maxHp));
  });
  test(P + 'DETERMINISM catalog runs with same seed are identical (rolls included)', () => {
    const c = withCat((cc) => setCols(cc, (r) => /^(REST|HAZARD|TREASURE|MYSTERY|BUFF|ROUTE)_/.test(r[0]), { Enabled: 1, Weight: 3 }));
    F.SEEDS.slice(0, 15).forEach((s) => assert.equal(JSON.stringify(run(parse(c), s)), JSON.stringify(run(parse(c), s))));
  });
  test(P + 'DETERMINISM never consults Math.random', () => {
    const o = Math.random; let n = 0; Math.random = () => { n++; return 0.5; };
    try { const c = withCat((cc) => setCols(cc, (r) => !/^COMBAT/.test(r[0]), { Enabled: 1, Weight: 3 })); run(parse(c), 'm1'); } finally { Math.random = o; } assert.equal(n, 0);
  });
  test(P + 'ALL 200 enabled + weighted: run completes, logs only known shapes (no crash on any family)', () => {
    const c = withCat((cc) => setCols(cc, () => true, { Enabled: 1, Weight: 2 })); const r = run(parse(c), 'all'); assert.ok(r.log.length > 0);
    r.log.forEach((l) => { assert.ok(Array.isArray(l.details)); assert.ok(typeof l.text === 'string'); });
  });
});
module.exports = suite.finish();
