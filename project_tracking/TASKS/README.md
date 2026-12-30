# Task Register — Canonical Codes

**Effective:** 2026-12-26. Major tasks use permanent sequential four-digit codes `#0123`; small work uses `Minitask #9999` in [MINITASK_LOG.md](../MINITASK_LOG.md). GitHub Issue/PR numbers remain immutable external references.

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
| #0023 | Tích hợp VFX Alignment Lab vào Balance Lab | Balance Lab `Index.html` / commit `2701d8e` | Done — browser/GAS runtime NOT RUN |

Full records: [#0023 — VFX Alignment Lab integration](COMPLETED/#0023-Tich-hop-VFX-Alignment-Lab-vao-Balance-Lab.md), [Completion package 2026-12-26 — first batch](COMPLETED/COMPLETION-PACK-2026-12-26.md) and [second batch](COMPLETED/COMPLETION-PACK-2026-12-26-B.md).

## Active / planned major tasks

| New code | Scope | Legacy / external reference | Status |
|---|---|---|---|
| #0009 | 1vs1 mode | TASK-0018 / Issue #47 | Open |
| #0010 | Global Champion | TASK-0019 / Issue #48 | Open |
| #0013 | Tower Defense | TASK-0022 / Issue #51 | Open |
| #0014 | Dungeon | TASK-0023 / Issue #52 | Open |
| #0015 | Complete Minimon Movesets | TASK-0028 / Issue #65 | Open — Phase A / QA pending |
| #0019 | Raid pixel atlas | TASK-0027 | Planned |
| #0022 | Task-code migration and completion package | PR #71 | Documentation PR open; pending merge |
| #0024 | Xây dựng lại Static thành Chiến thuật | Nhánh `Staticbuild` (đã gộp, đã xoá) | In Review — trong `main`, chờ nghiệm thu |
| #0025 | Camera zoom bám nhân vật cho Chiến thuật (bật/tắt) | Sau #0024 | Done — nghiệm thu 27/12/2026 |
| #0026 | Champion: trận tự động, chu kỳ thời tiết và sự kiện | Phần của #0010 | In Review — trong `main`, chờ nghiệm thu |
| #0027 | Cảm giác va chạm cho đòn đánh Chiến thuật (gói A) | Sau #0025 | In Review — chờ thử trên máy thật |
| #0028 | Hiệu ứng riêng theo chiêu trong Chiến thuật (gói B) | Sau #0027 | In Review — chờ thử trên máy thật |
| #0029 | Khoảnh khắc lớn: hạ gục, chí mạng, khắc hệ (gói C) | Sau #0028 | In Review — chờ thử trên máy thật |
| #0030 | Hoàn thiện chế độ Explorer | [TASK-0030](#0030-Explorer.md) / Issue #73 | Open — chưa bắt đầu; discovery trước triển khai |

Legacy labels remain aliases; do not mass-rewrite historical commits or GitHub object numbers.
