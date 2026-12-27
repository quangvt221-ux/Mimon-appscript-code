

## D-TASK-ACCEPTANCE-BATCH-2026-12-26 — Owner acceptance of six additional tasks
- **Date:** 2026-12-26; **Status:** Active; Owner-approved.
- **Decision:** Owner confirms project tasks #0008, #0011, #0012, #0016, #0017 and #0018 complete. Their legacy references are Arena/TASK-0017/Issue #46; RPG/TASK-0020/Issue #49; Static/TS/TASK-0021/Issue #50; MOVE-LEARNSET-001; COMBAT-CRIT/Issue #44; and ASSET-LOAD-001.
- **Lifecycle:** Archive the six scopes as Owner accepted and close the still-open GitHub Issues #46, #49 and #50 as completed. Issue #44 was already closed.
- **Evidence boundary:** Preserve all existing PASS and NOT RUN distinctions. In particular, no runtime test, full self-test, gameplay parity or deployment may be claimed unless the task's recorded evidence says it was actually run.
- **Follow-up:** Any new feature, mode expansion or additional QA after acceptance receives a new major task or Minitask.

## D-STATIC-MERGE-2026-12-27 — Gộp Chiến thuật vào main, bỏ nhánh Staticbuild
- **Date:** 2026-12-27; **Status:** Active; Owner-instructed.
- **Decision:** Chủ dự án yêu cầu đưa nhánh static vào `main` và xoá nhánh. `Staticbuild` (7e15e2f) đã nằm trọn trong `main` (99dfa66). Việc xoá nhánh chưa thực hiện được (HTTP 403), chờ chủ dự án xoá trên GitHub. `backup-v1` (d861047) được giữ lại.
- **Evidence boundary:** 13/13 test, build, tsc PASS; GAS, Vercel thật, điện thoại NOT RUN. Gộp không đồng nghĩa nghiệm thu.
- **Task:** #0024, `project_tracking/TASKS/#0024-Xay-dung-lai-Static-Chien-thuat.md`.
