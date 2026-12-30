# Current Handoff

**Updated:** 2026-12-30. Verify live GitHub/source/runtime before implementation.

## Governance and numbering
- Major tasks use permanent sequential four-digit codes; small work uses Minitask codes in `project_tracking/MINITASK_LOG.md`.
- Canonical crosswalk: `project_tracking/TASKS/README.md`. Next available major code: `#0031`; next Minitask: `Minitask #0003`.
- Owner acceptance is distinct from test evidence. NOT RUN never becomes PASS. No merge/deploy/publish without explicit approval.

## Recently completed and archived
- **#0022** Task-code migration and completion package — PR #71 merged 26/12/2026.
- **#0024, #0026, #0027, #0028, #0029** — Owner confirmed complete 30/12/2026.
- **#0025** — Owner accepted 27/12/2026.
- Individual dossiers #0024–#0029 and the combined completion record are in `project_tracking/TASKS/COMPLETED/`.
- Existing QA limitations remain unchanged; Owner acceptance does not convert NOT RUN into PASS.

## Other completed records
- #0001–#0008, #0011–#0012, #0016–#0018, #0020–#0023 are recorded in the canonical task register and completion archive. See `project_tracking/TASKS/README.md`.

## Active work
- **#0009** 1vs1 / Issue #47.
- **#0010** Global Champion / Issue #48.
- **#0013** Tower Defense / Issue #51.
- **#0014** Dungeon / Issue #52 — tạm hoàn thành 30/12/2026; runtime GAS/mobile/Supabase NOT RUN. Xem `project_tracking/TASKS/#0014-Dungeon-bao-cao-tam.md`.
- **#0015** Complete Minimon Movesets / TASK-0028 / Issue #65; Phase A and QA pending.
- **#0019** Raid pixel atlas / TASK-0027 planned.
- **#0030** Explorer / Issue #73; open, not started. Key cooldown 60 minutes; no Minimon lock or cross-mode exclusivity. Cooldown anchor remains open for discovery. Sequential Leader Movement+Action then Partner Movement+Action; max 5 steps per movement; Chest consumes Action. Terrain drawing specs deferred.

## Manual testing
Official log: `project_tracking/MANUAL_TEST_LOG.md`. Keep GAS and Vercel records separate; record timestamp, platform, mode/screen, version, steps, expected/actual, result and evidence. Retests append records.

## Learn data
`Learn` is authoritative for eligibility; A-D are data and E-F formulas must not be overwritten. Current/inherited basic moves derive from Minimon + Evolution; do not reintroduce b/y rows. Read `project_knowledge/05_MOVE_LEARNING.md` and the decision log before changing Learn.

## Next-session prompt
Continue using this handoff and canonical task register. Assign the next unused major code to large work; use the Minitask log for small work. Verify source, branch, SHA and runtime. Distinguish Owner acceptance, source checks, unit tests, Gallery, gameplay and deployment. Do not invent gameplay rules/data or merge/deploy without approval.
