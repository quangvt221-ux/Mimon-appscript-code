'use strict';
// RAID-02 — Raid is independent of every other mode, and keeps only its OWN run lock.
// Owner rules (20/12/2026): Raid is not limited by anything (Training Room, Hub, Global Champion, other modes);
// persistent HP matters only to RPG; a new run may start only after the previous run's reward was claimed.
//
// What this file is: source-level + sandboxed-function tests (GAS functions run in a node:vm sandbox with stubs,
// the Vercel guard function runs under node --experimental-strip-types with a fake db).
// What it is NOT: a live GAS / Supabase / browser test. Those are reported NOT RUN in the RAID-02 report.
// Run:  node tests/raid/RaidIndependence.selftest.cjs
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const cp = require('node:child_process');
const { createSuite, fnBody, between, assert } = require('./harness.cjs');

const root = path.resolve(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const suite = createSuite('RaidIndependence');
const { test } = suite;

const gasJs = fs.readdirSync(path.join(root, 'minimongame')).filter((f) => f.endsWith('.js'));
const gasHtml = fs.readdirSync(path.join(root, 'minimongame')).filter((f) => f.endsWith('.html'));
const ROUTE = read('vercel-app/src/app/api/call/route.ts');
const MODES = read('vercel-app/src/lib/game-modes.ts');
const SQL_FILES = ['schema.sql', 'core-data-migration.sql', 'room-training-migration.sql'].map((f) => 'vercel-app/supabase/' + f);

/** Run a GAS source file in a sandbox. `stubs` are defined as globals BEFORE the file runs, so the file's own functions win only where defined. */
function sandbox(files, stubs) {
  const ctx = vm.createContext(Object.assign({ console }, stubs || {}));
  files.forEach((f) => vm.runInContext(read(f), ctx, { filename: f }));
  return ctx;
}
function throwsMsg(fn) { try { fn(); return null; } catch (e) { return String(e && e.message || e); } }

// ---------------------------------------------------------------------------------------------------------
// 1. No Raid lock API / state anywhere outside Raid's own run handling
// ---------------------------------------------------------------------------------------------------------
const LOCK_IDS = ['raidLocked_', 'raidIids_', 'raidIids', 'raidLocks', 'isRaidLocked', 'activeRaid'];
test('LEAK GAS server files define/consume no Raid lock (raidLocked_/raidIids_/raidIids/raidLocks)', () => {
  const hits = [];
  gasJs.forEach((f) => LOCK_IDS.forEach((id) => { if (read('minimongame/' + f).includes(id)) hits.push(f + ' -> ' + id); }));
  assert.deepEqual(hits, []);
});
test('LEAK GAS client files (js_*.html, Index.html) carry no Raid lock state', () => {
  const hits = [];
  gasHtml.forEach((f) => LOCK_IDS.forEach((id) => { if (read('minimongame/' + f).includes(id)) hits.push(f + ' -> ' + id); }));
  assert.deepEqual(hits, []);
});
test('LEAK GAS non-Raid server files never mention Raid at all', () => {
  const hits = gasJs.filter((f) => !/^Raid(engine|Combat|Sim)?\.js$/i.test(f) && /raid/i.test(read('minimongame/' + f)));
  assert.deepEqual(hits, []);
});
test('LEAK Vercel route.ts: Raid table is touched only by the four raid* branches', () => {
  const start = ROUTE.indexOf("if (fn === 'raidInfo')"), end = ROUTE.indexOf("if (fn === 'startStage' || fn === 'startEndless')");
  assert.ok(start > 0 && end > start, 'could not locate raid branches');
  const rest = ROUTE.slice(0, start) + ROUTE.slice(end);
  assert.equal(/raid_runs/.test(rest), false, 'raid_runs referenced outside raid branches');
  LOCK_IDS.forEach((id) => assert.equal(ROUTE.includes(id), false, id));
});
test('LEAK Vercel game-modes.ts assertModeAvailable does not read Raid runs', () => {
  assert.equal(/raid/i.test(MODES), false, 'game-modes.ts still mentions raid');
});
SQL_FILES.forEach((f) => {
  test('LEAK SQL room_enter_once ignores Raid runs: ' + path.basename(f), () => {
    const sql = read(f), a = sql.indexOf('function public.room_enter_once');
    assert.ok(a > 0);
    const body = sql.slice(a, sql.indexOf('end; $$;', a));
    assert.equal(/raid/i.test(body), false, 'room_enter_once still references Raid');
    // unrelated rules must be kept exactly: training-room occupancy and active Arena run
    assert.ok(/training_rooms/.test(body) && /arena_runs/.test(body));
  });
});
test('LEAK bootstrap payloads (GAS + Vercel) do not advertise Raid-locked Minimon', () => {
  assert.equal(/raid/i.test(read('minimongame/Players.js')), false);
  const boot = between(ROUTE, 'inventory, team, roomIids', 'items: catalog.items');
  assert.ok(boot.length > 0 && !/raid/i.test(boot));
});
test('LEAK client Raid squad picker uses no cross-mode busy reason (training/hub/gc)', () => {
  const body = fnBody(read('minimongame/js_raid.html'), 'raidMonReason');
  assert.ok(body, 'raidMonReason not found');
  assert.equal(/minimonBusyReason/.test(body), false, 'raidMonReason still consults other modes');
});
test('LEAK client js_core.html: busy-id merge and bootSig have no Raid input', () => {
  const core = read('minimongame/js_core.html');
  assert.equal(/raidIids/.test(core), false);
  assert.equal(/function isRaidLocked/.test(core), false);
});

// ---------------------------------------------------------------------------------------------------------
// 2. mode -> Raid direction: Raid start must not consult Training Room / Hub / Global Champion / other modes
// ---------------------------------------------------------------------------------------------------------
test('START(Vercel) raidStart branch calls no cross-mode guard', () => {
  const branch = between(ROUTE, "if (fn === 'raidStart')", "if (fn === 'raidRecall')");
  assert.ok(branch.length > 200);
  ['assertNotBusyInRoom', 'assertHubUnlocked', 'assertGcUnlocked', 'assertRpgUnlocked', 'assertModeAvailable', 'gc_pool', 'reward_hub', 'training_rooms'].forEach((id) => assert.equal(branch.includes(id), false, 'raidStart uses ' + id));
});

function gasStartHarness(over) {
  over = over || {};
  const calls = [], rows = [];
  const mons = [{ instanceId: 'i1', minimonId: 'S1', nickname: 'One', level: 5, hp: 100, atk: 10, def: 10, satk: 10, sdef: 10, spe: 10, crit: 0, grow: {}, restUntil: 0, restSev: 0, holdItem: '', status: 'Live' },
    { instanceId: 'i2', minimonId: 'S1', nickname: 'Two', level: 6, hp: 110, atk: 11, def: 11, satk: 11, sdef: 11, spe: 11, crit: 0, grow: {}, restUntil: 0, restSev: 0, holdItem: '', status: 'Live' }];
  let activeNow = over.active ? { v: ['R0', 'P1', 'seed', 1, 600, 0, '[]', 0, 'Active', 0, ''], sh: {}, row: 2 } : null;
  const stubs = {
    run_: (fn) => fn(), auth_: () => 'P1', withLock_: (fn) => fn(),
    clamp_: (v, a, b) => Math.min(b, Math.max(a, v)), num_: (v, d) => { const x = parseFloat(v); return isFinite(x) ? x : d; },
    minimonList_: () => [{ id: 'S1', ten: 'Mon' }], inventoryList_: () => mons, moveList_: () => [], rpgScaled: (s) => s,
    // every cross-mode guard is armed to throw: a Raid start that touches any of them must fail
    assertNotInRoom_: () => { calls.push('assertNotInRoom_'); throw new Error('ROOM-LOCK'); },
    hubGuard_: () => { calls.push('hubGuard_'); throw new Error('HUB-OR-GC-LOCK'); },
    gcLocked_: () => { calls.push('gcLocked_'); return true; }, hubPendingFor_: () => { calls.push('hubPendingFor_'); return true; },
    Utilities: { getUuid: () => 'uuid-1', formatDate: () => '20261220' },
  };
  const ctx = sandbox(['minimongame/Raid.js'], stubs);
  ctx.raidCfg_ = () => ({ on: true, minSec: 600, maxSec: 3600, squad: 2, hpMul: 1, atkMul: 1, defMul: 1, intervalSec: 60, keepOnWipe: 0.5 });
  ctx.raidUsedToday_ = () => [];   // RAID-03 daily turn is covered in RaidSettlement.selftest.cjs
  ctx.raidSheet_ = (name) => ({ appendRow: (r) => { if (name === 'RaidMonDaily') return; rows.push(r); activeNow = { v: r, sh: {}, row: 2 }; } });
  ctx.raidActive_ = () => activeNow;
  ctx.raidView_ = () => ({ ok: true });
  return { ctx, calls, rows };
}
test('START(GAS) raidStart succeeds even when Room/Hub/GC guards would throw, and never calls them', () => {
  const h = gasStartHarness();
  const r = h.ctx.raidStart('tok', ['i1', 'i2'], 600, 0);
  assert.equal(r.success, true);
  assert.deepEqual(h.calls, []);
  assert.equal(h.rows.length, 1);
});
test('START(GAS) run snapshot carries the squad that was chosen (no lock side effects on the Minimon)', () => {
  const h = gasStartHarness();
  h.ctx.raidStart('tok', ['i1', 'i2'], 600, 0);
  const squad = JSON.parse(h.rows[0][6]);
  assert.deepEqual(squad.map((u) => u.id), ['i1', 'i2']);
});

// ---------------------------------------------------------------------------------------------------------
// 3. Raid -> other modes direction (the shared guards must stay in force for their OWN reasons only)
// ---------------------------------------------------------------------------------------------------------
test('GUARD(GAS) assertNotInRoom_ is not affected by an active Raid squad', () => {
  const ctx = sandbox(['minimongame/TrainingRoom.js'], { SH: { ROOMP: 'RoomP' }, sheet_: () => { throw new Error('no room sheet'); }, raidLocked_: () => true });
  assert.equal(throwsMsg(() => ctx.assertNotInRoom_('P1', 'i1')), null);
});
test('GUARD(GAS) assertNotInRoom_ still rejects a Minimon that is in a Training Room (unrelated rule kept)', () => {
  const ctx = sandbox(['minimongame/TrainingRoom.js'], { SH: { ROOMP: 'RoomP' }, sheet_: () => ({}), raidLocked_: () => false });
  ctx.roomOf_ = () => ({ trans: false });
  assert.match(throwsMsg(() => ctx.assertNotInRoom_('P1', 'i1')) || '', /Phòng huấn luyện/);
  ctx.roomOf_ = () => ({ trans: true });
  assert.match(throwsMsg(() => ctx.assertNotInRoom_('P1', 'i1')) || '', /vận chuyển/);
});
test('GUARD(GAS) hubGuard_ is not affected by an active Raid squad', () => {
  const ctx = sandbox(['minimongame/TransportCenter.js'], { raidLocked_: () => true });
  ctx.hubPendingFor_ = () => false; ctx.gcLocked_ = () => false;
  assert.equal(throwsMsg(() => ctx.hubGuard_('P1', 'i1')), null);
});
test('GUARD(GAS) hubGuard_ still rejects Hub-pending and Global-Champion-pool Minimon for OTHER modes (unrelated rules kept)', () => {
  const ctx = sandbox(['minimongame/TransportCenter.js'], {});
  ctx.hubPendingFor_ = () => true; ctx.gcLocked_ = () => false;
  assert.match(throwsMsg(() => ctx.hubGuard_('P1', 'i1')) || '', /Trung tâm vận chuyển/);
  ctx.hubPendingFor_ = () => false; ctx.gcLocked_ = () => true;
  assert.match(throwsMsg(() => ctx.hubGuard_('P1', 'i1')) || '', /Global Champion/);
});

const nodeMajor = Number(process.versions.node.split('.')[0]);
function runModeAvailable(raidSquad, rooms) {
  const src = fnBody(MODES, 'assertModeAvailable');
  assert.ok(src, 'assertModeAvailable not found');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'raid-ind-'));
  const file = path.join(dir, 'case.mts');
  fs.writeFileSync(file, src + `
function chain(result: any) { const c: any = { select: () => c, eq: () => c, maybeSingle: () => Promise.resolve(result), then: (res: any, rej: any) => Promise.resolve(result).then(res, rej) }; return c; }
const db: any = { from: (t: string) => t === 'raid_runs' ? chain({ data: ${JSON.stringify(raidSquad ? { squad: raidSquad } : null)}, error: null }) : chain({ data: ${JSON.stringify(rooms || [])}, error: null }) };
assertModeAvailable(db, 'P1', ['i1']).then(() => console.log('OK'), (e: any) => console.log('ERR:' + e.message));
`);
  try {
    const r = cp.spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', file], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
if (nodeMajor >= 22) {
  test('GUARD(Vercel) assertModeAvailable (RPG/Static/TD) is not affected by an active Raid squad', () => {
    assert.equal(runModeAvailable([{ id: 'i1' }], []), 'OK');
  });
  test('GUARD(Vercel) assertModeAvailable still rejects Minimon in a Training Room / in transit (unrelated rules kept)', () => {
    assert.match(runModeAvailable(null, [{ slots: [{ iid: 'i1' }], transport: [] }]), /^ERR:.*Phòng tập/);
    assert.match(runModeAvailable(null, [{ slots: [], transport: [{ i: 'i1' }] }]), /^ERR:.*vận chuyển/);
  });
} else {
  test.skip('GUARD(Vercel) assertModeAvailable behaviour tests', 'needs Node >= 22 for --experimental-strip-types');
}

// ---------------------------------------------------------------------------------------------------------
// 4. Raid keeps ITS OWN lock: one active run per player, a new run only after the previous reward was claimed
// ---------------------------------------------------------------------------------------------------------
test('OWN-LOCK(GAS) a second raidStart is refused while the previous run is unclaimed', () => {
  const h = gasStartHarness({ active: true });
  assert.match(throwsMsg(() => h.ctx.raidStart('tok', ['i1', 'i2'], 600, 0)) || '', /chưa nhận thưởng/);
  assert.equal(h.rows.length, 0);
});
test('OWN-LOCK(GAS) after a first start, an immediate second start is refused (no duplicate active run)', () => {
  const h = gasStartHarness();
  h.ctx.raidStart('tok', ['i1', 'i2'], 600, 0);
  assert.match(throwsMsg(() => h.ctx.raidStart('tok', ['i1', 'i2'], 600, 0)) || '', /chưa nhận thưởng/);
  assert.equal(h.rows.length, 1);
});
test('OWN-LOCK(GAS) the only status that frees the slot is Claimed (raidActive_ looks for "Active")', () => {
  const src = fnBody(read('minimongame/Raid.js'), 'raidActive_');
  assert.ok(/'Active'/.test(src));
});
SQL_FILES.slice(0, 2).forEach((f) => {
  test('OWN-LOCK(SQL) raid_start_once refuses a new run while one is Active: ' + path.basename(f), () => {
    const sql = read(f), a = sql.indexOf('function public.raid_start_once'), body = sql.slice(a, sql.indexOf('end; $$;', a));
    assert.ok(/from public\.raid_runs where player_id=p_player_id and status='Active'/.test(body));
    assert.ok(/chưa nhận thưởng/.test(body));
  });
});
test('OWN-LOCK(SQL) schema keeps the unique "one Active run per player" index and a status check of Active/Claimed', () => {
  const sql = read('vercel-app/supabase/schema.sql');
  assert.ok(/create unique index if not exists raid_runs_one_active_idx on public\.raid_runs\(player_id\) where status='Active'/.test(sql));
  assert.ok(/status in \('Active','Claimed'\)/.test(sql));
});
test('OWN-LOCK(Vercel) raidStart delegates to the atomic raid_start_once RPC', () => {
  assert.ok(between(ROUTE, "if (fn === 'raidStart')", "if (fn === 'raidRecall')").includes("db.rpc('raid_start_once'"));
});
test('OWN-LOCK(SQL) claiming is idempotent: a Claimed run returns the saved response with duplicate:true', () => {
  const sql = read('vercel-app/supabase/schema.sql'), a = sql.indexOf('function public.raid_claim_once'), body = sql.slice(a, sql.indexOf('end; $$;', a));
  assert.ok(/status='Claimed'/.test(body) && /duplicate/.test(body) && /for update/.test(body));
});

suite.finish();
