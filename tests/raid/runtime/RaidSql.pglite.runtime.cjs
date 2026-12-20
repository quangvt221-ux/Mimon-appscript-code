'use strict';
// RAID-02 runtime check of the REAL SQL (Postgres semantics) using PGlite = Postgres compiled to WASM.
// It is NOT Supabase: no auth/RLS/PostgREST, a single connection (so NO concurrency test), PGlite version may differ from Supabase's Postgres.
// It does execute the real plpgsql functions: room_enter_once, raid_start_once, raid_claim_once and the unique index.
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
  const variants = {
    'OLD  (schema before RAID-02)': { files: [oldSchema], expectRaidInRoom: false },
    'OLD + raid-independence-migration.sql': { files: [oldSchema, SQL('raid-independence-migration.sql')], expectRaidInRoom: true },
    'NEW  (branch schema.sql)': { files: [SQL('schema.sql')], expectRaidInRoom: true },
  };
  let failed = 0;
  const check = (label, ok, detail) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + label + (ok ? '' : '   <- ' + detail)); if (!ok) failed++; };
  for (const [name, v] of Object.entries(variants)) {
    console.log('\n== ' + name);
    const db = new PGlite();
    for (const r of ['anon', 'authenticated', 'service_role']) await db.exec('create role ' + r);
    for (const f of v.files) await db.exec(strip(f));
    const q = async (sql, p) => (await db.query(sql, p || [])).rows;
    const err = async (sql, p) => { try { await q(sql, p); return null; } catch (e) { return e.message; } };
    const P = (await q("insert into players(player_id,display_name,password_salt,password_hash) values('pl1','P','s','h') returning id"))[0].id;
    const M = []; for (let i = 0; i < 3; i++) M.push((await q("insert into player_minimon(player_id,minimon_id) values($1,'S1') returning instance_id", [P]))[0].instance_id);
    await q('insert into training_rooms(player_id,room_no) values($1,1)', [P]);
    const run = (n) => '00000000-0000-0000-0000-00000000000' + n;
    const start = (n, ids, p) => err("select raid_start_once($1,$2,'seed',600,0,$3::jsonb)", [P, run(n), JSON.stringify(ids.map((id) => ({ id })))]);
    const enter = (id) => err('select room_enter_once($1,1,$2,3,1)', [P, id]);

    check('raid_start_once succeeds for a fresh squad', (await start(1, [M[0], M[1]])) === null, 'start failed');
    const e2 = await enter(M[0]);
    check('room_enter_once for a Minimon in the ACTIVE Raid squad ' + (v.expectRaidInRoom ? 'is allowed' : 'is rejected (legacy behaviour)'),
      v.expectRaidInRoom ? e2 === null : /chế độ khác/.test(e2 || ''), String(e2));
    check('room_enter_once for a Minimon outside the Raid works', (await enter(M[2])) === null, 'unexpected error');
    check('Training-room occupancy rule kept (same Minimon again is rejected)', /phòng hoặc đang vận chuyển/.test((await enter(M[2])) || ''), 'rule lost');
    check('Raid own lock: second raid_start_once while run 1 is Active is rejected', /chưa nhận thưởng/.test((await start(2, [M[2]])) || ''), 'second run allowed');
    check('Raid own lock: unique index rejects a second Active row', /raid_runs_one_active_idx/.test((await err("insert into raid_runs(run_id,player_id,seed,duration_sec,squad) values($1,$2,'x',600,'[]'::jsonb)", [run(3), P])) || ''), 'index missing');
    await q("insert into arena_runs(player_id,stage_id) values($1,'ST1')", [P]);
    check('Arena-Active rule kept (room_enter_once rejected)', /chế độ khác/.test((await enter(M[1])) || ''), 'rule lost');
    await q("update arena_runs set status='Done' where player_id=$1", [P]);
    const claim = () => q("select raid_claim_once($1,$2,0,0,200,'LVUP','2026-12-20'::date,'{}'::jsonb,$3::jsonb) r", [P, run(1), JSON.stringify({ lootList: [], units: [] })]);
    const c1 = (await claim())[0].r, c2 = (await claim())[0].r;
    check('claim once succeeds', c1.success === true && !c1.duplicate, JSON.stringify(c1));
    check('claim twice returns the saved result with duplicate:true (idempotent)', c2.duplicate === true, JSON.stringify(c2));
    check('a new run can start only AFTER the claim — and with a Minimon that sits in a Training Room', (await start(2, [M[2]])) === null, 'new run refused after claim');
  }
  console.log('\n[RaidSql.pglite] ' + (failed ? failed + ' FAIL' : 'all PASS') + '  (PGlite, not Supabase; no concurrency)');
  process.exitCode = failed ? 1 : 0;
}
main().catch((e) => { console.log('ERROR ' + e.stack); process.exit(1); });
