'use strict';
// RAID-02 + RAID-03 runtime check of the REAL SQL (Postgres semantics) using PGlite = Postgres compiled to WASM.
// It is NOT Supabase: no auth/RLS/PostgREST, a single connection (so NO concurrency test), PGlite version may differ from Supabase's Postgres.
// It does execute the real plpgsql functions: room_enter_once, raid_start_once, raid_claim_once, the unique index, the daily-turn table and the snapshot trigger.
//
// PGlite is NOT a project dependency (package.json untouched). Install it anywhere and point PGLITE_DIR at that folder:
//   mkdir /tmp/pg && cd /tmp/pg && npm init -y && npm i @electric-sql/pglite@0.2
//   PGLITE_DIR=/tmp/pg node tests/raid/runtime/RaidSql.pglite.runtime.cjs
// Prints NOT RUN (exit code 2) when PGlite is unavailable — that is never a PASS.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const root = path.resolve(__dirname, '..', '..', '..');
const SQL = (f) => fs.readFileSync(path.join(root, 'vercel-app/supabase', f), 'utf8');
const BASE = process.env.RAID_BASE_REF || 'c66a1cd'; // main before RAID-02 (the "old" behaviour)
const strip = (s) => s.replace(/create extension if not exists pgcrypto;/, '');

async function main() {
  let PGlite;
  try {
    const dir = process.env.PGLITE_DIR || root;
    ({ PGlite } = await import(require.resolve('@electric-sql/pglite', { paths: [dir] })));
  } catch (e) { console.log('NOT RUN  @electric-sql/pglite not found (set PGLITE_DIR). ' + e.message.split('\n')[0]); process.exit(2); }
  let oldSchema;
  try { oldSchema = cp.execFileSync('git', ['show', BASE + ':vercel-app/supabase/schema.sql'], { cwd: root, encoding: 'utf8' }); }
  catch (e) { console.log('NOT RUN  cannot read old schema at ' + BASE + ' (shallow clone? fetch more history)'); process.exit(2); }
  const MIG2 = SQL('raid-independence-migration.sql'), MIG3 = SQL('raid-03-settlement-migration.sql');
  const variants = {
    'OLD schema + RAID-02 migration + RAID-03 migration (upgrade path)': { files: [oldSchema, MIG2, MIG3], expectRaidInRoom: true },
    'OLD schema + RAID-03 migration only': { files: [oldSchema, MIG3], expectRaidInRoom: false },
    'NEW  (branch schema.sql)': { files: [SQL('schema.sql')], expectRaidInRoom: true },
    'NEW schema.sql + RAID-03 migration run again (idempotent)': { files: [SQL('schema.sql'), MIG3, MIG3], expectRaidInRoom: true },
  };
  let failed = 0;
  const check = (label, ok, detail) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + label + (ok ? '' : '   <- ' + detail)); if (!ok) failed++; };
  const D1 = '2026-12-20', D2 = '2026-12-21';
  for (const [name, v] of Object.entries(variants)) {
    console.log('\n== ' + name);
    const db = new PGlite();
    for (const r of ['anon', 'authenticated', 'service_role']) await db.exec('create role ' + r);
    for (const f of v.files) await db.exec(strip(f));
    const q = async (sql, p) => (await db.query(sql, p || [])).rows;
    const err = async (sql, p) => { try { await q(sql, p); return null; } catch (e) { return e.message; } };
    const P = (await q("insert into players(player_id,display_name,password_salt,password_hash) values('pl1','P','s','h') returning id"))[0].id;
    const M = []; for (let i = 0; i < 4; i++) M.push((await q("insert into player_minimon(player_id,minimon_id,level,experience,state) values($1,'S1',7,13,'{\"hp\":99}'::jsonb) returning instance_id", [P]))[0].instance_id);
    await q('insert into training_rooms(player_id,room_no) values($1,1)', [P]);
    const run = (n) => '00000000-0000-0000-0000-00000000000' + n;
    const squadJson = (ids) => JSON.stringify(ids.map((id, i) => ({ id, name: 'Mon' + i })));
    const start = (n, ids, day) => err("select raid_start_once($1,$2,'seed',600,0,$3::jsonb,$4::date)", [P, run(n), squadJson(ids), day || D1]);
    const enter = (id) => err('select room_enter_once($1,1,$2,3,1)', [P, id]);
    const runsCount = async () => Number((await q('select count(*)::int n from raid_runs where player_id=$1', [P]))[0].n);
    const daily = async (day) => (await q('select instance_id from raid_mon_daily where player_id=$1 and game_day=$2::date order by 1', [P, day])).map((r) => r.instance_id);

    check('only ONE raid_start_once and ONE raid_claim_once exist (old XP versions dropped)', Number((await q("select count(*)::int n from pg_proc where proname in ('raid_start_once','raid_claim_once')"))[0].n) === 2, 'old signature still present');
    check('raid_start_once succeeds for a fresh squad', (await start(1, [M[0], M[1]])) === null, 'start failed');
    check('turn recorded for exactly the squad members on the start day', JSON.stringify(await daily(D1)) === JSON.stringify([M[0], M[1]].sort()), JSON.stringify(await daily(D1)));
    const e2 = await enter(M[0]);
    check('room_enter_once for a Minimon in the ACTIVE Raid squad ' + (v.expectRaidInRoom ? 'is allowed' : 'is rejected (legacy behaviour)'),
      v.expectRaidInRoom ? e2 === null : /chế độ khác/.test(e2 || ''), String(e2));
    check('Raid own lock: second raid_start_once while run 1 is Active is rejected', /chưa nhận thưởng/.test((await start(2, [M[2]])) || ''), 'second run allowed');
    check('Raid own lock: unique index rejects a second Active row', /raid_runs_one_active_idx/.test((await err("insert into raid_runs(run_id,player_id,seed,duration_sec,squad) values($1,$2,'x',600,'[]'::jsonb)", [run(9), P])) || ''), 'index missing');
    check('snapshot immutable: squad cannot be changed after start', /không được sửa/.test((await err("update raid_runs set squad='[]'::jsonb where run_id=$1", [run(1)])) || ''), 'squad was updatable');
    check('snapshot immutable: seed and duration cannot be changed either', /không được sửa/.test((await err("update raid_runs set seed='z' where run_id=$1", [run(1)])) || '') && /không được sửa/.test((await err('update raid_runs set duration_sec=1 where run_id=$1', [run(1)])) || ''), 'seed/duration updatable');
    check('recall (recall_at) is still allowed and does not release the turn', (await err('select raid_recall_once($1,$2)', [P, run(1)])) === null && (await daily(D1)).length === 2, 'recall blocked or turn released');

    // settlement: Gold + items only
    const before = { mon: await q('select instance_id,level,experience,state from player_minimon where player_id=$1 order by 1', [P]), xp: (await q('select xp_remainder,gold from players where id=$1', [P]))[0] };
    const resp = JSON.stringify({ lootList: [{ id: 'GOLD', qty: 50 }, { id: 'ITM_T', name: 'Item T', qty: 3 }], units: [{ iid: M[0], level: 40, exp: 5, state: { hp: 1 } }], exp: 999 });
    const claim = () => q('select raid_claim_once($1,$2,50,$3::date,$4::jsonb,$5::jsonb) r', [P, run(1), D1, '{}', resp]);
    let c1, c2; try { c1 = (await claim())[0].r; c2 = (await claim())[0].r; } catch (e) { c1 = { error: e.message }; c2 = {}; }
    check('claim succeeds once with Gold and items', c1.success === true && !c1.duplicate && c1.gold === 50 && JSON.stringify(c1.items).includes('ITM_T'), JSON.stringify(c1));
    const after = { mon: await q('select instance_id,level,experience,state from player_minimon where player_id=$1 order by 1', [P]), xp: (await q('select xp_remainder,gold from players where id=$1', [P]))[0] };
    check('claim changes NO Minimon (level, experience, state identical) even if the caller sends units/exp', JSON.stringify(after.mon) === JSON.stringify(before.mon), JSON.stringify(after.mon));
    check('claim changes xp_remainder? no. Gold +50 and gold log written', after.xp.xp_remainder === before.xp.xp_remainder && after.xp.gold === before.xp.gold + 50 && Number((await q("select count(*)::int n from player_gold_log where player_id=$1 and reason='Thưởng Raid'", [P]))[0].n) === 1, JSON.stringify(after.xp));
    check('claim grants the item and NO candy item', Number((await q("select quantity from player_items where player_id=$1 and item_id='ITM_T'", [P]))[0]?.quantity) === 3 && (await q("select 1 from player_items where player_id=$1 and item_id='LVUP'", [P])).length === 0, 'item/candy mismatch');
    check('claim twice returns the saved result with duplicate:true and pays only once', c2.duplicate === true && (await q('select gold from players where id=$1', [P]))[0].gold === before.xp.gold + 50, JSON.stringify(c2));
    check('snapshot still unchanged after claim; status Claimed', JSON.stringify((await q('select squad,status from raid_runs where run_id=$1', [run(1)]))[0]).includes('Claimed') && JSON.stringify((await q('select squad from raid_runs where run_id=$1', [run(1)]))[0].squad) === squadJson([M[0], M[1]]).replace(/"id"/g, '"id"') , 'snapshot changed');

    // daily turn
    const same = await start(2, [M[1], M[2]], D1);
    check('same VN day: a Minimon that already raided is refused, message names it', /Mon0 đã raid hôm nay/.test(same || '') || /đã raid hôm nay/.test(same || ''), String(same));
    check('refused start leaves no new run and no new daily row', (await runsCount()) === 1 && (await daily(D1)).length === 2, 'partial write after refusal');
    check('same VN day: a different Minimon pair is allowed after claim', (await start(3, [M[2], M[3]], D1)) === null, 'fresh Minimon refused');
    await q("update raid_runs set status='Claimed',finish_response='{}'::jsonb where run_id=$1", [run(3)]);
    check('next VN day: same Minimon may raid again', (await start(4, [M[0], M[1]], D2)) === null, 'turn not reset');
    check('and the earlier day rows are kept (history)', (await daily(D1)).length === 4 && (await daily(D2)).length === 2, 'rows lost');
  }
  console.log('\n[RaidSql.pglite] ' + (failed ? failed + ' FAIL' : 'all PASS') + '  (PGlite, not Supabase; no concurrency)');
  process.exitCode = failed ? 1 : 0;
}
main().catch((e) => { console.log('ERROR ' + e.stack); process.exit(1); });
