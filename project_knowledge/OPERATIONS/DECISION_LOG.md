# Decision Log

Mỗi quyết định cần có ID/ngày, bối cảnh, phương án, quyết định Owner, phạm vi ảnh hưởng, hệ quả/migration và trạng thái active/superseded/rejected.

Không biến đề xuất của agent thành quyết định đã duyệt.

## D-MOVE-LEARNSET-001 — Learn sheet eligibility and learning price

- **Date:** 2026-12-22; **Status:** Active; Owner-confirmed.
- **Decision:** `b/y` are free current/inherited basic moves. `x` has no level gate and uses fixed Config price by Move ID prefix. Positive integer N is an eligibility level, not auto-learning; first learning price is `N × Config.Movecostperlevel`, rounded to whole coins. The coefficient must be positive; otherwise a new numeric learning transaction is rejected. Blank/`0` means no permission. Learned moves re-equip free. Movesheet is authoritative when present; legacy Move Pool + Move.LvR applies only when absent.
- **Impact:** Learn data, Training UI, GAS/Vercel learning endpoints, Config and QA.
- **Migration:** No live workbook/player data changed. SetupSheet seed `Movecostperlevel = 0` is a placeholder; Owner sets the live Config value separately.
- **Related:** `project_knowledge/05_MOVE_LEARNING.md`; `project_tracking/TASKS/MOVE-LEARNSET-001.md`.


## D-RAID-CLOSE-2026-12-22 — Accept and close Raid scope

- **Date:** 2026-12-22; **Status:** Active; Owner-confirmed.
- **Decision:** Close TASK-0024 (Raid) and TASK-0026 (Canvas event animation). Owner confirmed GAS test success and subsequently confirmed Vercel is temporarily OK.
- **Scope:** Current merged Raid implementation in PR #64, including Raid Canvas event presentation and the applied RAID-03 Supabase settlement migration plus service_role grants.
- **Evidence:** PR #64 merge commit `6fb0709d4342a3e19329500cb0195fbbce11da63`; archived reports `DONE/TASK-0024-RAID.md` and `DONE/TASK-0026-RAID-CANVAS.md`.
- **Follow-up:** TASK-0027 pixel atlas remains PLANNED. Future balance/content/mobile improvements must be tracked as new scoped work, not as reopening the accepted tasks.


## D-TASK-CODES-2026-12-26 — Canonical task numbering and Minitask log
- **Date:** 2026-12-26; **Status:** Active; Owner-approved.
- **Decision:** Major tasks use permanent sequential four-digit project codes in the form `#0123`. Small bounded work uses a separate sequential `Minitask #9999` code and is recorded in one append-only file, `project_tracking/MINITASK_LOG.md`.
- **Canonical register:** `project_tracking/TASKS/README.md`.
- **Cross-reference:** Preserve legacy TASK-xxxx / MOVE-... identifiers and all GitHub Issue/PR numbers as aliases/links. Do not renumber GitHub objects or rewrite historical commits.
- **Lifecycle:** Owner-accepted task records are archived under `project_tracking/TASKS/COMPLETED/`. New work after acceptance receives a new major code or Minitask.
- **Evidence:** Owner acceptance can close the agreed scope, but tests/deployments not run remain NOT RUN and must not be marked PASS.
