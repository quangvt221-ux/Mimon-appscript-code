# Movesheet Learnset Architecture

**Minimon Battle | 22 December 2026 | Owner-confirmed**

## Owner rule

A positive integer in a Movesheet cell is the minimum Minimon level required to become eligible to learn that move. It does **not** automatically learn, record, or equip the move. The player must still choose the move in Training and complete the existing learn action.

## Source of truth

- `Minimon`: species ID and basic `Move1` / `Move2`.
- `Evolution`: ancestry used to determine inherited basic moves.
- `Movesheet`: per-species move eligibility and required level; authoritative when present.
- `Move`: combat definition. `LvR` is legacy fallback only when Movesheet is absent.
- `Config`: `LearnCostMV`, `LearnCostSM`, `LearnCostUL` are fixed prices for `x`; `Movecostperlevel` is the multiplier for numeric Movesheet cells.
- Player inventory state: two equipped slots and persistent `Learned` move IDs.

## Movesheet cell contract

| Cell | Meaning | Level gate |
|---|---|---|
| `b` | Basic move of this species | None; free |
| `y` | Basic move inherited from an ancestor | None; free |
| `x` | Explicitly permitted move | None |
| Positive integer | Explicitly permitted move | Current Minimon level must be >= the cell value |
| Blank / `0` | No permission | Not learnable unless already learned/basic/inherited |

Only positive whole numbers are valid gates. Decimal, negative, and arbitrary text values are not learnable marks. `setupMovesheet()` regenerates b/y from Minimon and Evolution; user-entered x/numeric cells must remain intact.

## Learning transaction

1. Authenticate and validate ownership, active status, locks, slot, species, and move.
2. Reject a move already equipped in either slot.
3. Resolve free moves from current/ancestor basic Move1/Move2.
4. Check membership in the species move pool (x or positive integer).
5. If Movesheet exists, apply the per-species numeric level gate. If absent, retain legacy Move.LvR behavior.
6. A move already in the instance's Learned list can be re-equipped without a second charge or a new level gate.
7. For a newly learned non-basic move, charge once and persist the ID in Learned: `x` uses the fixed price selected by move-ID prefix (`LearnCostMV/SM/UL`, other prefixes use MV); a positive integer Movesheet cell costs `required level × Movecostperlevel`. Round the result to a whole coin. If the multiplier is missing/zero, reject the numeric move with a Config error rather than making it free.
8. Preserve the existing PP reset after changing a move slot.

Reaching the required level changes eligibility only. It must not write to Learned or either equipped slot.

## Evolution

Existing Learned IDs remain attached to the Minimon instance. The new species gets its own Movesheet column and level requirements. Do not copy old-species numeric gates to the new species and do not auto-learn or auto-equip on evolution. Existing basic/inherited move handling and the evolution screen's explicit two-move selection remain separate.

## GAS / Vercel parity

- Keep `movePool` as an array of eligible IDs for existing consumers; include x and positive integers, exclude b/y.
- Expose `moveLearnLevels[MinimonID][MoveID]` for numeric cells.
- Expose `hasMovesheet` to distinguish authoritative Movesheet from legacy fallback.
- GAS and Vercel server paths must enforce the same gate.
- Client lock/display is informative; server validation is authoritative.
- `learnCost` exposes fixed MV/SM/UL prices plus `perLevel`; GAS and Vercel use the same pricing rule.
- No spreadsheet values are migrated or rewritten by this code change.

## Touched files

- `minimongame/Code.js`: Movesheet parsing and learn-level map.
- `minimongame/Training.js`: GAS server gate.
- `minimongame/Players.js`, `minimongame/js_core.html`: payload and client state.
- `minimongame/js_train.html`: Training lock and level label.
- `minimongame/js_gallery.html`: species-specific unlock level label.
- `vercel-app/src/lib/google-sheets.ts`: Vercel catalog parsing.
- `vercel-app/src/app/api/call/route.ts`: Vercel server gate.

## Acceptance criteria

- Numeric cells are listed as eligible moves but remain locked below their required level.
- At/above the required level the player may choose the move; no automatic learning occurs.
- x is eligible at any level; b/y remain free; blank/0 is not permitted.
- `x` retains fixed Config prices; numeric cells cost required level × `Movecostperlevel`.
- One-time cost, Learned persistence, free re-equip, two slots, and PP reset are unchanged.
- Legacy Move Pool + Move.LvR behavior applies only when Movesheet is absent.
- GAS and Vercel agree.
- Evolution neither auto-learns nor discards Learned IDs.
