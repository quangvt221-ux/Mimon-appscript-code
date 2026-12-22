# Move Learning — Architecture & Data Contract

**Minimon Battle | Owner-confirmed | 22 December 2026**

Nguồn kiến trúc chính thức cho Learn eligibility, học chiêu, giá, persistence, evolution và parity GAS/Vercel. Hướng dẫn người đọc: `project_humanread/05_MOVE_LEARNING.md`. Trạng thái triển khai: `project_tracking/TASKS/MOVE-LEARNSET-001.md`.

## 1. Source of truth

- `Minimon`: species ID, basic Move1/Move2.
- `Evolution`: ancestry chain for inherited basic moves.
- `Learn`: normalized MinimonID/MoveID/LearnType/RequiredLevel source of truth; supports Any, element and Category selectors.
- `Move`: move definition; `LvR` is legacy fallback only if Learn is absent.
- `Config`: fixed prices `LearnCostMV`, `LearnCostSM`, `LearnCostUL`; numeric coefficient `Movecostperlevel`.
- Player inventory: two equipped slots and persistent `Learned` IDs.

## 2. Learn row contract

Columns A-D: `MinimonID`, `MoveID`, `LearnType`, `RequiredLevel`. Columns E-F are formula/display columns and must not be written by scripts. `MinimonID=Any` applies to every Minimon. `MoveID=Any` applies to every Move; a Move element (for example Fire/Water) or Category (`Physical`, `Special`, `Status`) applies to all matching moves. Exact species/move rules override broader wildcard rules. `b/y` rows are not required in Learn: basic and inherited moves are derived from Minimon + Evolution. Any legacy b/y rows still present are ignored by the Learn reader.

## 3. LearnType and level contract

For imported rows, a blank `LearnType` with a positive integer `RequiredLevel` is the numeric-level form. `LearnType=x` is the no-level-gate form. Blank/0 means no permission. `b/y` are legacy markers only and are ignored by the normalized reader.

| Cell | Permission | Level gate | Price |
|---|---|---|---|
| Legacy `b` | Current species basic move marker; ignored by Learn reader | Derived from Minimon | Free |
| Legacy `y` | Ancestor basic move marker; ignored by Learn reader | Derived from Evolution | Free |
| `x` | Explicit permission | None | Fixed Config price by Move ID prefix |
| Blank LearnType + positive integer N in RequiredLevel | Explicit permission | Current level >= N | N × Movecostperlevel |
| Blank / `0` | No permission | N/A | Not learnable unless already learned/basic/inherited |

Only positive whole numbers are valid numeric gates. Decimal, negative and arbitrary text values are invalid. Legacy `setupMovesheet()` is retired and must not be run. Learn is edited directly; b/y rows are not required.

Numeric level means eligibility only. It never auto-learns, persists or equips a move.

## 4. Pricing

**x:** MV prefix → `LearnCostMV`; SM → `LearnCostSM`; UL → `LearnCostUL`; other prefixes → MV fixed price.

**Numeric N:** `learnCost = round(N × Config.Movecostperlevel)`.

The coefficient must be finite and positive. Missing, zero, negative or invalid coefficient blocks a new numeric learning transaction with a Config error; never silently make it free.

Basic/inherited moves are free. A newly learned non-basic move is charged once per Minimon and persisted in `Learned`. Re-equipping a Learned move is free and does not require a new level gate. Do not charge again on slot changes.

## 5. Learning transaction

1. Authenticate and validate ownership, active state, locks, slot, species and move.
2. Reject if the move is already equipped.
3. Resolve free current/ancestor basic moves.
4. Validate membership in species move pool (x or positive integer).
5. If Learn exists, use its species-specific numeric gate; otherwise use legacy `Move.LvR`.
6. For a new numeric move, validate level and positive coefficient; for x, use fixed Config price.
7. Charge a new paid move once and persist its ID in Learned.
8. Equip in requested slot; preserve existing PP reset.

Client UI is informative. Server-side validation and pricing are authoritative.

## 6. Evolution

Learned IDs remain attached to the Minimon instance. The evolved species uses its own Learn column and gates. Do not copy old-species numeric gates, auto-learn or auto-equip on level-up/evolution. Existing basic/inherited move logic and explicit evolution move selection remain separate.

## 7. GAS / Vercel contract

Both implementations expose/use:
- `movePool[MinimonID]`: permitted IDs (x and positive integers), excluding b/y.
- `moveLearnLevels[MinimonID][MoveID]`: numeric required level.
- `hasMovesheet` (compatibility payload field): true when Learn is present; the source is Learn, not the old matrix.
- `learnCost.MV`, `learnCost.SM`, `learnCost.UL`, `learnCost.perLevel`.

Both server endpoints independently enforce eligibility and calculate identical prices. UI must show the same price and lock when level, funds or numeric price configuration is invalid.

## 8. Compatibility and migration

When Learn is absent, retain legacy Move Pool membership and Move.LvR gate. Legacy pool moves keep fixed Config pricing. Do not apply numeric pricing without an authoritative numeric Learn mark.

No player data migration or live workbook write is implied. SetupSheet seeding `Movecostperlevel = 0` is a placeholder; the Owner must set the actual live Config value separately.

## 9. Acceptance

- Numeric marks are eligible at/above exact required level and never auto-learn.
- x has no level gate and retains fixed Config price.
- Numeric N costs N × Movecostperlevel, rounded to whole coins.
- Missing/zero/invalid coefficient blocks new numeric learning.
- b/y free; blank/0 not permitted unless another free/learned rule applies.
- One-time charge, Learned persistence, free re-equip, two slots and PP reset remain.
- Legacy fallback only when Learn absent.
- GAS and Vercel behavior/pricing agree.
- Evolution preserves Learned without auto-learning.

## 10. Implementation touchpoints

GAS: `minimongame/Code.js`, `Training.js`, `Players.js`, `js_core.html`, `js_train.html`, `js_gallery.html`, `SetupSheet.js`. Vercel: `vercel-app/src/lib/google-sheets.ts`, `vercel-app/src/app/api/call/route.ts`. Test: `tests/MovesheetLearnset.selftest.cjs`.
