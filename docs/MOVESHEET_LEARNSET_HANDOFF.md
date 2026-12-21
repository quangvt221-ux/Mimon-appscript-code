# Movesheet Learnset — Implementation Handoff

**Date:** 22 December 2026

## Key rule

A positive integer in Movesheet is a required Minimon level for eligibility only. It is not automatic learning. The player must still choose the move in Training and complete the existing action.

Read `MOVESHEET_LEARNSET_ARCHITECTURE.md` for the full contract.

## Discovery

- Workbook tabs inspected: Movesheet, Move, Minimon, Evolution.
- Bita / Chita / Flaminga IDs: M001 / M012 / M013.
- The inspected Movesheet rows contain numeric levels alongside b/y/x.
- Move.LvR was blank for the inspected numeric learnset moves.
- Before the fix, GAS and Vercel readers included x only; both learning endpoints relied on Move.LvR.
- No Google Sheets cells were changed.

## Implementation on main

| File | Commit |
|---|---|
| `minimongame/Code.js` | `bc7e328ba8c73e9ece7e18a86cc2767cdb8c276b` |
| `minimongame/Training.js` | `7ad2abbbca2aca12bd2888ce379f42b52a1c8812` |
| `minimongame/Players.js` | `218c286a8b2832fd4d1eb81cb203e813f2e5d05a` |
| `minimongame/js_core.html` | `a57b5e583c8864f43cd0bad654ee09f14ed85aca` |
| `minimongame/js_train.html` | `606bc7b70ca6e41be6b98df9c149ed4c484453d7` |
| `minimongame/js_gallery.html` | `a62393f359e7617ce0a825b132880ab3961d81b0` |
| `vercel-app/src/lib/google-sheets.ts` | `216ba285c2ecee4a23370bcd8396dff1f82023da` |
| `vercel-app/src/app/api/call/route.ts` | `965e4546205079e43367ccecb2be430f8202f357` |

Implementation adds positive-integer parsing, per-species `moveLearnLevels`, and a `hasMovesheet` flag. It preserves `movePool` as an ID array for existing consumers. GAS Training UI and Gallery display species-specific unlock levels. Both server endpoints use Movesheet when present and Move.LvR only for legacy fallback.

## Pricing rule added

- `x`: unchanged fixed price by move ID prefix from Config (`LearnCostMV`, `LearnCostSM`, `LearnCostUL`; other prefixes use MV).
- Positive integer: `required Movesheet level × Config.Movecostperlevel`, rounded to whole coins.
- `Movecostperlevel` is seeded as `0` only as a setup placeholder. Set a positive value in Config before numeric Movesheet moves can be purchased; server rejects the purchase if it is missing/zero, preventing accidental free learning.
- Already learned and basic/inherited moves remain free. The charge is still once per Minimon.

## Regression matrix

| Scenario | Expected |
|---|---|
| Bita Lv5 requests Fire Punch (Lv6) | Reject; no gold, slot, or Learned mutation |
| Bita Lv6 requests Fire Punch | Eligible; still requires player confirmation |
| Chita Lv7 requests Fire Punch (Lv8) | Reject |
| Chita Lv8 requests Fire Punch | Eligible; not auto-equipped |
| Flaminga Lv30 requests Flare Charge (Lv30) | Eligible; player action required |
| x cell | Eligible at any level |
| b/y cell | Free basic/inherited move |
| blank/0 | Reject unless already learned/basic/inherited |
| Numeric Movesheet cell | Charge = required level × `Movecostperlevel` |
| x cell | Existing fixed Config price by move-ID prefix |
| Missing/zero `Movecostperlevel` | Reject numeric move with Config error; do not silently grant it free |
| Already learned move | Re-equip free; no second charge |
| Movesheet absent | Legacy Move Pool + Move.LvR fallback |
| Evolution | Existing Learned IDs retained; no auto-learning |

## Verification status

- GitHub source writes: completed; changed blobs fetched again after commit.
- Automated self-test: added as `tests/MovesheetLearnset.selftest.cjs` (commit `771965811545f6f7602e07b05f9f4bfdced05e56`); syntax check PASS, committed test-file execution pending. The production Movesheet parser functions were separately extracted from the committed Code.js and exercised with 12 assertions: 12/12 PASS, plus legacy Move Pool fallback PASS. GAS JS and embedded client scripts (6 files) passed syntax parsing.
- GAS runtime/gameplay: NOT RUN.
- Vercel build/runtime: NOT RUN.
- GAS / Vercel deployment: NOT RUN.
- Spreadsheet writes: none.
- Do not infer deployment from GitHub commits.

## Next actions

1. Run `node tests/MovesheetLearnset.selftest.cjs` from the repository root.
2. Run the Vercel build in its normal environment.
3. Test GAS in the owner's approved workflow: below-level rejection, exact-level success, no auto-learning, cost-once, free re-equip, evolution retention.
4. Record test evidence and deployment status separately.
