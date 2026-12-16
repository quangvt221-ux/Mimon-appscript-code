# ARENA — TYPE POOL & WAVE COMPOSITION SPECIFICATION

**Version:** 1.0  
**Date:** 2026-12-16  
**Status:** OWNER-APPROVED DESIGN  
**Scope:** Arena Stage enemy selection, Type Pool, rarity composition and level rules. Documentation/design only; no gameplay code change is authorized by this document alone.

## 1. Purpose

Replace the current limited Stage `EnemyPool` concept with a weighted Type Pool. A Stage defines which Minimon Types may appear and their relative selection weights. The Arena encounter generator selects eligible Minimon from those Types according to the fixed rarity composition of each wave.

This specification preserves the three-wave Stage structure and defines the Owner-approved rules. It does not invent Type identifiers, Minimon IDs, rarity metadata or actual Stage weights; those must be read from the live Minimon data and Stage configuration.

## 2. Owner-approved decisions

| ID | Rule | Approved value |
|---|---|---|
| ATP-D01 | Stage Type Pool selection | Weighted |
| ATP-D02 | Duplicate policy | A Minimon ID may appear at most once within the same wave |
| ATP-D03 | Ultra Boss source | Ultra Boss must be selected from the Ultra candidates belonging to that Stage's Type Pool |
| ATP-D04 | Wave 1 composition | 3 Common |
| ATP-D05 | Wave 2 composition | 3 Common + 1 Rare |
| ATP-D06 | Wave 3 composition | 1 Ultra Boss + 1 Rare + 2 Common |
| ATP-D07 | Creep level progression | Creep level increases by exactly 1 level per wave |
| ATP-D08 | Boss level floor | Boss level must not be more than 2 levels below the highest-level Minimon in the player's selected team |

## 3. Terminology and source of truth

- **Type:** the canonical Minimon type/element key in the project's Minimon data. Use the exact source key; do not create aliases or infer types from names/art.
- **Type Pool:** the set of eligible Type keys configured for a Stage, each with a positive weight.
- **Rarity Pool:** all Minimon records matching a requested rarity and any required eligibility conditions.
- **Candidate:** a Minimon record that passes Type, rarity, Arena eligibility, level and Boss eligibility filters.
- **Wave-local uniqueness:** once a Minimon ID has been selected in a wave, it cannot be selected again in that same wave. The same ID may appear in another wave unless a separate rule is later approved.
- **Ultra Boss:** a candidate whose source rarity is Ultra and whose data/eligibility permits it to be used as a Boss. Ultra rarity alone must not be assumed to imply Boss eligibility unless the data model explicitly defines that equivalence.

Minimon master data is the source of truth for ID, Type, rarity, stats, moves and eligibility. Stage configuration is the source of truth for the Type weights. Runtime must not rely on client-provided candidate lists.

## 4. Stage Type Pool configuration

### 4.1 Weighted selection

Each Stage configures one or more Type keys with a positive numeric weight.

Conceptual example only (Type keys and values are illustrative, not actual project data):

| Type | Weight | Normalized chance |
|---|---:|---:|
| Type-A | 50 | 50% |
| Type-B | 30 | 30% |
| Type-C | 20 | 20% |
| **Total** | **100** | **100%** |

Weights are relative values. They do not have to sum to 100; runtime normalizes them:

    typeChance(type) = typeWeight(type) / sum(all valid type weights)

Rules:
1. Every configured Type key must resolve to a valid canonical Type in Minimon master data.
2. Every weight must be numeric, finite and greater than zero.
3. Duplicate Type keys in one Stage configuration are invalid; do not silently add or overwrite them.
4. A Stage must have at least one valid Type with a positive weight.
5. If weights sum to 100, they can be displayed as percentages; otherwise normalize by the total.
6. Weight controls Type selection, not rarity probability, Minimon level, stats or reward.
7. Weights are Stage-specific, so later Stages can introduce new Types or different proportions without changing the selection engine.

### 4.2 Selection algorithm

For each enemy slot:
1. Determine the required rarity/role for that slot (Common, Rare or Ultra Boss).
2. Build eligible candidates for each Type in the Stage Type Pool by intersecting:
   - canonical Type match;
   - required rarity;
   - Arena enemy eligibility;
   - level eligibility for this slot/wave;
   - Boss eligibility for the Ultra Boss slot;
   - not already selected in this wave.
3. Remove Types that have no eligible candidate for the required slot.
4. Renormalize the configured weights across the remaining eligible Types.
5. Randomly select a Type using the normalized weights.
6. Randomly select one eligible Minimon of the required rarity from that Type.
7. Add its ID to the wave-local used-ID set.
8. Continue until all slots are filled.

This is a two-stage weighted selection: first Type, then Minimon within the selected Type. Unless a future design explicitly adds per-Minimon weights, eligible Minimon within one Type/rarity bucket have equal selection probability.

**Important:** If a Type has no candidate for a particular rarity/level/role, it is excluded for that slot and the remaining Type weights are renormalized. The generator must not silently select a different rarity or a Type outside the Stage pool to fill the slot.

If no eligible candidate exists across all configured Types for a required slot, Stage configuration is invalid for that wave. Return a controlled configuration error and identify Stage, wave and missing rarity/role. Do not start a partially composed wave.

## 5. Fixed three-wave composition

The following composition is fixed and must not be randomized:

| Wave | Slot requirements | Total enemies |
|---|---|---:|
| 1 | Common × 3 | 3 |
| 2 | Common × 3; Rare × 1 | 4 |
| 3 | Ultra Boss × 1; Rare × 1; Common × 2 | 4 |

### 5.1 Wave 1

- Select three distinct Common Minimon.
- Each slot independently performs weighted Type selection using the eligible Type set.
- No duplicate Minimon ID within Wave 1.

### 5.2 Wave 2

- Select three distinct Common Minimon and one Rare Minimon.
- Type weighting is applied independently to every slot, after filtering by that slot's required rarity.
- No duplicate Minimon ID among all four enemies in Wave 2.

### 5.3 Wave 3

- Select one Ultra Boss, one Rare and two Common Minimon.
- The Ultra Boss is selected only from Ultra Boss-eligible candidates whose Type belongs to the Stage Type Pool.
- Select the Boss slot using the same Stage Type weights, renormalized over Types with at least one eligible Ultra Boss.
- Select the Rare and Common slots using their respective rarity filters and the same Type weights.
- No duplicate Minimon ID among all four enemies in Wave 3.
- The Boss is one of the four Wave 3 enemies; do not add an extra fifth enemy unless the Owner changes the composition.

### 5.4 Uniqueness scope

Uniqueness is per wave, not per Stage:
- A Minimon used in Wave 1 may appear again in Wave 2 or Wave 3.
- Within one wave, the same Minimon ID cannot occupy two slots, even if the slots request different rarities due to inconsistent source data. Rarity must be resolved from canonical data.

## 6. Level rules

### 6.1 Creep level

Keep the existing Stage base creep level calculation:

    CreepBaseLv = max(1, round(teamAverageLevel + ArenaCreepOff + stageIndex * ArenaStageStep))

Then apply the approved wave progression:

    CreepLv(wave) = max(1, CreepBaseLv + (wave - 1))

Therefore:
- Wave 1 = base creep level.
- Wave 2 = base creep level + 1.
- Wave 3 Common/Rare Creep = base creep level + 2.
- Every creep slot in the same wave uses the same target level unless a later rule explicitly introduces level variation.

The existing Stage defaults remain as currently sourced unless changed separately:
- `ArenaCreepOff = -3`
- `ArenaStageStep = 1`

This rule supersedes the old effective behavior where default `ArenaLvRamp = 0` caused all waves to use the same creep level. The old `ArenaLvRamp` mechanism must not be layered on top of the new +1-per-wave rule; avoid double scaling. The implementation audit must determine whether the old setting is removed, ignored for Stage, or migrated. Do not silently apply both.

### 6.2 Boss level

Keep the existing Boss base formula as one input:

    BossBaseLv = max(1, round(topTeamAverage(ArenaBossTop) + ArenaBossOff + stageIndex * ArenaStageStep))

Then apply the Owner-approved lower bound:

    BossMinAllowedLv = max(1, highestSelectedTeamLevel - 2)
    BossLv = max(BossBaseLv, BossMinAllowedLv)

This means the Boss may be equal to or higher than the highest team Minimon minus two levels, but never lower. It does not impose a maximum Boss level above the team.

Example:
- Team levels 50 / 30 / 10.
- Existing Boss base (top two average, default offset 0) = 40.
- Highest team level = 50; minimum allowed Boss level = 48.
- Final Boss level = max(40, 48) = 48.

For equal levels 30 / 30 / 30, the existing Boss base is 30 and the floor is 28, so Boss remains level 30.

### 6.3 Stage progression

The existing `stageIndex * ArenaStageStep` contribution remains. Stage progression and wave progression are separate:
- Later Stage raises the base level.
- Later wave adds +1 within that Stage.
- Do not count the wave increment twice through `ArenaLvRamp` or W1/W2/W3 data-level differences.

### 6.4 Level caps and validation

- Apply the game's actual Minimon/enemy level bounds from source; do not invent a cap.
- Server-generated enemy levels are authoritative.
- Client reports must be validated against the server-generated wave/slot composition and level, not merely a broad maximum.
- The reward validation ceiling is not a substitute for the actual generated level.
- If Boss floor exceeds a configured enemy-level cap, this is a configuration/design conflict that must be surfaced; do not silently clamp without recording the resulting rule.

## 7. Stage authoring and data model

The existing Stage column `EnemyPool` is currently present in the Stage reader. The exact live format and all consumers must be audited before migration.

Recommended logical content for `EnemyPool` is a weighted Type mapping, not a list of fixed Minimon IDs. Conceptual examples:

    TYPE_A:50,TYPE_B:30,TYPE_C:20

or a structured JSON object if the sheet/import pipeline safely supports it:

    {"TYPE_A":50,"TYPE_B":30,"TYPE_C":20}

These are alternative representations, not two simultaneous formats. Choose one canonical serialized format after checking existing parsing conventions and spreadsheet editing ergonomics. Do not assume literal Type keys shown here exist in the game.

Recommended data contract:
- Stage ID: stable existing Stage identifier.
- EnemyPool: canonical weighted Type entries.
- Wave composition: fixed global Arena rule from this specification; do not duplicate it in every Stage row unless a future per-Stage override is explicitly approved.
- Minimon master data: ID, canonical Type key(s), rarity, Arena eligibility, Boss eligibility, level/stat/move metadata.

If a Minimon has multiple Types, it is eligible under each matching Type key. Its probability is derived from the selected Type bucket; it must not be counted repeatedly inside one bucket. If the same Minimon matches multiple configured Types, the selection process must prevent duplicate candidate entries for that ID within a slot-selection pass. The wave-local uniqueness rule still applies across slots.

## 8. Validation and fallback behavior

Validate Stage Type Pool before allowing the Stage to start:
- Empty EnemyPool.
- Malformed entry or unsupported serialization.
- Unknown Type key.
- Duplicate Type key.
- Zero, negative, non-finite or non-numeric weight.
- Type with no Arena-eligible Minimon.
- Insufficient Common candidates for a wave.
- Insufficient Rare candidates for Wave 2 or Wave 3.
- No eligible Ultra Boss in the Stage Type Pool.
- Insufficient distinct candidates after wave-local duplicates are excluded.
- Minimon missing canonical rarity or Type data.
- Enemy level outside the supported source-defined range.

Do not silently:
- replace a missing Rare with Common;
- replace an Ultra Boss with Rare;
- select an Ultra Boss outside the Stage Type Pool;
- select a Type excluded by the configured weights;
- duplicate a Minimon within a wave;
- start a wave with fewer enemies than specified.

A configuration validation report should identify Stage ID, wave, required rarity/role, failing Type keys and the reason no candidates remain.

## 9. Examples

All Type names below are placeholders.

### Example A — weighted Type choice

Stage Type Pool:
- Type-A weight 50
- Type-B weight 30
- Type-C weight 20

For a Common slot, if all three Types have eligible Common candidates, selection chances are 50%, 30%, 20%.

For an Ultra Boss slot, suppose only Type-A and Type-C have eligible Ultra Boss candidates. Renormalized weights are:
- Type-A: 50 / 70 = 71.43%
- Type-C: 20 / 70 = 28.57%
- Type-B is excluded for this slot because it has no eligible Ultra Boss.

### Example B — full wave compositions

| Wave | Example selected units | Validity |
|---|---|---|
| 1 | Type-A Common, Type-B Common, Type-A Common (different IDs) | Valid |
| 2 | Type-A Common, Type-C Common, Type-B Common, Type-A Rare | Valid |
| 3 | Type-C Ultra Boss, Type-A Rare, Type-B Common, Type-A Common | Valid |

A repeated Type is allowed; a repeated Minimon ID in the same wave is not.

### Example C — level

Team 30 / 30 / 30, Stage index 0, defaults:
- Average team level = 30.
- Creep base = max(1, round(30 - 3)) = 27.
- Wave 1 Creep = 27.
- Wave 2 Creep = 28.
- Wave 3 Common/Rare = 29.
- Existing Boss base = 30; Boss floor = 28; final Boss = 30.

Team 50 / 30 / 10, Stage index 0:
- Average team level = 30.
- Creep base = 27.
- Wave 1 = 27; Wave 2 = 28; Wave 3 Common/Rare = 29.
- Existing top-2 Boss base = 40.
- Boss floor = 50 - 2 = 48.
- Final Boss = 48.

## 10. QA and acceptance criteria

### Configuration/data QA
- [ ] Every Stage Type Pool parses and normalizes correctly.
- [ ] All Type keys resolve to canonical Minimon Types.
- [ ] Weights reject invalid values and duplicate keys.
- [ ] Every Stage can fill all required rarity/role slots.
- [ ] Boss candidate pool contains at least one eligible Ultra Boss.
- [ ] Candidate counts are sufficient for wave-local uniqueness.
- [ ] No missing/invalid rarity, Type or Arena eligibility metadata.

### Generator QA
- [ ] Weighted selection frequencies converge to configured weights over a sufficiently large sample, accounting for candidate scarcity and per-slot renormalization.
- [ ] Rarity composition is exact for all three waves.
- [ ] No duplicate Minimon ID within any wave.
- [ ] Repeats across different waves remain allowed.
- [ ] Ultra Boss always belongs to the Stage Type Pool and is Boss-eligible.
- [ ] Missing candidate pools fail safely and identify the configuration issue.
- [ ] Client and server show/use the same generated enemies.

### Level QA
- [ ] Creep rises exactly +1 from Wave 1 to Wave 2 and +1 from Wave 2 to Wave 3.
- [ ] Stage progression increment remains separate from wave increment.
- [ ] Boss level is never below highest team level minus 2.
- [ ] Old `ArenaLvRamp` does not double-apply wave progression.
- [ ] Server result validation checks generated level and identity per slot.
- [ ] Test equal-level and mixed-level teams at early, mid and endgame levels.

### Gameplay QA
- [ ] Measure clear rate, time-to-kill Common/Rare/Boss, team HP loss, KO rate and run duration by level band.
- [ ] Test different Type weight distributions and Type matchups.
- [ ] Test rest penalties, wave recovery, weather and buffs alongside the new enemy composition.
- [ ] Test Stage start, win, loss, retreat, disconnect and duplicate finish.
- [ ] Keep source review, unit, integration, Gallery, gameplay and cross-mode regression evidence separate.

## 11. Implementation boundaries and unresolved source audit

This is an approved design specification, not permission to modify code or deploy.

Before implementation, coding agent must inspect:
1. Current Stage `EnemyPool` values and all parser/consumer locations.
2. Canonical Type and rarity fields in Minimon data and how multi-Type species are represented.
3. Arena eligibility and Boss classification data; if absent, propose a minimal data field rather than guessing.
4. Stage spawn generation and server/client authority boundaries.
5. Existing W1/W2/W3 level fields and all uses of `ArenaLvRamp`.
6. Server reward report validation and whether it can verify exact generated enemy IDs/levels.
7. GAS and Vercel implementations separately; do not assume parity.

No code changes, merge or deployment are included in this documentation task. Any schema migration must preserve existing Stage data until the new parser and validation are tested.

---
**Owner-approved:** ATP-D01 through ATP-D08.  
**Implementation status:** Not implemented / not verified in gameplay.
