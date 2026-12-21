'use strict';
// RAID-07 — kiểm tra sân khấu Raid (RS trong minimongame/js_raid.html) bằng Chromium thật (Playwright) với catalog/sprite GIẢ.
// Chạy: node tests/raid/ui/RaidStage.ui.cjs   (cần playwright + Chromium; ảnh chụp ghi vào thư mục OUT hoặc /tmp)
// Phạm vi: bộ vẽ không lỗi, phát lại đúng số liệu log (HP cuối khớp), không sửa log/đầu vào, lượt đi/về, sprite Creep thật đi đường sprite. KHÔNG kiểm asset Adv* thật của game, không kiểm trong game thật.
const fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..', '..', '..');
const html = fs.readFileSync(path.join(root, 'minimongame/js_raid.html'), 'utf8');
const RS_SRC = html.slice(html.indexOf('<script>') + 8, html.indexOf('</script>'));
const OUT = process.env.OUT || '/tmp';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('PASS  ' + m); } else { fail++; console.log('FAIL  ' + m); } };

const PAGE = `<!doctype html><html><body style="margin:0;background:#111;width:620px"><div id="host"></div></body></html>`;
async function boot(browser, cfg) {
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } }), errs = [];
  page.on('pageerror', (e) => errs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.setContent(PAGE);
  await page.evaluate(async ({ src, cfg }) => {
    const os = window.setTimeout; window.setTimeout = (f, ms) => os(f, (ms || 0) / 12);   // chạy nhanh gấp 12 lần để test
    const c = document.createElement('canvas'); c.width = 1024; c.height = 1536; const g = c.getContext('2d');
    for (let r = 0; r < 6; r++) for (let k = 0; k < 4; k++) { g.fillStyle = `hsl(${r * 50 + k * 10},70%,55%)`; g.fillRect(k * 256 + 40, r * 256 + 40, 176, 176); }
    const img = new Image(); img.src = c.toDataURL(); await img.decode();
    window.__spriteCalls = 0; window.CUR = 'raid'; window.S = { off: 0, inv: [] }; window.RAID = { info: { cfg } };
    window.getSp = (sid) => ({ id: sid, he: 'Fire', sheetCols: 4, sheetRows: 6, frameW: 256, frameH: 256, animFps: 8 });
    window.__foeSprite = 0; window.spriteFor = (sp) => { window.__spriteCalls++; if (sp && sp.id === 'S9') window.__foeSprite++; return img; }; window.tcol = () => '#c55';
    const s = document.createElement('script'); s.textContent = src + ';window.RS=RS;'; document.head.appendChild(s);
  }, { src: RS_SRC, cfg });
  return { page, errs };
}
const squad = () => [0, 1, 2].map((i) => ({ id: 'u' + i, name: 'U' + i, maxHp: 400, hp: 400, alive: true }));
const A = (extra) => Object.assign({ id: 'run1', status: 'running', durationSec: 7200, squad: squad(), members: [{ sid: 'S1' }, { sid: 'S2' }, { sid: 'S3' }], endReason: null }, extra || {});
const entry = (step, extra) => Object.assign({ step, t: step * 120, type: 'catalog', eventId: 'REST_01', text: 'Suối trong', details: [], hp: [400, 400, 400], combat: null }, extra || {});
async function settle(page, ms) { await page.waitForFunction(() => { const s = RS._st(); return s && !s.busy && !s.q; }, null, { timeout: ms || 20000 }); }
const inkRatio = (page) => page.evaluate(() => { const c = document.querySelector('.rd-stage canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const seen = new Set(); for (let i = 0; i < d.length; i += 4 * 97) seen.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); return seen.size; });

(async () => {
  const browser = await chromium.launch();
  const cfgTwo = { intervalSec: 120, twoLeg: true }, cfgOne = { intervalSec: 60, twoLeg: false };
  const deepFreeze = (o) => { Object.values(o).forEach((v) => { if (v && typeof v === 'object') deepFreeze(v); }); return Object.freeze(o); };

  // 1. Combat catalog: real Creep sprite, playback ends with HP exactly from the log, inputs frozen
  { const { page, errs } = await boot(browser, cfgTwo);
    const acts = [[1, 'u0', 'foe0', 'MV1', 1, 0, 1, 120, 280], [1, 'foe0', 'u1', 'MV2', 1, 1, 2, 90, 310], [2, 'u2', 'foe0', 'MV1', 0, 0, 1, 0, 280], [2, 'u0', 'foe0', 'MV1', 1, 0, 0.5, 280, 0]];
    const log = [entry(1, { eventId: 'COMBAT_SOLO_01', leg: 'out', text: 'Creep xuất hiện', details: ['+30 xu'], hp: [400, 330, 400], combat: { env: 'forest', level: 12, outcome: 'win', rounds: 2, heal: [0, 40, 0], foes: [{ id: 'foe0', name: 'Cỏ', sid: 'S9', hp: 280 }], acts } })];
    log[0].hp = [400, 400, 400]; log[0].hp[1] = 400 - 90 + 40;
    const a = deepFreeze(A()), frozenLog = deepFreeze(JSON.parse(JSON.stringify(log)));
    await page.evaluate(({ a, l }) => { RS.attach(document.getElementById('host')); RS.sync(a, []); }, { a, l: [] });
    await page.waitForTimeout(100);
    await page.evaluate(({ a, l }) => { RS.sync(a, l); }, { a, l: frozenLog });
    await page.evaluate(() => { window.__rec = []; setInterval(() => { const s = RS._st(); if (s && s.foes[0]) window.__rec.push(Math.round(s.foes[0].hp)); }, 2); });
    await page.waitForTimeout(300); const mid = await inkRatio(page); await page.screenshot({ path: path.join(OUT, 'raid-stage-combat.png') });
    await settle(page);
    const st = await page.evaluate(() => { const s = RS._st(); return { hp: s.us.map((u) => Math.round(u.hp)), foes: s.foes.length, sprites: window.__foeSprite, bio: s.bio, rec: window.__rec }; });
    ok(errs.length === 0, 'combat scene: no page errors ' + errs.join('|'));
    ok(JSON.stringify(st.hp) === JSON.stringify(log[0].hp), 'combat scene: final HP equals log HP ' + JSON.stringify(st.hp));
    ok(st.foes === 0 && st.sprites > 0, 'combat scene: foes cleared and the CREEP species sprite (S9) was drawn (' + st.sprites + ' draws)');
    ok(st.rec.includes(280) && st.rec.includes(0) && !st.rec.includes(281), 'combat scene: foe HP bar follows hpAfter of each act ' + JSON.stringify([...new Set(st.rec)]));
    ok(mid > 8, 'combat scene: canvas is not blank (' + mid + ' colour buckets)');
    await page.close(); }

  // 2. Legacy enemy without acts still plays (old runs)
  { const { page, errs } = await boot(browser, cfgOne);
    const e = { step: 1, t: 60, type: 'enemy', eventId: 'T', text: 'Hạ Sói (Lv5).', details: ['Sói Lv5 · HP 100', 'Gây 90 sát thương · nhận 20', '+30 xu'], hp: [380, 400, 400], combat: null };
    await page.evaluate(({ a, l }) => { RS.attach(document.getElementById('host')); RS.sync(a, []); }, { a: A(), l: [] }); await page.waitForTimeout(80);
    await page.evaluate(({ a, l }) => { RS.sync(a, l); }, { a: A(), l: [e] }); await settle(page);
    ok(errs.length === 0, 'legacy enemy scene: no page errors ' + errs.join('|'));
    ok((await page.evaluate(() => RS._st().us[0].hp)) === 380, 'legacy enemy scene: HP from log');
    await page.close(); }

  // 3. Every catalog family template plays without error and applies the log HP
  for (const [id, hp, det, rolls] of [['REST_01', [400, 400, 400], ['💚 U0 +30 HP'], null], ['HAZARD_01', [350, 400, 380], ['💥 U0 -50 HP', '🛡 U1 né được'], null], ['TREASURE_01', [400, 400, 400], ['+25 xu', '🎁 Thuốc'], null],
    ['MYSTERY_01', [400, 400, 400], ['✔ Giải được bí ẩn', '+10 xu'], { success: true }], ['BUFF_01', [400, 400, 400], ['✨ loot ×1.1'], null], ['ROUTE_01', [400, 400, 400], ['🧭 Chỉ minh họa'], null], ['COMBAT_PACK_01', [400, 400, 400], ['⚠ Không có dữ liệu combat'], null]]) {
    const { page, errs } = await boot(browser, cfgTwo); const e = entry(1, { eventId: id, leg: 'out', details: det, hp, rolls, text: id });
    await page.evaluate(({ a }) => { RS.attach(document.getElementById('host')); RS.sync(a, []); }, { a: A() }); await page.waitForTimeout(60);
    await page.evaluate(({ a, l }) => { RS.sync(a, l); }, { a: A(), l: [e] }); await settle(page);
    const h = await page.evaluate(() => RS._st().us.map((u) => Math.round(u.hp)));
    ok(errs.length === 0 && JSON.stringify(h) === JSON.stringify(hp), 'family ' + id + ': plays, HP ' + JSON.stringify(h) + (errs.length ? ' ERR ' + errs[0] : '')); await page.close(); }

  // 4. Two-leg: environment follows the log (out Rừng→Cầu→Hang, back Hang→Cầu→Rừng); turning around on first return event; short arrival at the end
  { const { page, errs } = await boot(browser, cfgTwo); const steps = 60, a = A({ durationSec: 7200 });
    await page.evaluate(({ a }) => { RS.attach(document.getElementById('host')); RS.sync(a, []); }, { a }); await page.waitForTimeout(60);
    const bios = [];
    for (const st of [1, 15, 25, 30]) { const e = entry(st, { eventId: 'ROUTE_01', leg: 'out', text: 'out' }); await page.evaluate(({ a, l }) => { RS.sync(a, l); }, { a, l: Array.from({ length: st }, (_, i) => entry(i + 1, { eventId: 'ROUTE_01', leg: 'out' })) }); await settle(page); bios.push(await page.evaluate(() => RS._st().bio)); }
    ok(bios.join('>') === 'forest>bridge>cave>cave', 'two-leg out: area ' + bios.join('>'));
    const back = [];
    for (const st of [35, 45, 60]) { await page.evaluate(({ a, l }) => { RS.sync(a, l); }, { a, l: Array.from({ length: st }, (_, i) => entry(i + 1, { eventId: 'ROUTE_01', leg: i + 1 > steps / 2 ? 'return' : 'out' })) }); await settle(page); back.push(await page.evaluate(() => RS._st().bio + ':' + RS._st().dir)); }
    ok(back.join('>') === 'cave:-1>bridge:-1>forest:-1', 'two-leg return: area+direction ' + back.join('>'));
    await page.evaluate(({ a }) => { RS.sync(Object.assign({}, a, { status: 'ended', endReason: 'time' }), Array.from({ length: 60 }, (_, i) => ({ step: i + 1, t: (i + 1) * 120, type: 'nothing', eventId: 'Q', text: '', details: [], hp: [400, 400, 400], leg: i + 1 > 30 ? 'return' : 'out' }))); }, { a });
    await settle(page, 30000); ok(await page.evaluate(() => RS._st().homeDone === true), 'two-leg end: arrives home (short arrival)');
    ok(errs.length === 0, 'two-leg run: no page errors ' + errs.join('|')); await page.close(); }


  // 5. TASK-0026: every one of the 200 catalog events resolves to a canvas motif; all 200 scenes play without error; each motif actually draws pixels
  { const map = fs.readFileSync(path.join(root, 'docs/tasks/RAID-EVENT-ANIMATION-MAP.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    const { page, errs } = await boot(browser, cfgOne);
    const res = await page.evaluate((m) => m.map((r) => { const v = RS._vfx.of(r.id); return v ? [r.id, v.variant, v.m] : [r.id, null, null]; }), map);
    ok(res.every((r) => r[1]) && new Set(res.map((r) => r[0])).size === 200, 'task-0026: all 200 event ids resolve to a variant');
    ok(res.every((r, i) => r[1] === map[i].variant), 'task-0026: resolved variant equals the animation map variant for every event');
    const motifs = await page.evaluate(() => RS._vfx.motifs); ok(res.every((r) => motifs.includes(r[2])), 'task-0026: every variant maps to an implemented motif (' + motifs.length + ' motifs)');
    // draw each motif directly over a blank stage and check pixels changed
    const blank = await page.evaluate(({ a, motifs }) => {
      RS.attach(document.getElementById('host')); RS.sync(a, []); const c = document.querySelector('.rd-stage canvas');
      return null; }, { a: A(), motifs });
    const drawn = await page.evaluate((motifs) => {
      const out = {}, c = document.querySelector('.rd-stage canvas'), g = c.getContext('2d'); RS.halt();
      for (const m of motifs) { const v = Object.entries(RS._vfx.variants).find(([k, d]) => d[0] === m); if (!v) { out[m] = -1; continue; }
        let best = 0; for (const p of [0.25, 0.5, 0.75]) { RS._vfx.probe({ variant: v[0], m, c: v[1][1], k: v[1][2] || 0, x: 300 }, p); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 20) n++; best = Math.max(best, n); }
        out[m] = best; }
      return out; }, motifs);
    const weak = Object.entries(drawn).filter(([k, d]) => d < 60); ok(weak.length === 0, 'task-0026: every motif changes the canvas (' + (weak.length ? 'WEAK: ' + JSON.stringify(weak) : Object.keys(drawn).length + ' motifs drawn') + ')');
    // gallery screenshot of a few motifs
    for (const m of ['fall', 'chest', 'ring', 'flash', 'door', 'path']) await page.evaluate((m) => { const st = RS._st(); const v = Object.entries(RS._vfx.variants).find(([k, d]) => d[0] === m); st.vfx = { variant: v[0], m, c: v[1][1], k: v[1][2] || 0, life: 60, t0: st.t - 1.4, x: 300 }; }, m).then(() => page.waitForTimeout(150)).then(() => page.screenshot({ path: path.join(OUT, 'raid-vfx-' + m + '.png') }));
    // play all 200 scenes through the real sync path
    const logs = []; const fams = {}; map.forEach((r) => { fams[r.family] = 1; });
    let played = 0, bad = 0;
    await page.evaluate(({ a }) => { RS.sync(Object.assign({}, a, { id: 'all200' }), []); }, { a: A() }); await page.waitForTimeout(60);
    for (let i = 0; i < map.length; i++) { const r = map[i]; logs.push(entry(i + 1, { eventId: r.id, text: r.name, hp: [400, 400, 400], details: [], leg: 'out', rolls: { success: true } }));
      await page.evaluate(({ a, l }) => { RS.sync(Object.assign({}, a, { id: 'all200', durationSec: 40000 }), l); }, { a: A(), l: logs }); await settle(page, 20000); played++; }
    ok(played === 200 && errs.length === 0, 'task-0026: all 200 scenes played through sync, page errors: ' + errs.length + (errs[0] ? ' ' + errs[0] : ''));
    await page.close(); }

  await browser.close(); console.log(`\n[RaidStage.ui] ${pass} PASS / ${fail} FAIL`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
