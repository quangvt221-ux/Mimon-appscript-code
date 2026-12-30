# Current Handoff

**Updated:** 2026-12-30. Verify live GitHub/source/runtime before implementation.

## Governance and numbering
- Owner-approved convention effective 2026-12-26: major tasks use permanent sequential four-digit codes `#0001`, `#0002`, ...; small work uses `Minitask #0001`, ... in `project_tracking/MINITASK_LOG.md`.
- Canonical crosswalk: `project_tracking/TASKS/README.md`. Next available major code is `#0031`; next Minitask is `Minitask #0003`. GitHub Issue/PR numbers and legacy TASK-xxxx labels remain references and are not renumbered.
- Owner acceptance is distinct from test evidence. NOT RUN never becomes PASS. No merge/deploy/publish without explicit approval.

## Completed on Owner instruction — 2026-12-26
Full records: `project_tracking/TASKS/COMPLETED/COMPLETION-PACK-2026-12-26.md` and `COMPLETION-PACK-2026-12-26-B.md`.

| Project code | Scope | Legacy reference |
|---|---|---|
| #0001 | Weather System | TASK-0025 / Issue #56 |
| #0002 | Size Shift | TASK-0001 / Issue #2 |
| #0003 | Clone | TASK-0002 / Issue #3 |
| #0004 | Summon | TASK-0003 / Issue #7 |
| #0005 | UI direction / phased plan | TASK-0014 / PR #66 |
| #0006 | Mobile UI improvement | commit f62fa31 |
| #0007 | Arena Duel / VFX Lab | PR #70 / commit 91ec68e |
| #0008 | Arena mode | TASK-0017 / Issue #46 |
| #0011 | RPG / Adventure | TASK-0020 / Issue #49 |
| #0012 | Static / TS | TASK-0021 / Issue #50 |
| #0016 | Move Learnset | MOVE-LEARNSET-001 |
| #0017 | Critical Hit rebuild | COMBAT-CRIT / Issue #44 |
| #0018 | Asset loading gate | ASSET-LOAD-001 |
| #0020 | Raid | TASK-0024 / Issue #53 / PR #64 |
| #0021 | Raid Canvas event animation | TASK-0026 / PR #64 |

## Completed documentation update — 2026-12-26
- **#0023 VFX Alignment Lab → Balance Lab:** completion dossier archived. Source-level checks PASS; direct browser/GAS runtime and GAS deployment remain NOT RUN.
- **Minitask #0001:** renderer shadow and ground-ring Y center set to `+0.30R`; separate from #0023 scope.

## Active work
- **#0024 Chiến thuật (Static rebuild):** đã gộp vào `main` (99dfa66), nhánh `Staticbuild` đã xoá; `TS_ENG` 14. Vercel production đã build 9c0c032. Chờ dán file GAS và Owner nghiệm thu. GAS/Vercel thật/điện thoại NOT RUN. Hồ sơ: `project_tracking/TASKS/#0024-Xay-dung-lai-Static-Chien-thuat.md`.
- **#0022 Task-code migration and completion package:** PR #71 is open; documentation updates are prepared on branch `docs/task-id-registry-and-completions-20261226`, not yet merged to `main`.
- **#0009** 1vs1 / Issue #47.
- **#0010** Global Champion / Issue #48.
- **#0013** Tower Defense / Issue #51.
- **#0014** Dungeon / Issue #52.
- **#0015** Complete Minimon Movesets / TASK-0028 / Issue #65; Phase A and QA pending.
- **#0019** Raid pixel atlas / TASK-0027 planned.
- **#0030 Explorer / Issue #73:** OPEN, not started. Key cooldown 60 minutes; no Minimon lock; independent of Training, Raid and reward/claim flows. Random Encounter; Leader then Partner, each Movement → Action. Cooldown anchor still needs confirmation during discovery. Dossier: `project_tracking/TASKS/#0030-Explorer.md`.

## Evidence boundaries for the second completion batch
- **#0008 Arena:** Owner accepted. Historic task notes retain Arena gameplay composition QA and full browser/gameplay regression as NOT RUN.
- **#0011 RPG / Adventure:** Owner accepted. The fetched task snapshot did not include source-backed mode-map, gameplay, persistence/reward regression or GAS/Vercel parity evidence.
- **#0012 Static / TS:** Owner accepted. The fetched task snapshot did not include source-backed mode-map, gameplay, save/load/reward regression or GAS/Vercel parity evidence.
- **#0016 Move Learnset:** Parser/pricing smoke checks and syntax checks recorded PASS. Exact Node self-test command, Vercel build/runtime, live GAS/Vercel gameplay parity and deployment checks remain NOT RUN in the task snapshot.
- **#0017 Critical Hit:** Owner accepted; Issue #44 was already closed. This package did not re-audit detailed test/mode-support evidence.
- **#0018 Asset loading gate:** AssetGate UI 26/26, RaidStage UI 23/23 and client build recorded PASS. Actual GAS, actual Vercel and phone tests remain NOT RUN.

## Manual testing
Official log: `project_tracking/MANUAL_TEST_LOG.md`. Keep GAS and Vercel records separate; record timestamp, platform, mode/screen, version, steps, expected/actual, result and evidence. Retests append records.

## Learn data
`Learn` is authoritative for eligibility; A-D are data and E-F formulas must not be overwritten. Current/inherited basic moves derive from Minimon + Evolution; do not reintroduce b/y rows. Read `project_knowledge/05_MOVE_LEARNING.md` and the decision log before changing Learn.

## Next-session prompt
Continue using this handoff and canonical task register. Assign the next unused major code to large work; use the Minitask log for small work. Verify source, branch, SHA and runtime. Distinguish Owner acceptance, source checks, unit tests, Gallery, gameplay and deployment. Do not invent gameplay rules/data or merge/deploy without approval.
