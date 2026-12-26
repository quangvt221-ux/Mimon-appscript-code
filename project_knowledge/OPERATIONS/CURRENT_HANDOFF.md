# Current Handoff

**Updated:** 2026-12-26. Verify live GitHub/source/runtime before implementation.

## Governance and numbering
- Owner-approved convention effective 2026-12-26: major tasks use permanent sequential four-digit codes `#0001`, `#0002`, ...; small work uses `Minitask #0001`, ... in `project_tracking/MINITASK_LOG.md`.
- Canonical crosswalk: `project_tracking/TASKS/README.md`. Next available major code is `#0023`; next Minitask is `Minitask #0001`. GitHub Issue/PR numbers and legacy TASK-xxxx labels remain references and are not renumbered.
- Owner acceptance is distinct from test evidence. NOT RUN never becomes PASS. No merge/deploy/publish without explicit approval.

## Completed on Owner instruction — 2026-12-26
Full records: `project_tracking/TASKS/COMPLETED/COMPLETION-PACK-2026-12-26.md`.
| Project code | Scope | Legacy reference |
|---|---|---|
| #0001 | Weather System | TASK-0025 / Issue #56 |
| #0002 | Size Shift | TASK-0001 / Issue #2 |
| #0003 | Clone | TASK-0002 / Issue #3 |
| #0004 | Summon | TASK-0003 / Issue #7 |
| #0005 | UI direction / phased plan | TASK-0014 / PR #66 |
| #0006 | Mobile UI improvement | commit f62fa31 |
| #0007 | Arena Duel / VFX Lab | PR #70 / commit 91ec68e |

Previously accepted: #0020 Raid / TASK-0024 and #0021 Raid Canvas / TASK-0026. TASK-0027 pixel atlas remains planned.

## Active work
- **#0022 Task-code migration and completion package:** PR #71 is open; documentation updates are prepared on branch `docs/task-id-registry-and-completions-20261226`, not yet merged to `main`.
- **#0008–#0014:** Arena, 1vs1, Global Champion, RPG, Static/TS, TD and Dungeon (Issues #46–#52).
- **#0015:** Complete Minimon Movesets / TASK-0028 / Issue #65. Phase A; Node self-test execution, Vercel build/runtime, GAS/Vercel parity, gameplay QA and deployment checks pending.
- **#0016:** Move Learnset QA / MOVE-LEARNSET-001; runtime verification pending.
- **#0017:** Critical Hit rebuild / Issue #44 is closed on GitHub; this package has not re-audited its acceptance evidence.
- **#0018:** Asset load gate / ASSET-LOAD-001.
- **#0019:** Raid pixel atlas / TASK-0027 planned.

## Evidence boundaries
- Weather: owner-reported GAS push; Vercel Production READY and HTTP 200 on main commit 700691d. Live gameplay acceptance by mode was NOT RUN in the recorded verification.
- Size Shift: historic unit/Gallery reports retained; no test rerun claimed in this package.
- Clone: historic 103 unit-test PASS report and Gallery report; no independent multi-mode gameplay verification claimed.
- Summon: historic 102 unit-test PASS report, PR #6 merged; reported support scope Arena/1vs1/Global Champion only.
- UI direction: PR #66 is still open; prototype controls are not wired to game handlers.
- Mobile UI: commit f62fa31 expands RPG animated route scene on mobile.
- Duel/VFX Lab: PR #70 merged; actual GAS test was NOT RUN in the PR report. Owner accepts the defined scope.

## Manual testing
Official log: `project_tracking/MANUAL_TEST_LOG.md`. Keep GAS and Vercel records separate; record timestamp, platform, mode/screen, version, steps, expected/actual, result and evidence. Retests append records.

## Learn data
`Learn` is authoritative for eligibility; A-D are data and E-F formulas must not be overwritten. Current/inherited basic moves derive from Minimon + Evolution; do not reintroduce b/y rows. Read `project_knowledge/05_MOVE_LEARNING.md` and the decision log before changing Learn.

## Next-session prompt
Continue using this handoff and canonical task register. Assign the next unused major code to large work; use the Minitask log for small work. Verify source, branch, SHA and runtime. Distinguish Owner acceptance, source checks, unit tests, Gallery, gameplay and deployment. Do not invent gameplay rules/data or merge/deploy without approval.
