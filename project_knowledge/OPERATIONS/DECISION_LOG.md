# Decision Log

Mỗi quyết định cần có ID/ngày, bối cảnh, phương án, quyết định Owner, phạm vi ảnh hưởng, hệ quả/migration và trạng thái active/superseded/rejected.

Không biến đề xuất của agent thành quyết định đã duyệt.

## D-MOVE-LEARNSET-001 — Movesheet eligibility and learning price

- **Date:** 2026-12-22; **Status:** Active; Owner-confirmed.
- **Decision:** `b/y` are free current/inherited basic moves. `x` has no level gate and uses fixed Config price by Move ID prefix. Positive integer N is an eligibility level, not auto-learning; first learning price is `N × Config.Movecostperlevel`, rounded to whole coins. The coefficient must be positive; otherwise a new numeric learning transaction is rejected. Blank/`0` means no permission. Learned moves re-equip free. Movesheet is authoritative when present; legacy Move Pool + Move.LvR applies only when absent.
- **Impact:** Movesheet data, Training UI, GAS/Vercel learning endpoints, Config and QA.
- **Migration:** No live workbook/player data changed. SetupSheet seed `Movecostperlevel = 0` is a placeholder; Owner sets the live Config value separately.
- **Related:** `project_knowledge/05_MOVE_LEARNING.md`; `project_tracking/TASKS/MOVE-LEARNSET-001.md`.
