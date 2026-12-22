# MOVE-LEARNSET-001 — Learn Eligibility & Level-Based Learning Price

**Updated:** 22 December 2026  
**Status:** In Progress — migration to normalized Learn sheet committed; full runtime/build/deployment verification pending  
**Repository:** `quangvt221-ux/Mimon-appscript-code` | **Branch:** `main`

## Goal and scope

Implement per-species Learn eligibility and learning price with matching GAS/Vercel behavior. A blank LearnType plus positive integer RequiredLevel is a minimum-level gate, not auto-learning. x uses fixed Config price; numeric N costs N × Movecostperlevel. Preserve derived free basic/inherited moves, one-time Learned persistence, free re-equip, two slots, PP reset and evolution retention.

Out of scope: changing live Learn cells, selecting the live coefficient value, player-data migration, GAS/Vercel deployment, and economy rebalance.

## Owner-confirmed rules

1. Basic/inherited moves are derived from Minimon + Evolution; b/y rows are not required in Learn.
2. x has no level gate and uses fixed price by Move ID prefix (LearnCostMV/SM/UL; other prefixes use MV).
3. Positive integer N requires Minimon level >= N and costs N × Movecostperlevel, rounded to whole coins.
4. Missing/zero/invalid coefficient rejects new numeric learning.
5. Reaching level never auto-learns or equips.
6. Learned moves re-equip free; charge once per Minimon.
7. Learn authoritative when present; legacy Move Pool + Move.LvR only when absent.

## Source commits on main

| Change | Commit |
|---|---|
| Learn parser/level map | `bc7e328ba8c73e9ece7e18a86cc2767cdb8c276b` |
| GAS Learn eligibility | `7ad2abbbca2aca12bd2888ce379f42b52a1c8812` |
| GAS payload | `218c286a8b2832fd4d1eb81cb203e813f2e5d05a` |
| Client state | `a57b5e583c8864f43cd0bad654ee09f14ed85aca` |
| Training UI | `606bc7b70ca6e41be6b98df9c149ed4c484453d7` |
| Gallery level display | `a62393f359e7617ce0a825b132880ab3961d81b0` |
| Vercel Learn catalog | `216ba285c2ecee4a23370bcd8396dff1f82023da` |
| Vercel eligibility | `965e4546205079e43367ccecb2be430f8202f357` |
| GAS price helper | `c45df5e5a003e9e390d5d7b20848f4345ee3a7c2` |
| Training UI price | `f864468e1f46f14978d88d00193768ba896a1bab`, `c5643d0bbaa8b69fe28cffc2babc5bb6eb1ece13` |
| Config seed | `cdb70dee189934d60581cb774c8ff718f78df299` |
| Vercel Config/pricing | `bcda732aed2446c33c4f6035cbee946f27dae167`, `aa5d55b94cce3d24bef500fc64aa8bb67773f46a` |
| Learn parser + pricing self-test | `34a67d4a157f6a289d0b008b61d5897c335ca209` |

## Verification

### Passed
- Executed the committed production GAS Learn parser against the live Learn/Move/Minimon snapshot: 1,713 eligible Minimon–Move pairs across 217 species; 1,702 numeric level gates; no invalid Move references in the expanded pool.
- Production parser smoke assertions: MinimonID=Any, MoveID element, Category, exact level, legacy b/y ignored, invalid LearnType/RequiredLevel rejection — all PASS.
- Production pricing helper assertions: x fixed price, numeric level price, legacy fixed price and missing coefficient rejection — all PASS.
- GAS JS and embedded client scripts syntax checks.
- Production pricing helper: x fixed price, level 6 × 50 = 300, level 8 × 50 = 400, legacy fixed-price fallback: 4/4.
- Missing/zero coefficient rejection: PASS.
- Earlier matrix parser harness: 12/12 assertions; legacy Move Pool fallback PASS. New Learn parser test now covers MinimonID/MoveID Any, element/Category selectors, malformed values and legacy fallback; execution is pending.

### Pending
- Verify live Learn row coverage, wildcard expansion and exact GAS/Vercel parity against current workbook.
- Run `node tests/MovesheetLearnset.selftest.cjs` from repository root (the file has been updated, but the exact Node command has not yet been run in this environment).
- Vercel TypeScript/build checks.
- GAS gameplay QA: below-level rejection, exact-level purchase, no auto-learning, cost-once, free re-equip, evolution retention.
- Vercel runtime/gameplay parity.
- Confirm live Config value with Owner.
- GAS and Vercel deployment verification.

## Risks / notes

- Live Config 0/missing blocks new numeric learning intentionally.
- SetupSheet seed 0 is a placeholder only; existing workbook value was not changed.
- GitHub commits do not prove deployment.
- Keep task In Review until runtime/build evidence is recorded.

## Related

- Architecture: `project_knowledge/05_MOVE_LEARNING.md` (updated for Learn).
- Human guide: `project_humanread/05_MOVE_LEARNING.md`.
- Coding test: `project_tracking/CODING_TESTS/TEST-20261222-001-movesheet-pricing.md`.
- Test source: `tests/MovesheetLearnset.selftest.cjs`.


## Blocking test failures reported by Owner — 22/12/2026

- `tests/MovesheetLearnset.selftest.cjs`: FAIL on main — `legacy.getRange is not a function`. The legacy sheet mock is incomplete: production fallback calls `getRange()`, while the mock only implements `getDataRange()`. Fix the mock/fixture and rerun the full test.
- `ArenaDamageRegression`: also FAILS on the current baseline; currently tracked as an independent pre-existing regression pending exact assertion/baseline comparison.
- **Status remains In Progress / QA blocked.** Previous isolated parser and pricing smoke checks are not a substitute for the full repository test suite. Do not freeze or release until these failures are resolved or formally triaged with evidence.


## Follow-up fixes and re-check — 22/12/2026

- Fixed `tests/MovesheetLearnset.selftest.cjs`: the legacy sheet mock now implements `getRange(row, col, numRows, numCols)` in addition to `getDataRange()`, matching the production fallback reader. Replayed the legacy fallback against the patched mock and confirmed it returns `MV007,MV008` as expected.
- Re-evaluated all 10 assertions in `tests/ArenaDamageRegression.selftest.cjs` against the current `main` versions of `js_status.html`, `js_battle.html`, and `js_simfx.html`; all 10 conditions are true and all three embedded scripts parse. Therefore the reported Arena failure could not be reproduced from the current checked-in test/source snapshot; no Arena gameplay code was changed.
- Limitation: the exact `node tests/...` commands were not executed because this environment could not clone the GitHub repository (network DNS unavailable). Treat these as source-level assertion rechecks, not a successful CI run. Owner/CI should run both Node commands on a checkout of the latest main.
