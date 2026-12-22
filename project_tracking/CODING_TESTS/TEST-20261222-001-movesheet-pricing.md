# TEST-20261222-001 — Learn Eligibility & Pricing Checks

**Date:** 2026-12-22 | **Branch:** main

## Method

Fetched committed source from GitHub main, syntax-checked GAS JavaScript and extracted embedded UI scripts, then extracted and executed the production pricing helper with controlled Config values.

## Results

| Check | Expected | Actual |
|---|---|---|
| x marker | Fixed MV price | 200 — PASS |
| Numeric level 6, coefficient 50 | 300 | 300 — PASS |
| Numeric level 8, coefficient 50 | 400 | 400 — PASS |
| Legacy fallback | Fixed MV price | 200 — PASS |
| Missing/zero coefficient | Reject numeric learning | Config error — PASS |
| GAS/client JS syntax | Parse | PASS |

Pricing assertions: 4/4 PASS. Missing-coefficient rejection: PASS.

## Not covered

- Full execution of `tests/MovesheetLearnset.selftest.cjs` remains pending. New Learn parser cases cover Any, element, Category, malformed rows and legacy fallback.
- Vercel TypeScript build/runtime not run.
- Browser gameplay, GAS deployment, Vercel deployment and live spreadsheet mutation not run.

Linked task: `project_tracking/TASKS/MOVE-LEARNSET-001.md`.
