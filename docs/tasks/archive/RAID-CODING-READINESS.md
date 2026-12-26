# RAID CODING READINESS — PRE-FLIGHT HANDOFF

**Status:** EXECUTION GATE LIFTED — RAID-01 COMPLETE; RAID-02 CODE/SANDBOX COMPLETE, LIVE VALIDATION PENDING  
**Date:** 20 December 2026 (updated)  
**Repository:** `quangvt221-ux/Mimon-appscript-code`  
**Main baseline inspected:** `c66a1cd1b41f235a0ac48b014ee9ad8b74999e85` (post-Weather main at RAID-01 audit)  
**Parent task:** TASK-0024 / Issue #53  
**Dependency:** TASK-0025 / Issue #56 — Owner confirmed complete; gameplay acceptance remains NOT RUN.

> Historical pre-flight note: the original readiness review was prepared before TASK-0025 completion. Owner has since confirmed TASK-0025 complete, and implementation packages RAID-01/RAID-02 are now reported on `feature/raid-01-audit-tests`. This branch is not merged or deployed.

---

## Latest implementation evidence — 2026-12-20

- RAID-01 report: [RAID-01-AUDIT-REPORT.md](https://github.com/quangvt221-ux/Mimon-appscript-code/blob/feature/raid-01-audit-tests/docs/tasks/RAID-01-AUDIT-REPORT.md); deterministic harness **71 PASS / 0 FAIL**.
- RAID-02 report: [RAID-02-INDEPENDENCE-REPORT.md](https://github.com/quangvt221-ux/Mimon-appscript-code/blob/feature/raid-01-audit-tests/docs/tasks/RAID-02-INDEPENDENCE-REPORT.md); static/sandbox suite **28 PASS / 0 FAIL / 0 SKIP**.
- The branch has since been synced with `origin/main@cec177d` by merge `966abf7` (no conflict; no longer diverged) and includes runtime/client/SQL changes for RAID-02. Live GAS, Supabase, Vercel API, browser, gameplay and concurrency tests remain NOT RUN. The SQL migration is not confirmed applied.
- Do not merge/deploy until Owner review and live validation. RAID-03 has not started.

## 1. What is ready

### 1.1 Approved product constraints to preserve

- Raid is independent from Arena, 1vs1, Global Champion, RPG, TD, Dungeon, Static/TS, Training Room and Hub. Raid must not create a global Minimon busy lock or block other modes; other modes must not block Raid, except their own independent constraints unrelated to Raid.
- Raid has its own run/concurrency/settlement/claim guard.
- A Raid run uses an immutable start-time snapshot of its participating Minimon and relevant inputs. Changes made elsewhere after start do not rewrite the active run.
- Raid combat HP is Raid-local. Do not write Raid HP into shared persistent Minimon HP or let another mode's state overwrite the active Raid snapshot.
- Raid grants Gold and Items only. No player XP, Minimon XP, level progression, XP remainder/candy conversion or indirect XP reward.
- Gold/Items become pending Hub rewards and are claimable exactly once. Keep completed, pending and claimed states distinct.
- Event Log is the source of truth. The renderer only visualizes already-resolved log entries; it never calculates damage, survival, rewards or outcomes.
- Wild opponents are actual Minimon records, with real IDs, stats, types, legal moves and available sprites. Do not invent generic species or use emoji as the final creature art.
- Prefer the current Raid Canvas foundation and selectively reuse existing RPG `Adv*` assets/helpers. Do not import the whole RPG engine or its mutable state.
- Full / Summary / Skip presentation modes are required. Playback speed must not change simulation or rewards.
- No unapproved numerical balance values, IDs, reward rates, drop chances, weights or caps.

### 1.2 Raid event content prepared

Google Sheets tab `Raid` is now the management catalog:
- 200 event rows, 10 families × 20 rows each.
- 200 unique EventIDs; no duplicates found on read-back.
- Every row has an animation template, variant, scene cue, opening, beats, camera direction, duration range, loop policy and visual-only Event Log authority.
- All 200 rows have `Enabled = 0`.
- Gameplay weights, difficulty bands, progress gates and asset IDs remain blank where they require verified data or Owner approval.
- The sheet is a design/management catalog, not yet the runtime source. Current runtime still reads the legacy `RaidEvents`, `RaidConfig`, `RaidItems` and `RaidEnemies` tabs. Do not silently point runtime at the new tab until the new schema is deliberately mapped and validated.

Google Sheet: https://docs.google.com/spreadsheets/d/1Ql9KiPPXTg1Fq5542O3d7vOiSieX_od49AWSRY99mr0/edit?gid=75831389#gid=75831389

### 1.3 Existing static design artifacts on main

- `docs/tasks/TASK-0024-RAID-COMBAT-AND-EVENTS.md`
- `docs/tasks/RAID-EVENT-CATALOG-01.jsonl` through `RAID-EVENT-CATALOG-04.jsonl` — 200 records total.
- `docs/tasks/RAID-EVENT-CONFIG.json`
- `docs/tasks/RAID-EVENT-ANIMATION-DESIGN.md`
- `docs/tasks/RAID-EVENT-ANIMATION-MAP.jsonl` — 200 mappings.

The catalogs and config are proposals, not permission to activate the values in runtime. The event interval / outbound-return timing and combat proportions in those design artifacts remain subject to the approval status recorded in TASK-0024.

---

## 2. Source-backed current implementation map

The following file hashes were fetched from `main` for this pre-flight. Re-check after TASK-0025 merges because the base may change.

| Area | File | Inspected blob SHA | Current responsibility / finding |
|---|---|---|---|
| GAS Raid service | `minimongame/Raid.js` | `c339c2b0bbecdd5c254d4c7edbb5ccd23584d0e1` | Start, view, recall and claim; reads legacy Raid sheets; writes RaidRun/RaidDaily in PlayerInfo. |
| Shared Raid simulation | `minimongame/Raidengine.js` | `48eb1370945195b8744de9cc8cee9d83b88ed05f` | Pure JS deterministic simulation; same SHA as Vercel Raid engine at this baseline. |
| Raid renderer/UI | `minimongame/js_raid.html` | `86cb2c8ced765f5390808263484199e23c601ab7` | Canvas scene, Forest/Bridge/Cave environment assets, event playback and Raid UI. Enemy visuals currently resolve to emoji via name regex. |
| Vercel Raid engine | `vercel-app/src/lib/raid-engine.js` | `48eb1370945195b8744de9cc8cee9d83b88ed05f` | Identical source blob to GAS Raidengine.js at this baseline. |
| Vercel API | `vercel-app/src/app/api/call/route.ts` | `6d7cb4ecaffb4fab9287bd6baf0b278b8d8293a6` | `raidInfo`, `raidStart`, `raidRecall`, `raidClaim` API branches. |
| Vercel mode guards | `vercel-app/src/lib/game-modes.ts` | `c4bf239d6e5dc3d70fce91f372ce5e6116166181` | `assertModeAvailable` checks active Raid squad IDs and blocks use in RPG/TS/TD paths that call it. |
| Vercel SQL | `vercel-app/supabase/schema.sql` | `37f4623c6e954dd0ce80642ac63ad115f5902258` | Raid tables and start/recall/claim RPCs; active-run uniqueness and claim transaction exist, but claim still writes XP/Minimon progression. |
| Sheets catalog loader | `vercel-app/src/lib/google-sheets.ts` | `fe6e387b1a2b94ad7d5390ea476bd7a5c5a15cca` | Catalog loading; verify Raid tab mapping after the gate before adding a new parser. |
| GAS mode guard / room | `minimongame/TrainingRoom.js` | `8659968b306a94cb5dbd594bb480d3bc54f63b17` | `assertNotInRoom_` calls `raidLocked_`; Room entry uses this guard. |
| GAS Arena start | `minimongame/Stages.js` | `5dc23c91830b38e037757c0872b9ae996497400d` | Arena start checks room availability; trace all other Raid lock consumers before changing. |
| Damage Core | `minimongame/DamageCore.js` | `3e706ec4bfeec214d3429d599783bfbac41b1f1e` | Shared typed damage contract. Reuse only through an explicit Raid adapter; do not change the core contract as a Raid shortcut. |
| Arena battle | `minimongame/js_battle.html` | `270f3c1a623e2278f4256eb3fd9323dda6560009` | Existing battle lifecycle, unit/move helpers and Damage Core adapter references; not automatically a drop-in Raid simulator. |
| Action battle | `minimongame/js_action.html` | `ffe9c64162018edb55baa08a15ee90a76b494fe1` | Existing real-time action combat helpers; assess reuse only after mapping its runtime dependencies. |

### Confirmed technical gaps / conflicts

1. **XP violates the approved Raid reward rule.**
   - GAS `Raidengine.js` default config includes `expPerLv`; enemy victory increments `S.exp`.
   - GAS `Raid.js` claim divides Raid EXP among the squad and calls `hubApply_` with XP.
   - Vercel `route.ts` Raid claim calculates XP, levels, stat gains and rest state.
   - Vercel SQL `raid_claim_once` accepts XP parameters, updates `player_minimon.level/experience/state`, converts XP remainder to candy and updates the player XP remainder.
   - Remove all Raid XP and indirect level-up paths from both runtimes as part of the approved implementation. Do not merely hide the XP display.

2. **Cross-mode coupling violates Raid independence.**
   - GAS `Raid.js` exposes `raidLocked_`; `TrainingRoom.js` `assertNotInRoom_` calls it; Arena and other consumers must be enumerated after the gate.
   - GAS `raidStart` currently calls `assertNotInRoom_` and `hubGuard_`.
   - Vercel `game-modes.ts` `assertModeAvailable` reads active Raid squad IDs and rejects those IDs for callers.
   - Vercel SQL `room_enter_once` rejects Minimon found in an active Raid squad.
   - Vercel Raid start also checks room, Hub and Global Champion guards. Re-evaluate each guard against the Owner's independence rule; preserve unrelated room/Hub/GC rules only where they independently apply.
   - Test both directions for every mode at service/API/database level, not just the UI.

3. **Current encounter simulation is generic, not actual Minimon battle.**
   - `Raidengine.js` uses generic HP/ATK/DEF base-plus-level formulas and generic enemy-name pools.
   - It does not resolve Creep from the actual Minimon catalog, type chart and legal Move data as required by the approved direction.
   - The new combat resolver must consume real Minimon/Move/Type data and produce a deterministic, auditable result. Use the existing Damage Core contract only if the Raid adapter can satisfy its request and defense contracts without changing core semantics.

4. **Current renderer uses emoji as opponent/prop visuals.**
   - `js_raid.html` maps enemy names to emoji in `fogFoe()` and draws those glyphs.
   - Existing Adv* environment assets are already used for Forest, Bridge and Cave. Keep and extend the existing Canvas base; render real Minimon sprites for player squad and Creep.
   - The prepared animation map is presentation metadata only; do not let it become an alternate outcome resolver.

5. **Event data schemas are not yet connected.**
   - Runtime `RaidEngine.parseSheets()` expects the legacy `RaidEvents` fields: Id, Type, Weight, Enabled, Params, Text, Name, plus legacy config/items/enemies sheets.
   - New management tab `Raid` has the new EventID / EventFamily / EffectType / EffectParams / animation columns. It is currently not read by the runtime.
   - Design and validate an explicit mapper/registry. Keep all rows disabled until approved weights and eligibility values are supplied.

6. **Timing model needs replacement.**
   - Current engine default event interval is 60 seconds and simulates one duration window; it does not implement the proposed equal-duration outbound and return legs with the same number of Event checks.
   - The 120-second event interval and outbound/return choices in the design artifacts are proposals until Owner approval. Keep them out of runtime until confirmed.

7. **Settlement robustness differs by runtime.**
   - Vercel SQL `raid_claim_once` uses a transaction, row locks and a unique active-run index; retain atomic/idempotent settlement while removing XP writes.
   - GAS claim performs daily-cap writes, inventory/rest changes, Hub application and RaidRun status update through sequential Sheet operations under a script lock. A mid-settlement failure can leave partial writes. Design an idempotent claim ledger / recovery boundary before editing this flow.
   - Current run status is effectively Active until claim, then Claimed. Define and test Completed/Pending Hub/Claimed semantics without allowing a second active run to bypass an unclaimed reward.

8. **No Raid-specific automated test files were present in `tests/` at this baseline.**
   - Existing files listed: `ArenaDamageRegression.selftest.cjs`, `DamageCore.selftest.cjs`, `OtherModesDamageRegression.selftest.cjs`.
   - Add deterministic Raid engine tests and persistence/guard tests; do not count existing Damage Core tests as Raid acceptance.

---

## 3. Runtime data contract plan

### Management catalog

- The new `Raid` tab is the authoring/management catalog.
- Event identity is `EventID`; do not generate new IDs in runtime.
- `EffectType` selects a typed resolver; `EffectParams` is JSON data, validated against that resolver's schema.
- `AnimationTemplate`, `AnimationVariant`, `SceneCue`, `Opening`, `AnimationBeats`, camera and duration fields are presentation metadata only.
- `DataAuthority` must remain `VISUAL_ONLY_READ_EVENT_LOG`.
- `ReviewStatus` distinguishes proposal/design states from approved states.
- `Enabled` must remain 0 until Owner-approved values and tests exist.
- `Weight`, difficulty, progress gates, rarity and asset IDs must be validated before an event can be activated.
- Do not store gameplay outcomes in animation fields or allow renderer code to infer results from prose.

### Runtime log contract (to finalize during Raid-01 after gate)

Every resolved entry should carry, at minimum:
- runId, seed, sequence, elapsed time / leg / step;
- EventID, family and resolver version;
- exact random rolls / selected branch required to reproduce the result;
- participant instance IDs and start-snapshot references;
- selected Creep Minimon IDs, levels and combat snapshots where applicable;
- resolved combat actions / move IDs / type multipliers / damage / HP deltas;
- reward deltas by stable Gold/Item IDs;
- final outcome and presentation keys;
- enough version information to replay old logs without re-resolving against a changed catalog.

The exact payload must be agreed against the existing GAS and Vercel persistence structures before schema changes.

---

## 4. Implementation sequence (TASK-0025 gate đã được gỡ)

Do not skip the post-Weather sync/discovery step (completed in RAID-01; later syncs use merge, never reset/force-push). The gate may change shared code.

### Gate 0 — post-Weather base đã được xác minh trong RAID-01
- Owner đã xác nhận TASK-0025 hoàn thành; hồ sơ TASK-0025 ghi nhận GAS do Owner push và Vercel Production HTTP 200. Gameplay acceptance vẫn NOT RUN.
- RAID-01 ghi nhận `main` tại `c66a1cd1b41f235a0ac48b014ee9ad8b74999e85`; không có file Raid nào đổi so với baseline được đối chiếu.
- Không dùng SHA này làm base cho thay đổi mới nếu `main` đã tiến lên; luôn fetch latest main trước khi tạo branch/commit mới.

### Raid-01 — source contract and test harness
- Record the exact GAS/Vercel endpoints, persistence schemas, lock consumers, renderer entry points and catalog loaders.
- Add RaidEngine deterministic tests before refactoring; capture legacy behavior as characterization tests where useful.
- Create a baseline for same seed + same squad + same catalog => same ordered event log.

### Raid-02 — independence and Raid-only concurrency
- Remove Raid participation from shared/global Minimon-busy decisions in both directions.
- Preserve Raid-only one-active-run / concurrent-start / duplicate-claim protection.
- Audit Arena, 1vs1, Global Champion pool membership and active battle separately, RPG, Dungeon, TD, Static/TS, Training Room and Hub.
- Do not relax unrelated restrictions (e.g. a Minimon already in a Training Room) unless the Owner's explicit independence rule requires that exact behavior to change.

### Raid-03 — immutable snapshot and reward settlement
- Snapshot every input the Raid resolver uses at start: stable instance/species IDs, level, actual relevant stats, type, legal equipped moves, ability, held item and any other applied modifiers, plus run config/catalog versions.
- Use the snapshot throughout the run; no shared persistent HP/rest/XP/level/stat mutation from Raid.
- Gold/Items only, pending in Hub.
- Keep atomic/idempotent claim. For GAS, design retry/recovery so a failure between inventory, Hub and RaidRun writes cannot duplicate or lose a reward.
- Define run states and claim lifecycle explicitly.

### Raid-04 — actual Minimon combat resolver
- Replace generic enemy formulas with real Creep species data, level scaling and actual move/type data.
- Use deterministic RNG and record rolls.
- Build a Raid-specific battle adapter. Reuse Damage Core only with valid typed requests and defense handlers; do not rewrite Damage Core.
- Test one-v-one, group, elite and ambush; victory, attrition, escape, wipe and malformed/missing catalog data.

### Raid-05 — event catalog adapter and resolver registry
- Map the `Raid` tab schema to runtime objects with strict validation.
- Implement family/resolver contracts for the 10 prepared families.
- Keep disabled/unapproved events out of weighted selection.
- Do not infer numeric weights or gameplay effects from empty fields or animation prose.
- Preserve backward compatibility or plan an explicit migration from legacy RaidEvents; do not run two sources of truth.

### Raid-06 — outbound/return schedule and balance
- Implement the Owner-approved event cadence, outbound/return durations, equal event-check count and auto-return.
- Calibrate difficulty using verified Minimon data and measured run logs.
- Add low-level survivability protection and reward caps only after the Owner approves the exact model/values.
- Verify rewards do not depend on playback mode/speed.

### Raid-07 — Canvas scenes and animation playback
- Reuse the existing Raid Canvas and existing Adv* asset cache/loaders.
- Render real Minimon sprites for player and Creep; use event-specific variants from the animation map.
- Add environment transitions, event objects, weather/lighting and VFX as isolated layers.
- Add Full / Summary / Skip; playback interruption/reconnect must never rerun resolution or settlement.
- Missing asset fallback, mobile frame/particle limits and cleanup are required.

### Raid-08 — integration, regression and release evidence
- Run unit, deterministic replay, API, SQL/RPC, persistence, cross-mode, browser/mobile and actual gameplay tests separately.
- Verify GAS and Vercel outcomes for identical approved snapshot/config where both runtimes are supported.
- Verify duplicate/concurrent claim, refresh/reconnect, background/foreground, timeout, recall, wipe, missing assets and malformed data.
- Build/preview/deployment checks are separate; no merge or deploy without separate Owner approval.

---

## 5. Acceptance checklist prepared

### Independence
- [ ] Every mode can start/use the same Minimon while Raid is active, consistent with its own rules.
- [ ] Raid can start while other unrelated modes are active.
- [ ] Raid internal duplicate start / concurrent start / duplicate settlement / duplicate claim are blocked.
- [ ] No Raid lock leaks into shared Minimon availability or unrelated mode UI/API/SQL.

### Snapshot and economy
- [ ] Active run is unchanged by post-start level/stat/equipment/move/ability changes elsewhere.
- [ ] Raid does not write shared Minimon HP, rest, XP, level or stat growth.
- [ ] Only Gold and Items are awarded.
- [ ] Rewards are pending in Hub and claim once only.
- [ ] Interrupted settlement can safely retry without loss or duplication.

### Simulation and events
- [ ] Real Minimon IDs, stats, types and legal Move IDs are used.
- [ ] Seeded deterministic simulation reproduces the same log.
- [ ] Event selection ignores disabled/unapproved/invalid rows.
- [ ] Combat / non-combat / event branches produce explicit log outcomes.
- [ ] No numeric balance value is activated without approval.

### Presentation
- [ ] Real Minimon sprites render for party and Creep.
- [ ] Animation only reads Event Log; Full/Summary/Skip produce identical gameplay/reward outcomes.
- [ ] Missing assets, interrupted playback and reconnect are safe.
- [ ] Canvas/particles/assets clean up and remain within mobile budgets.

### Evidence and release
- [ ] GAS and Vercel results reported separately.
- [ ] Unit, integration, SQL, persistence, browser, gameplay, cross-mode regression and deployment checks are separately labeled.
- [ ] NOT RUN is never reported as PASS.
- [ ] Owner acceptance and merge/deploy authorization are recorded separately.

---

## 6. Decisions still requiring Owner approval

These are not blockers to preparing architecture or test scaffolding, but they must be resolved before activating the affected gameplay behavior:

1. Exact final event interval and outbound/return duration choices (current 120s / equal-leg model is still a design proposal).
2. Combat share and event weights / anti-repeat rules.
3. Creep level selection, stat scaling, group size and level-band curve.
4. Low-level protection model and wipe consequences.
5. Gold/Item reward formula, per-run/day caps, item pool and loss-on-wipe rules.
6. Which Rest, Hazard, Buff, Route and Mystery events are cosmetic-only versus gameplay-affecting.
7. Whether any persistent recovery/rest consequence remains at all; default implementation direction is Raid-local HP and no shared Minimon state mutation.
8. Initial environment order and any asset gaps after source-backed asset inventory.
9. Whether fast-forward is included in the first release or Full/Summary/Skip is sufficient.

Do not fill these gaps with guesses. Use measured baseline data and show a concise decision table to the Owner.

---

## 7. Ready-to-send coding-agent instruction after the gate

> Continue TASK-0024 Raid only after the Owner has explicitly confirmed TASK-0025 Weather is complete. First fetch latest main and re-check the shared files changed by Weather. Use `docs/tasks/RAID-CODING-READINESS.md` and `docs/tasks/TASK-0024-RAID-COMBAT-AND-EVENTS.md` as the handoff. Do not assume this pre-flight SHA is still current.
>
> Start with Raid-01 source/contract verification and deterministic RaidEngine tests. Then implement in the order Raid-02 independence, Raid-03 snapshot/reward integrity, Raid-04 real Minimon combat, Raid-05 event catalog adapter, Raid-06 approved timing/balance, Raid-07 Canvas playback and Raid-08 QA. Do not combine unrelated refactors.
>
> Preserve the Owner's rules: Raid independent from other modes; Raid-local HP; immutable start snapshot; Gold/Items only; no XP or Minimon progression; Hub pending reward; atomic/idempotent claim; Event Log is the sole gameplay truth; animation is visual-only. Do not activate any event with blank/unapproved weights or gameplay parameters.
>
> Report base SHA, branch, changed files/functions, confirmed/unknown behavior, tests PASS/FAIL/NOT RUN, actual gameplay evidence, risks, commit/PR and deployment status. Do not merge or deploy without explicit Owner approval.

---

## 8. Historical gate status (superseded by 20/12/2026 update)

- TASK-0025 Issue #56: OPEN at last live check.
- TASK-0025 file: IN PROGRESS — discovery/read-only; no independent Weather acceptance evidence recorded.
- TASK-0024 Issue #53: OPEN.
- Raid tab: 200 prepared records; all disabled.
- Raid runtime/code: unchanged by this pre-flight.
- Next allowed action: continue planning/read-only verification.
- First implementation action: only after explicit Owner confirmation that TASK-0025 is complete.


## 9. Current status — 2026-12-20

- TASK-0025 đã được Owner xác nhận hoàn thành; gameplay acceptance Weather vẫn NOT RUN.
- RAID-01: audit + deterministic harness hoàn tất, 71 PASS / 0 FAIL.
- RAID-02: code + static/sandbox test hoàn tất theo báo cáo, 28 PASS / 0 FAIL / 0 SKIP; live GAS/Supabase/API/browser/gameplay/concurrency NOT RUN.
- Branch: `feature/raid-01-audit-tests`, đã đồng bộ `origin/main` bằng merge `966abf7` (không conflict), chưa merge/deploy.
- Migration `vercel-app/supabase/raid-independence-migration.sql` chưa có bằng chứng đã chạy trên Supabase thật.
- RAID-03 chưa bắt đầu; không tự chuyển bước trước Owner review.
