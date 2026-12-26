# MINIMON BATTLE — REPOSITORY GUIDE

This repository is the code and project-operations source of truth for Minimon Battle.

## Current documentation architecture

| Area | Authority | Purpose |
|---|---|---|
| `project_knowledge/` | Architecture and approved rules | Platform/system contracts, combat, modes, decisions, handoff |
| `project_humanread/` | Human-facing guides | Explanations for designers/content authors |
| `project_tracking/` | Full task lifecycle | Active and completed tasks, coding tests, QA, incidents, releases |
| `DONE/` | Legacy compatibility index | Links to completed task records now stored in `project_tracking/TASKS/COMPLETED/` |
| `minimongame/` | GAS implementation | Google Apps Script game client/server files |
| `vercel-app/` | Vercel implementation | Web app, API routes and Supabase integration |
| `tests/` | Automated verification | Unit, integration, regression and UI tests |

## Task numbering (effective 2026-12-26)

- Major tasks use permanent sequential four-digit codes such as `#0123`; see `project_tracking/TASKS/README.md`.
- Small bounded work uses `Minitask #9999` and is recorded only in `project_tracking/MINITASK_LOG.md`.
- Legacy task IDs and GitHub Issue/PR numbers remain cross-references; do not renumber GitHub objects.

## Rules for contributors and AI agents

1. Read `project_knowledge/README.md` and the relevant domain contract before changing behavior.
2. Check `project_knowledge/OPERATIONS/CURRENT_HANDOFF.md`, `DECISION_LOG.md` and `WORK_REGISTER.md` before starting work.
3. Use `project_tracking/` for the complete task lifecycle and evidence. Active tasks stay in `TASKS/`; Owner-accepted records move to `TASKS/COMPLETED/`.
4. Only mark a task Done after Owner acceptance; update `project_tracking/TASKS/README.md`. `DONE/` is a legacy compatibility index.
5. Keep GAS and Vercel runtime results separate. A Git merge is not a GAS deployment; a successful GAS test does not prove Vercel behavior.
6. Do not invent gameplay rules, IDs, stats, prices, rewards or configuration values.
7. Do not merge, deploy, run production migrations or change live data without explicit Owner approval.
8. Preserve completed technical reports as historical evidence when referenced by a completed task record. Do not treat old snapshots as current architecture.

## Latest Raid status

- TASK-0024 and TASK-0026 were closed on 2026-12-22 after Owner confirmed GAS testing successful and Vercel temporarily OK.
- PR #64 merge commit: `6fb0709d4342a3e19329500cb0195fbbce11da63`.
- Archives: `DONE/TASK-0024-RAID.md`, `DONE/TASK-0026-RAID-CANVAS.md`.
- TASK-0027 pixel atlas remains planned and separate.

## Starting a new task

1. Read current handoff.
2. Read the relevant architecture/contract document.
3. Check active task register and decisions.
4. Inspect actual source and current Git state.
5. Define scope, acceptance criteria and test environments before implementation.
