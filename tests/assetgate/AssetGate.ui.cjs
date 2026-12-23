/* ASSET-LOAD-001: chạy client trong Chromium với backend demo (demo.html) và máy chủ ảnh giả (chậm / lỗi).
   node tests/assetgate/AssetGate.ui.cjs
   TS/TD/GC/Dungeon không có trong demo: api trả dữ liệu giả, hàm mở ván được thay bằng cờ ghi nhận. */
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const G = process.env.AG_SRC || path.resolve(__dirname, '../../minimongame');
const read = (n) => fs.readFileSync(path.join(G, n + '.html'), 'utf8');
let html = read('Index').replace(/<\?\s*try\s*\{\s*\?>/g, '').replace(/<\?\s*\}\s*catch\s*\(e\)\s*\{\s*\}\s*\?>/g, '')
  .replace(/<\?!=\s*include\('([^']+)'\);\s*\?>/g, (_t, n) => (n === 'js_core' ? read('demo') + '\n' : '') + read(n));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
let mode = 'ok', delay = 0;
const results = [];
(async () => {
  const br = await chromium.launch();
  const page = await br.newPage({ viewport: { width: 1100, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message + ' @ ' + String(e.stack).split('\n').slice(1,4).join(' | ')));
  await page.route('**/*', async (route) => {
    const u = route.request().url();
    if (u === 'http://game.test/') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    if (!/lh3\.googleusercontent|drive\.google|raw\.githubusercontent/.test(u) || route.request().resourceType() !== 'image') return route.abort();
    if (delay) await new Promise((r) => setTimeout(r, delay));
    if (mode === 'fail') return route.abort().catch(() => {});
    return route.fulfill({ contentType: 'image/png', body: PNG, headers: { 'cache-control': 'no-store' } }).catch(() => {});
  });
  async function fresh() {
    mode = 'ok'; delay = 0;
    await page.goto('http://game.test/');
    await page.evaluate(() => localStorage.clear());
    await page.goto('http://game.test/');
    await page.evaluate(() => { $('#l-id') && 0; S.demo = true; const r = DemoGS.enter('tester', 'Tester'); if (!r.success) throw new Error(r.message); S.token = r.token; return enterGame(); });
    await page.waitForFunction(() => S.inv && S.inv.length > 0 || S.minimon.length > 0, null, { timeout: 15000 });
    await page.evaluate(() => {
      const l = $('#login'); if (l) l.hidden = true;
      S.minimon.forEach((m, i) => { m.spriteSheetId = 'TESTSPRITE_' + i + '_abcdefgh'; });
      if (!S.inv.length) S.inv = [{ iid: 't1', sid: S.minimon[0].id, level: 5, status: 'Live', move1: S.minimon[0].move1, move2: S.minimon[0].move2 }];
      S.team = [S.inv[0].iid]; spritesReset();
    });
  }
  async function step(name, fn) {
    try { await fresh(); await fn(); results.push(['PASS', name]); }
    catch (e) { results.push(['FAIL', name + ' :: ' + e.message.split('\n').slice(0, 8).join(' | ')]); }
  }
  const ev = (f, a) => page.evaluate(f, a);
  const gate = () => page.locator('.assetgate');
  const sleep = (ms) => page.waitForTimeout(ms);

  await step('gate: chậm thì chờ đủ ảnh mới trả true', async () => {
    delay = 1200;
    await ev(() => { window.R = null; AssetGate.run(AssetGate.squad([S.minimon[1]])).then((v) => { R = v; }); });
    await sleep(600); assert.strictEqual(await ev(() => R), null); assert.strictEqual(await gate().count(), 1);
    await page.waitForFunction(() => R === true); assert.strictEqual(await gate().count(), 0);
    assert.ok(await ev(() => IMGS[S.minimon[1].id].ok));
  });
  await step('gate: mặc định ảnh lỗi thì vẫn cho vào', async () => {
    mode = 'fail';
    await ev(() => { window.R = null; AssetGate.run(AssetGate.squad([S.minimon[1]])).then((v) => { R = v; }); });
    await page.waitForFunction(() => R === true, null, { timeout: 40000 }); assert.strictEqual(await gate().count(), 0);
  });
  await step('gate: lỗi -> Thử lại -> thành công', async () => {
    mode = 'fail';
    await ev(() => { window.R = null; AssetGate.run(AssetGate.squad([S.minimon[1]]), { skipOnError: false }).then((v) => { R = v; }); });
    await page.waitForSelector('.assetgate [data-ag="retry"]:visible', { timeout: 20000 });
    assert.strictEqual(await ev(() => R), null);
    mode = 'ok'; await page.click('.assetgate [data-ag="retry"]');
    await page.waitForFunction(() => R === true);
  });
  await step('gate: lỗi -> Thoát trả false; phím bị chặn khi đang chờ', async () => {
    mode = 'fail';
    await ev(() => { window.R = null; window.K = 0; document.addEventListener('keydown', () => K++); AssetGate.run(AssetGate.squad([S.minimon[1]]), { skipOnError: false }).then((v) => { R = v; }); });
    await page.waitForSelector('.assetgate [data-ag="exit"]:visible', { timeout: 20000 });
    await page.keyboard.press('a'); assert.strictEqual(await ev(() => K), 0);
    await page.click('.assetgate [data-ag="exit"]'); await page.waitForFunction(() => R === false);
  });
  await step('loadChain: nguồn cuối treo cũng kết thúc (có hạn)', async () => {
    const r = await ev(async () => { const real = window.setTimeout; window.setTimeout = (f, t) => real(f, t >= 30000 ? 50 : t);
      const e = { img: {}, n: 0 }; return new Promise((res) => loadChain(e, ['x'], (ok) => { window.setTimeout = real; res([ok, e.done]); })); });
    assert.deepStrictEqual(r, [false, true]);
  });
  await step('Đấu trường: ảnh chậm -> chưa gọi máy chủ, chưa vào trận; đủ ảnh mới vào', async () => {
    delay = 1500;
    await ev(() => { window.CALLS = []; const a = api; api = (f, x) => { CALLS.push(f); return a(f, x); }; startBattle(0, []); });
    await sleep(900); assert.strictEqual(await ev(() => !!B), false); assert.strictEqual(await ev(() => CALLS.includes('startStage')), false);
    await page.waitForFunction(() => !!B, null, { timeout: 30000 });
    assert.ok(await ev(() => B.units.concat([]).every((u) => IMGS[u.sid || u.sp && u.sp.id] ? IMGS[u.sid || u.sp.id].ok : true)));
    assert.ok(await ev(() => STAGES[0].pool.every((p) => { const e = IMGS[p.id]; return !e || e.ok; })));
  });
  await step('Đấu trường: ảnh lỗi -> vẫn vào trận bằng hình dự phòng, không kẹt màn chờ', async () => {
    mode = 'fail';
    await ev(() => { window.CALLS = []; const a = api; api = (f, x) => { CALLS.push(f); return a(f, x); }; startBattle(0, []); });
    await page.waitForFunction(() => !!B, null, { timeout: 60000 });
    assert.deepStrictEqual(await ev(() => [CALLS.includes('startStage'), $('#bload').hidden, !!document.querySelector('.assetgate')]), [true, true, false]);
  });
  await step('Phiêu lưu: ảnh chậm -> chưa vẽ trận; đủ ảnh mới vẽ', async () => {
    delay = 1500;
    await ev(() => { showView('rpg'); rgStart(S.inv[0].iid); });
    await sleep(900); assert.strictEqual(await ev(() => !!RPG.st), false);
    await page.waitForSelector('#rg-field', { timeout: 30000 });
    assert.ok(await ev(() => IMGS[RPG.st.foe.sid].ok && IMGS[RPG.st.me.sid].ok));
  });
  await step('Chiến thuật: chỉ mở ván sau khi đủ ảnh đơn vị', async () => {
    await ev(() => { window.OPEN = null; tsOpen = (st) => { OPEN = st.units.concat(st.queue).every((u) => IMGS[u.sid] && IMGS[u.sid].ok); }; tsRollLog = () => {};
      const ids = S.minimon.slice(1, 4).map((m) => m.id); TS.home = { readyAt: 0, tickets: 0 };
      api = () => new Promise((r) => r({ success: true, serverNow: Date.now(), readyAt: 0, tickets: 0, data: { stage: { id: 'none' }, cfg: {} }, state: { units: [{ side: 'p', sid: ids[0] }, { side: 'e', sid: ids[1] }], queue: [{ sid: ids[2] }] } }));
      window.GO = () => tsStartGame('none'); });
    delay = 1000; await ev(() => GO()); await sleep(500); assert.strictEqual(await ev(() => OPEN), null);
    await page.waitForFunction(() => OPEN !== null, null, { timeout: 30000 }); assert.strictEqual(await ev(() => OPEN), true);
  });
  await step('Tháp thủ: chỉ mở ván sau khi đủ ảnh đội', async () => {
    await ev(() => { window.OPEN = null; tdOpen = (run) => { OPEN = run.pool.every((p) => IMGS[p.sid] && IMGS[p.sid].ok); }; tdPendClear = () => {};
      TD.home = { readyAt: 0, tickets: 0 }; api = () => Promise.resolve({ success: true, serverNow: Date.now(), run: { pool: S.minimon.slice(1, 4).map((m) => ({ sid: m.id })) }, cfg: {} }); });
    delay = 1500; await ev(() => tdGo('x')); await sleep(1300); assert.strictEqual(await ev(() => OPEN), null);
    await page.waitForFunction(() => OPEN !== null, null, { timeout: 30000 }); assert.strictEqual(await ev(() => OPEN), true);
  });
  await step('Global Champion: chỉ vào trận sau khi đủ ảnh hai bên', async () => {
    await ev(() => { window.OPEN = null; const foe = S.minimon[2]; gcFightUnavailableReason = () => ''; mapInst = (x) => x;
      startGcBattle = () => { OPEN = [S.inv[0].sid, foe.id].every((id) => IMGS[id] && IMGS[id].ok); };
      api = () => Promise.resolve({ success: true, serverNow: Date.now(), opp: { inst: { sid: foe.id } } }); });
    delay = 1000; await ev(() => gcStartFight(S.inv[0].iid)); await sleep(500); assert.strictEqual(await ev(() => OPEN), null);
    await page.waitForFunction(() => OPEN !== null, null, { timeout: 30000 }); assert.strictEqual(await ev(() => OPEN), true);
  });
  await step('Dungeon: ảnh lỗi -> vẫn vào hầm, không kẹt màn chờ', async () => {
    await ev(() => { window.CALLS = []; api = (f) => { CALLS.push(f); if (f === 'dungeonInfo') return Promise.resolve({ success: true, cfg: {}, mine: {} }); const sp = S.minimon[1];
      return Promise.resolve({ success: true, unit: { sid: sp.id, name: sp.ten, he: sp.he, hp: 100, atk: 10, satk: 10, def: 10, sdef: 10, moves: [], level: 5 } }); };
      showView('dungeon'); });
    await sleep(500); mode = 'fail';
    const card = page.locator('#v-dungeon .dgcard').first(); await card.click(); await page.click('#dg-go');
    await page.waitForFunction(() => CALLS.some((f) => f !== 'dungeonInfo' && f !== 'dungeonUnit') && !document.querySelector('.assetgate'), null, { timeout: 60000 });
    if (process.env.DBG) console.log(await ev(() => [CALLS.join(), DG.state]));
  });
  await step('Phiêu lưu: ảnh lỗi -> vẫn vẽ trận', async () => {
    mode = 'fail';
    await ev(() => { showView('rpg'); rgStart(S.inv[0].iid); });
    await page.waitForSelector('#rg-field', { timeout: 60000 }); assert.strictEqual(await gate().count(), 0);
  });
  await step('Chiến thuật + Tháp thủ: ảnh lỗi -> vẫn mở ván', async () => {
    mode = 'fail';
    await ev(() => { window.OPEN = []; tsOpen = () => OPEN.push('ts'); tsRollLog = () => {}; tdOpen = () => OPEN.push('td'); tdPendClear = () => {};
      const ids = S.minimon.slice(1, 4).map((m) => m.id); TS.home = { readyAt: 0, tickets: 0 }; TD.home = { readyAt: 0, tickets: 0 };
      api = () => Promise.resolve({ success: true, serverNow: Date.now(), readyAt: 0, tickets: 0, data: { stage: { id: 'none' }, cfg: {} }, state: { units: [{ side: 'p', sid: ids[0] }, { side: 'e', sid: ids[1] }], queue: [{ sid: ids[2] }] } }); tsStartGame('none'); });
    await page.waitForFunction(() => OPEN.includes('ts'), null, { timeout: 60000 }).catch(async () => { throw new Error('ts ' + await ev(() => JSON.stringify([OPEN, (document.querySelector('.assetgate') || {}).textContent, TS.busy, (document.querySelector('#toast') || {}).textContent]))); });
    await ev(() => { api = () => Promise.resolve({ success: true, serverNow: Date.now(), run: { pool: S.minimon.slice(4, 6).map((m) => ({ sid: m.id })) }, cfg: {} }); tdGo('x'); });
    await page.waitForFunction(() => OPEN.includes('td'), null, { timeout: 60000 }).catch(async () => { throw new Error('td ' + await ev(() => JSON.stringify([OPEN, (document.querySelector('.assetgate') || {}).textContent, TD.busy]))); });
  });
  await step('Global Champion: ảnh lỗi -> vẫn vào trận', async () => {
    mode = 'fail';
    await ev(() => { window.OPEN = false; const foe = S.minimon[2]; gcFightUnavailableReason = () => ''; mapInst = (x) => x; startGcBattle = () => { OPEN = true; };
      api = () => Promise.resolve({ success: true, serverNow: Date.now(), opp: { inst: { sid: foe.id } } }); gcStartFight(S.inv[0].iid); });
    await page.waitForFunction(() => OPEN && !document.querySelector('.vsx') && !document.querySelector('.assetgate'), null, { timeout: 90000 });
  });
  await step('Đấu trực tiếp: ảnh lỗi -> vẫn vào trận', async () => {
    await ev(() => showView('action')); await sleep(2000); mode = 'fail';
    await page.click('#ac-go');
    await page.waitForFunction(() => !document.querySelector('.vsx') && !document.querySelector('.assetgate') && typeof AC !== 'undefined', null, { timeout: 90000 });
  });
  await step('Endless: ảnh đang tải thì giữ wave, ảnh lỗi thì thả bằng hình dự phòng', async () => {
    mode = 'fail'; delay = 1500;
    await ev(() => { B = { stage: { endless: true }, nextQ: { q: [{ p: { id: S.minimon[1].id } }] } }; endPre(B.nextQ); });
    assert.strictEqual(await ev(() => endHold(1)), true);
    await page.waitForFunction(() => endHold(0.01) === false, null, { timeout: 60000 });
    await page.waitForFunction(() => !document.querySelector('.assetgate'), null, { timeout: 20000 });      /* lớp chờ (nếu đã mở) tự đóng */
    await ev(() => { B = null; });
  });
  await step('Ô chờ lấp lánh: đang tải thì .ld, ảnh về thì thay và hiện dần', async () => {
    delay = 1200;
    await ev(() => { const h = document.createElement('div'); h.id = 'ldt'; document.body.appendChild(h); h.innerHTML = avatar(S.minimon[1]) + itemIcon({ id: 'I1', loai: 'BUFF', ten: 'x', iconId: 'ICONTEST_abcdefghij' }, 56); S.items = [{ id: 'I1', loai: 'BUFF', iconId: 'ICONTEST_abcdefghij' }]; });
    assert.strictEqual(await page.locator('#ldt .avatar.ld').count(), 2);
    await page.waitForFunction(() => document.querySelectorAll('#ldt .avatar.ldin').length === 2 && !document.querySelector('#ldt .ld'), null, { timeout: 15000 });
    assert.strictEqual(await page.locator('#ldt .avatar[data-img="1"]').count(), 1);
  });
  await step('Ô chờ lấp lánh: ảnh lỗi thì dừng lấp lánh, về chữ cái', async () => {
    mode = 'fail';
    await ev(() => { const h = document.createElement('div'); h.id = 'ldt'; document.body.appendChild(h); h.innerHTML = avatar(S.minimon[1]); });
    assert.strictEqual(await page.locator('#ldt .avatar.ld').count(), 1);
    await page.waitForFunction(() => !document.querySelector('#ldt .ld'), null, { timeout: 20000 });
  });
  await step('VS: Global Champion hiện VS, lộ đối thủ rồi mới vào trận, đóng sạch', async () => {
    await ev(() => { window.LOG = []; const foe = S.minimon[2]; window.FOE = foe.ten; gcFightUnavailableReason = () => ''; mapInst = (x) => x;
      startGcBattle = () => LOG.push('start:' + !!document.querySelector('.vsx'));
      api = () => new Promise((r) => setTimeout(() => r({ success: true, serverNow: Date.now(), opp: { inst: { sid: foe.id } } }), 900)); gcStartFight(S.inv[0].iid); });
    await sleep(400); assert.strictEqual(await page.locator('.vsx .vsx-foe.q').count(), 1);
    await page.waitForSelector('.vsx .vsx-foe.on', { timeout: 20000 });
    if (process.env.SHOT_VS) await page.screenshot({ path: process.env.SHOT_VS });
    assert.strictEqual(await page.locator('.vsx .vsx-foe span').textContent(), await ev(() => FOE));
    await page.waitForFunction(() => LOG.length === 1); assert.deepStrictEqual(await ev(() => LOG), ['start:false']);
  });
  await step('VS: máy chủ từ chối thì đóng màn VS', async () => {
    await ev(() => { gcFightUnavailableReason = () => ''; gcLoad = () => {}; api = () => Promise.resolve({ success: false, message: 'x' }); gcStartFight(S.inv[0].iid); });
    await page.waitForFunction(() => !document.querySelector('.vsx') && !GCP.busy, null, { timeout: 15000 });
  });
  await step('VS: Đấu trực tiếp hiện VS rồi vào trận', async () => {
    await ev(() => showView('action'));
    await sleep(2000);
    const pick = page.locator('#v-action [data-acpick], #v-action .ac-card, #v-action .mon').first();
    if (await pick.count()) await pick.click().catch(() => {});
    delay = 800; await page.click('#ac-go');
    await page.waitForSelector('.vsx', { timeout: 5000 });
    await page.waitForFunction(() => !document.querySelector('.vsx'), null, { timeout: 30000 });
  });
  await step('Chuyển tầng: hiện, không chặn bấm, tự đóng', async () => {
    await ev(() => LoadFx.floor('up', 3)); assert.strictEqual(await page.locator('.lfx-floor').count(), 1);
    assert.strictEqual(await ev(() => getComputedStyle(document.querySelector('.lfx-floor')).pointerEvents), 'none');
    await sleep(1200); await ev(() => LoadFx.floor('down', 4)); await sleep(300);
    if (process.env.SHOT_FL) await page.screenshot({ path: process.env.SHOT_FL });
    await sleep(900); assert.strictEqual(await page.locator('.lfx-floor').count(), 0);
  });
  await step('Tiến hóa: ảnh chậm thì trứng lắc, đủ ảnh mới diễn', async () => {
    delay = 1200; await ev(() => { window.RUN = null; evoRun = (a, b, o, n) => { RUN = !!(IMGS[o.id] && IMGS[o.id].ok && IMGS[n.id] && IMGS[n.id].ok); }; evoPlay({}, {}, S.minimon[1], S.minimon[2], () => {}); });
    await sleep(400); assert.strictEqual(await page.locator('.lfx-hold').count(), 1); assert.strictEqual(await ev(() => RUN), null);
    await page.waitForFunction(() => RUN !== null, null, { timeout: 15000 }); assert.strictEqual(await ev(() => RUN), true);
    assert.strictEqual(await page.locator('.lfx-hold').count(), 0);
  });
  await step('Gacha: bóng chờ tới khi ảnh Minimon mới về', async () => {
    await ev(() => { window.REV = null; const sp = S.minimon[3]; gcReveal = () => { const e = IMGS[sp.id] && IMGS[sp.id].ok ? IMGS[sp.id] : ICONS[sp.id]; REV = !!(e && e.ok); };
      mapInst = (x) => x; GC.info = { ticketId: 'T' }; S.myItems.T = 2; GC.busy = false; S.player.invCap = 99;
      api = () => Promise.resolve({ success: true, instance: { sid: sp.id } }); });
    delay = 4000; await ev(() => gcRoll()); await sleep(2500); assert.strictEqual(await ev(() => REV), null);
    await page.waitForFunction(() => REV !== null, null, { timeout: 20000 }); assert.strictEqual(await ev(() => REV), true);
  });
  await step('Màn chờ chung có slime và mẹo; trứng canvas vẽ được', async () => {
    delay = 2500; await ev(() => { AssetGate.run(AssetGate.squad([S.minimon[1]])); }); await sleep(600);
    assert.strictEqual(await page.locator('.assetgate .slimes .sl').count(), 3);
    assert.ok((await page.locator('.assetgate .ldtip').textContent()).startsWith('💡'));
    if (process.env.SHOT_GATE) await page.screenshot({ path: process.env.SHOT_GATE });
    assert.ok(await ev(() => { const c = document.createElement('canvas'); c.width = c.height = 80; const g = c.getContext('2d'); LoadFx.egg(g, 40, 40, 20, .8, '#f00'); return g.getImageData(40, 40, 1, 1).data[3] > 0; }));
  });
  for (const r of results) console.log(r[0], r[1]);
  console.log('pageerrors:', errors.length ? [...new Set(errors)].slice(0, 8) : 'none');
  await br.close();
  process.exit(results.some((r) => r[0] === 'FAIL') ? 1 : 0);
})();
