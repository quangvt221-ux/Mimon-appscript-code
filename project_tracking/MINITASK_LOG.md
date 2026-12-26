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
| — | — | — | No minitasks registered under the new convention yet | — | First entry will be #0001 |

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
