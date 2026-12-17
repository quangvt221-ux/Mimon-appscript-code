# Stage Data

Canonical file: `stages.json` (data version **1.1.3**).

## Stage Type Pool

Each Stage has a curated pool of **4–5 canonical Minimon Types** selected to match the map theme. Across all six Stages, **all 18 canonical Types must appear at least once**. Every Type currently has `weight: 1`, so eligible Types have equal relative selection weight. Runtime selection must:

1. Filter each Type to Minimon candidates eligible for the current slot by Rarity. Normal slots use Common/Rare; the Boss slot uses Ultra/Legend.
2. Remove Minimon IDs already selected in the current Wave.
3. Discard Types with no eligible candidates, then renormalize the configured weights across the remaining Types.
4. Select a Type by its weight, then select a Minimon from that Type's eligible candidates.

No repeated Minimon ID is allowed within a Wave; repeats across Waves are allowed. If a slot has no eligible candidate, treat it as a configuration/data error. Do not silently change rarity or duplicate an ID.

**Boss selection:** Boss is selected from the same Stage Type Pool as other enemies. Its Rarity must be `Ultra` or `Legend`; no separate `BossEligible` field is used.

## Curated pools

| Stage | Map theme | Type Pool |
|---|---|---|
| S1 – Đồi cỏ non | Meadow / beginner area | Grass, Bug, Normal, Flying, Fairy |
| S2 – Hẻm Đá | Rocky canyon | Rock, Ground, Steel, Fighting, Ghost |
| S3 – Thủy cung | Aquarium / water | Water, Ice, Electric, Flying, Psychic |
| S4 – Nhà máy | Electric industrial plant | Electric, Steel, Fire, Dark, Flying |
| S5 – Bằng Sơn | Icy mountain | Ice, Water, Ground, Rock, Flying |
| S6 – Hỏa diệm sơn | Volcanic mountain | Fire, Ground, Rock, Dragon, Poison |

Pools are thematic, not a hard counter roster. The six pools collectively cover all 18 canonical Types. In each individual five-Type pool, no single attacking Type may have a multiplier of >=2 against more than 3 of its 5 listed single-Type members. This is a Type-level safeguard; dual-Type Minimon still require the normal Type Chart calculation.

## Global Type coverage

The union of all six Stage pools must contain **all 18 canonical Types at least once**. Each individual Stage still contains exactly five Types. Current coverage is audited against `typechart/types` when this data is updated.

## Fixed Wave composition

- Wave 1: 3 Common.
- Wave 2: 3 Common + 1 Rare.
- Wave 3: 1 Boss (Ultra/Legend) + 1 Rare + 2 Common.
- No repeated Minimon ID within a Wave; repeats between Waves are allowed.
- Creep level increases by 1 each Wave. Boss level is at least the highest selected team Minimon level minus 2.

## Preserved fields

Stage IDs, names, difficulty, gold reward, all three Wave counts/levels, descriptions, image IDs, map fields and weather fields are retained from the Stage spreadsheet snapshot. The old `enemyPool` list of fixed Minimon IDs is replaced by `typePool`.

## Integration status

- GAS Stage loader reads `game_engine/stage/stages.json` from GitHub as the canonical fallback, and overlays a populated `TypePool` column from the Google Sheets Stage tab when present. A missing/empty sheet TypePool uses the GitHub JSON pool; a malformed populated TypePool is reported as a data error.
- Vercel reads the Stage tab directly from Google Sheets and parses the same weighted `TypePool` schema. It accepts `StageID` or `ID` as the Stage key. The GitHub JSON retains the same `typePool` array format.
- TypePool accepts a JSON array of `{type, weight}` objects, a JSON object keyed by Type, or a delimited list such as `Grass:1;Bug:1` (weight defaults to 1). Exactly five distinct canonical Types with positive weights are required.
- GAS server builds the three Stage Wave plans from the Type Pool and current Minimon catalog. Boss candidates use `Ultra` or `Legend` Rarity and the same Stage Type Pool.
- Client battle flow consumes the server-issued Wave plan and preloads the selected Minimon sprites.
- The Minimon tab remains the source of the current Minimon roster, Types and Rarity.
- Runtime smoke tests against a deployed GAS instance and cross-mode regression tests are still pending. This branch is not merged or deployed.
