# Minitask Log

**Purpose:** One append-only log for small, bounded work that does not justify a major task record.
**Code format:** `Minitask #0001`, `Minitask #0002`, ... (four digits, sequential, never reused).
**Major tasks:** use project codes `#0001`, `#0002`, ... from the canonical task register. Do not place a major task in this log.
**Date established:** 2026-12-26.

## Rules

1. Every minitask receives the next unused Minitask number.
2. Keep each entry short: objective, parent major task (if any), owner/assignee, status, evidence and date closed.
3. A minitask cannot silently expand the scope of its parent task.
4. If the work grows into an independent deliverable, promote it to a new major task and retain the old minitask as its origin/reference.
5. Do not use GitHub Issue numbers as Minitask codes. Link them separately when present.
6. Append new entries; do not delete or recycle old numbers.

## Log

| Minitask code | Date | Parent task | Short description | Status | Evidence / notes |
|---|---|---|---|---|---|
| #0001 | 2026-12-26 | #0023 (tham chiếu liên quan, không thuộc scope nghiệm thu) | Điều chỉnh tâm bóng và vòng nền dưới chân về Y = +0.30R trong renderer | Done | Source audit ghi nhận biểu thức `ell(0,R*.3,...)` cho shadow và ground ring; renderer main/Arena copies đồng nhất; commit tham chiếu `fcb2fc4739fa030d362dd09c304c1c4ac9030ce4`. Đây là thay đổi renderer độc lập, không tính vào #0023. |

## Entry template

### Minitask #0001 — Short title
- **Created:** YYYY-MM-DD
- **Parent major task:** #0000 / None
- **Owner / assignee:**
- **Objective:**
- **Status:** Backlog / In Progress / Blocked / Done / Cancelled
- **Evidence:** commit, PR, test, screenshot or other reference
- **Closed:** YYYY-MM-DD (if complete)
- **Notes / follow-up:**

## Minitask #0002 — Camera chuyển sang con còn lượt, bám con đang hành động

- **Created:** 2026-12-29
- **Parent major task:** #0025
- **Owner / assignee:** Chủ dự án / Claude
- **Objective:** Xong lượt một Minimon thì camera sang con tiếp theo còn lượt; lượt địch camera giữa vào con đang hành động (chỉ khi bật 🔍).
- **Status:** Done — chờ chủ dự án thử trên máy thật.
- **Evidence:** `minimongame/js_static.html`; Playwright 2D/3D, không lỗi; máy thật NOT RUN.
