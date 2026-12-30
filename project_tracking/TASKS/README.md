# Task Register — Canonical Codes

**Effective:** 2026-12-26. Major tasks use permanent sequential four-digit codes `#0001`, `#0002`, ...; small work uses `Minitask #0001`, ... in [MINITASK_LOG.md](../MINITASK_LOG.md). GitHub Issue/PR numbers remain immutable external references.

## Next available codes
- **Next major task:** `#0031`.
- **Next Minitask:** `Minitask #0003`.

## Rules
- This is the canonical crosswalk for major task codes. Assign the next unused code; never recycle.
- Preserve legacy TASK-xxxx / MOVE-... aliases and GitHub Issue/PR numbers in records.
- Active records remain in `TASKS/`; Owner-accepted records are archived in `TASKS/COMPLETED/`.
- Small bounded work goes only in `project_tracking/MINITASK_LOG.md`.
- Owner acceptance and QA evidence are distinct. NOT RUN never becomes PASS.
- New work after acceptance receives a new task/minitask; do not reopen accepted scope without Owner instruction.

## Completed major tasks

| New code | Scope | Legacy / external reference | Status |
|---|---|---|---|
| #0001 | Weather System | TASK-0025 / Issue #56 | Owner accepted 2026-12-26 |
| #0002 | Size Shift | TASK-0001 / Issue #2 | Owner accepted 2026-12-26 |
| #0003 | Clone | TASK-0002 / Issue #3; child #16–#20 | Owner accepted 2026-12-26 |
| #0004 | Summon | TASK-0003 / Issue #7; child #8–#15 | Owner accepted 2026-12-26 |
| #0005 | UI direction / phased plan | TASK-0014 / PR #66 | Owner accepted 2026-12-26; PR remains open |
| #0006 | Mobile UI improvement | Commit f62fa31 | Owner accepted 2026-12-26 |
| #0007 | Arena Duel / VFX Lab | PR #70 / commit 91ec68e | Owner accepted 2026-12-26 |
| #0008 | Arena mode | TASK-0017 / Issue #46 | Owner accepted 2026-12-26 |
| #0011 | RPG / Adventure | TASK-0020 / Issue #49 | Owner accepted 2026-12-26 |
| #0012 | Static / TS | TASK-0021 / Issue #50 | Owner accepted 2026-12-26 |
| #0016 | Move Learnset migration and learning price | MOVE-LEARNSET-001 | Owner accepted 2026-12-26 |
| #0017 | Critical Hit rebuild | COMBAT-CRIT / Issue #44 | Owner accepted 2026-12-26; Issue already closed |
| #0018 | Asset loading gate | ASSET-LOAD-001 | Owner accepted 2026-12-26 |
| #0020 | Raid | TASK-0024 / Issue #53 / PR #64 | Owner accepted 2026-12-22 |
| #0021 | Raid Canvas event animation | TASK-0026 / PR #64 | Owner accepted 2026-12-22 |
| #0022 | Task-code migration and completion package | PR #71 | Completed; merged 2026-12-26 |
| #0023 | VFX Alignment Lab integration into Balance Lab | Balance Lab `Index.html` / commit `2701d8e` | Done — browser/GAS runtime NOT RUN |
| #0024 | Rebuild Static into Strategy | Staticbuild / main | Owner accepted 2026-12-30 |
| #0025 | Strategy camera zoom | Follow-up to #0024 | Owner accepted 2026-12-27 |
| #0026 | Champion automatic battles, weather and events | Part of #0010 | Owner accepted 2026-12-30 |
| #0027 | Strategy hit impact feel (package A) | After #0025 | Owner accepted 2026-12-30 |
| #0028 | Strategy per-move effects (package B) | After #0027 | Owner accepted 2026-12-30 |
| #0029 | Strategy big moments (package C) | After #0028 | Owner accepted 2026-12-30 |

Full dossiers: [Completion package 2026-12-26 — first batch](COMPLETED/COMPLETION-PACK-2026-12-26.md), [second batch](COMPLETED/COMPLETION-PACK-2026-12-26-B.md), [#0022–#0029 completion package](COMPLETED/COMPLETION-PACK-2026-12-30.md), and [#0023 VFX Alignment Lab](COMPLETED/#0023-Tich-hop-VFX-Alignment-Lab-vao-Balance-Lab.md).

## Active / planned major tasks

| New code | Scope | Legacy / external reference | Status |
|---|---|---|---|
| #0009 | 1vs1 mode | TASK-0018 / Issue #47 | Open |
| #0010 | Global Champion | TASK-0019 / Issue #48 | Open |
| #0013 | Tower Defense | TASK-0022 / Issue #51 | Open |
| #0014 | Dungeon | TASK-0023 / Issue #52 | Tạm hoàn thành 30/12/2026 — GAS/mobile/Supabase runtime NOT RUN |
| #0015 | Complete Minimon Movesets | TASK-0028 / Issue #65 | Open — Phase A / QA pending |
| #0019 | Raid pixel atlas | TASK-0027 | Planned |

Legacy labels remain aliases; do not mass-rewrite historical commits or GitHub object numbers.
