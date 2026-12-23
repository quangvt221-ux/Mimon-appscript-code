# Arena Gameplay — Human Guide

Arena có hai nhánh Stage và Endless. Phân biệt quy tắc Owner-approved với trạng thái code và gameplay acceptance. Các giá trị fallback có thể bị Config override.

---

# ARENA GAMEPLAY SPECIFICATION

**Version:** 1.0  
**Date:** 2026-12-16  
**Status:** OWNER-APPROVED DESIGN BASELINE  
**Repository:** quangvt221-ux/Mimon-appscript-code  
**Source baseline:** GAS files inspected on main.

## 1. Purpose and authority

This document defines the approved Arena gameplay baseline for the two Arena branches: Stage and Endless. It distinguishes rules explicitly approved by the Owner from behavior found in inspected source.

Evidence labels:
- APPROVED: explicitly selected by the Owner.
- CONFIRMED IN SOURCE: found in the inspected GAS source.
- TO VERIFY: requires a complete data-sheet/runtime audit before implementation or gameplay acceptance.

This is a gameplay specification, not evidence that Arena has passed gameplay QA. No gameplay code, merge, or deployment is authorized by this document alone.

## 2. Owner decisions

| ID | Domain | Approved decision |
|---|---|---|
| ARENA-D01 | Structure | Keep both Stage and Endless as separate Arena branches. |
| ARENA-D02 | Stage entry | No player ticket/attempt counter for Stage. Stage access is not limited by a Stage ticket system. |
| ARENA-D03 | Minimon rest | Keep two rest tiers: ordinary participation = 1 hour at ×0.5 power; KO = 2 hours at ×0.25 power. Rest is a power penalty, not a hard participation lock. |
| ARENA-D04 | Between-wave recovery | Keep recovery of 20% maximum HP and reset of move/basic-attack cooldowns between waves. |
| ARENA-D05 | Rewards | Keep the existing reward design for Stage and Endless; do not redesign the economy in this task. |

### Explicit separation

- Stage has no player ticket system.
- Minimon rest remains active for both Stage and Endless.
- Endless retains its own cooldown/run limiter, independent from Stage entry. The current source default is 60 minutes from run start.
- 1vs1 tickets/cooldowns are a separate mode and are not Arena rules.

## 3. Arena structure

### 3.1 Stage

**CONFIRMED IN SOURCE**

- Player selects a configured Stage from the Stage data list.
- Stage is a finite encounter with three waves.
- Wave 1 and Wave 2 use their configured enemy counts and levels.
- Wave 3 is the final wave and includes a Boss encounter.
- Clearing all three waves results in victory.
- Losing the entire player team results in defeat.
- Player may retreat; retreat ends the run and is reported separately from victory/defeat.
- Stage data contains name, difficulty, reward budget, wave count/level settings, enemy pool, description, map/presentation references and weather settings.

**APPROVED DESIGN**

- Stage remains the finite, selectable progression branch of Arena.
- No Stage ticket is required to start a Stage.
- Stage progression, enemy composition, map and reward content remain data-driven; do not hardcode individual Stage content in the engine.

### 3.2 Endless

**CONFIRMED IN SOURCE**

- Endless is a separate, unbounded wave run.
- Run ends when the team is defeated or the player retreats.
- A separate cooldown is started at run entry and cannot be bypassed by closing the tab.
- Endless records run count, best wave and best timestamp.
- Current source defaults/configuration fallbacks:
  - Cooldown: 60 minutes.
  - First wave creep count: 4.
  - Creep growth: 0.5 per wave (integer count uses the source formula).
  - Maximum creep count: 14.
  - Enemy level growth: 0.5 per wave.
  - Boss interval: every 4 waves.
  - Minimum validated wave duration: 6 seconds.
  - Wave reward base: 20 gold, growth 0.1.
  - Wave XP base: 30.
  - Drop interval: every 4 waves; maximum drops: 6.
  - Endless enabled by default.
- These are fallback values; Config can override them.

**APPROVED DESIGN**

- Keep Endless as a separate Arena branch with its own progression, run record, cooldown and reward calculation.
- Do not apply Stage tickets to Endless or use Endless cooldown as a Stage ticket.

## 4. Participation and team eligibility

**CONFIRMED IN SOURCE**

- Team is resolved from the player's saved team selection.
- Team capacity is 3 Minimon (CFG.TEAM_MAX).
- An empty team is rejected.
- A Minimon assigned to Training Room is rejected from Arena participation.
- Each participating Minimon can receive up to 2 eligible Arena buffs.
- Buff inventory and eligibility are validated server-side.
- A Minimon currently resting is still eligible; its combat stats are scaled by the applicable rest multiplier.
- Stage and Endless start calls record the participating team and rest state server-side.
- Stage start has no player ticket deduction. Endless start checks its own cooldown before starting.

**Specification**

1. Validate the selected team on the server before creating the run.
2. Validate Training Room occupancy and buff ownership/mode eligibility.
3. Apply rest and buff modifiers when building battle units.
4. Do not introduce a Stage ticket counter, daily Stage attempts, or per-Stage attempt quota without a new Owner decision.
5. The authoritative team, rest state, run identity and rewards must not be accepted solely from client claims.

**TO VERIFY**
- Exact UI behavior for unavailable Minimon, team order, buff assignment and error messaging.
- Whether every Arena-related UI entry point uses the same server-side eligibility checks.

## 5. Minimon rest system

### 5.1 Approved rest tiers

| Trigger | Rest duration | Power multiplier |
|---|---:|---:|
| Participates in an Arena run and does not KO | 1 hour | ×0.5 |
| Is KO during the run | 2 hours | ×0.25 |

These are approved to remain unchanged.

### 5.2 Runtime behavior

**CONFIRMED IN SOURCE**

- At run start, server records a 1-hour rest window for each participating Minimon unless it already has a longer rest window.
- A Minimon already resting can still enter the battle.
- Rest severity determines its power multiplier: severity 1 = ×0.5; severity 2 = ×0.25.
- At run completion, a KO Minimon receives the 2-hour tier; a surviving Minimon receives the 1-hour tier.
- A pre-existing longer rest is preserved rather than shortened.
- The rest timer is stored with the Minimon inventory state and returned to the client.

**Specification**

- Rest is not a hard lock.
- Rest multiplier applies to the participating Minimon's combat stats as currently implemented; do not silently reinterpret it as a damage-only multiplier.
- Rest timestamps and severity are server-authoritative.
- Stage and Endless share this Minimon rest system.
- Retreat does not bypass the rest rule. The current result flow records the team's rest and applies the KO tier to units reported as KO.

**TO VERIFY**
- Audit the full stat pipeline to establish precisely which derived stats, buffs and effects are multiplied and in what order.
- Verify disconnect, abandoned-run, duplicate-report and missing-report behavior in live gameplay.

## 6. Stage map, enemy pool, level and waves

### 6.1 Stage data

**CONFIRMED IN SOURCE**

The Stage reader maps positional columns into these fields:

- ID, name, difficulty, reward gold.
- W1 count and level.
- W2 count and level.
- W3 count and level.
- EnemyPool.
- Description.
- Desktop image and mobile image.
- TS map reference and TS speed.
- Weather, weather-on duration and weather-off duration.

The Stage table is read by stageRead_() in Code.js.

### 6.2 Wave flow

**CONFIRMED IN SOURCE**

- Stage has three waves.
- The battle runtime advances to the next wave when no living non-clone enemy remains and no pending spawn queue remains.
- After a completed wave, the engine runs wave recovery.
- Stage victory is declared after wave 3.
- If every player-side non-clone Minimon is KO, the run is a defeat.
- Boss and enemy spawn ordering, spawn timing and exact wave composition are engine/data behavior and must be checked against the Stage data and spawn functions when tuning a specific Stage.

### 6.3 Level scaling

**CONFIRMED IN SOURCE**

Server function `arenaLvOf_(levels, stageIndex)` calculates the Arena base levels.

Let A be the average level of all selected Minimon, T the average level of the highest `ArenaBossTop` members, and i the Stage index starting at zero:

    creepBaseLv = max(1, round(A + ArenaCreepOff + i * ArenaStageStep))
    bossBaseLv  = max(1, round(T + ArenaBossOff + i * ArenaStageStep))
    waveCreepLv = max(1, creepBaseLv + round(ArenaLvRamp * (waveDataLv - wave1DataLv)))

Default values:
- `ArenaCreepOff=-3`
- `ArenaBossTop=2`
- `ArenaBossOff=0`
- `ArenaStageStep=1`
- `ArenaLvRamp=0`

Important distinctions:
- `StageLvBase` / `StageLvRate` and `lvAddOf_()` are separate shared scaling helpers; they are not the Arena creep-level formula.
- With default `ArenaLvRamp=0`, W1/W2/W3 data-level differences do not change actual creep level. A positive ramp is required for those differences to affect level.
- Boss level uses the top `ArenaBossTop` Minimon, not the average of the whole team.
- Client preview and server start calculation use the same base formula.
- Server reward validation separately applies an upper bound to reported kill levels. This is a validation ceiling, not the intended target level.

**TO VERIFY**
- Reconcile live Stage sheet values and client/server reported level ceilings for each Stage.
- Audit whether map/image/weather references are consistently used by desktop and mobile layouts.
- Confirm intended behavior for malformed or empty EnemyPool rows.
- Test whether whole-team average creates an undesirable incentive to include low-level Minimon to lower creep levels.

## 7. Endless wave scaling

**CONFIRMED IN SOURCE**

The current source fallback configuration is:

| Parameter | Default |
|---|---:|
| Cooldown | 60 minutes |
| Boss interval | 4 waves |
| Base creep count | 4 |
| Creep growth | 0.5 per wave |
| Maximum creep count | 14 |
| Enemy level growth | 0.5 per wave |
| Minimum wave duration validation | 6 seconds |
| Wave gold base | 20 |
| Wave gold growth | 0.1 |
| Wave XP base | 30 |
| Drop interval | 4 waves |
| Maximum drops | 6 |

Creep count formula:

    count(wave) = min(maxCreep, base + floor((wave - 1) * growth))

Boss is scheduled when wave modulo EndlessBossEvery equals zero.

These are configuration defaults, not immutable design constants. Any balance changes require data/config review and a separate Owner decision if they change the approved game experience.

## 8. Between-wave recovery

**APPROVED: keep the existing behavior.**

**CONFIRMED IN SOURCE** in js_battle.html:

- At the end of each completed wave, every living player-side non-clone Minimon heals by 20% of its maximum HP, capped at maximum HP.
- Both move cooldown slots are reset.
- Basic attack cooldown and skill cooldown state are reset.
- Queued skill selection is cleared.
- Ability trigger clear is invoked for each eligible living Minimon.
- KO units do not receive recovery.
- The recovery amount is configurable through ArenaWaveHeal, with fallback 0.2.

This is an end-of-wave transition, not an extra consumable or player action.

## 9. Rewards and progression

### 9.1 Stage rewards

**APPROVED: keep the current reward design.**

**CONFIRMED IN SOURCE**

- Server calculates gold and XP from the submitted run report, subject to server-side validation and caps.
- Kills already recorded can earn kill gold and XP even if the run ends in defeat or retreat.
- Stage victory receives the remaining win portion of the Stage reward budget.
- Stage reward pool is split using CFG.GOLD_KILL_SHARE (fallback 0.8) for the kill pool; the remainder is the win-only portion.
- Actual kill gold depends on enemy level, rarity and Boss/creep classification.
- XP includes a Stage share based on difficulty and team size, plus kill XP; Ability XP multipliers may apply.
- A drop roll is performed at run completion; the win flag is passed into the drop logic.
- XP is converted to level-up candy using the configured XP charge; remainder is retained.
- If Reward Hub is enabled, the server logs the reward as pending collection rather than directly crediting the player. Otherwise it applies the reward directly.
- Duplicate finish submissions are guarded by cached final results to avoid duplicate reward grants.

Important: the Stage vangThuong value is a shared reward budget. It is not a guaranteed win payout in addition to all kill rewards.

### 9.2 Endless rewards

**CONFIRMED IN SOURCE**

- Endless rewards are calculated at the end of the run from validated kills and cleared waves.
- Kill rewards and wave reward/XP use Endless-specific configuration.
- Drop cadence and maximum drop count are separately configured.
- Endless records best wave and run count.
- Reward Hub behavior is shared with the game's central reward flow where enabled.

Stage and Endless reward formulas are distinct. Keeping the current reward system means retaining both existing formulas, not forcing them into one formula.

### 9.3 Reward integrity

- Server remains authoritative for gold, XP, candy, drops, rest state and best-wave records.
- Client reports are bounded by the server's run/team context, allowed enemy counts and level limits.
- Finish requests must remain idempotent.
- Do not increase rewards or alter drop rates as part of unrelated Arena refactoring.

## 10. Other Arena systems in scope

The following systems affect Arena gameplay and must be included in the feature-support and regression matrix. Their detailed rules remain governed by their own approved contracts and source behavior; this document does not authorize redesigning them.

- Battle team, unit stats and level scaling.
- AI, targeting, movement, chase/kiting, attack range and speed.
- Basic attack and two move slots, PP, cooldown, target and range.
- Damage Core adapter, physical/special/true/fixed damage, type/STAB/weather modifiers, critical hit, Shield and Armor.
- Status effects, MoveEffect, Reflect, Thorn, HP-/HPO- and Ability triggers.
- Clone, Size Shift and Summon, including spawn and cleanup.
- Buffs, held items and battle-start consumption.
- Weather and Stage-specific weather timing.
- Boss behavior and enemy spawn queues.
- VFX, audio, battle feedback and result UI.
- Result synchronization, Reward Hub, persistence and anti-abuse validation.
- Disconnect, retry, duplicate finish and cleanup behavior.

Do not silently change the shared Damage Core formula or MoveEffect grammar while completing Arena.

## 11. Source map

Inspected GAS source files on main:

| File | Relevant responsibility |
|---|---|
| minimongame/Stages.js | Stage start/finish, rest, Stage level scaling, Stage reward calculation |
| minimongame/Endless.js | Endless config, cooldown, start/finish, wave and reward validation |
| minimongame/Players.js | Player/team data, Stage config exposure, ArenaWaveHeal and related runtime config |
| minimongame/Code.js | Stage sheet reader/schema, global constants including team cap and rest durations |
| minimongame/js_battle.html | Arena battle runtime, rest stat multiplier, wave transition and recovery, result reporting |
| minimongame/Index.html | Main navigation and Arena view mounting |

Key functions/constants:
- startStage, finishStage, arenaCfg_, arenaLvOf_ — Stages.js
- startEndless, finishEndless, endCfg_, endWaveCount_ — Endless.js
- CFG.TEAM_MAX, CFG.REST1, CFG.REST2, CFG.GOLD_KILL_SHARE — Code.js
- stageRead_ — Code.js
- waveRecover, buildReport, runReport, instToBase — js_battle.html

## 12. Implementation and QA acceptance gates

This specification is the approved baseline for subsequent implementation. It does not itself mark TASK-0017 complete.

### Required discovery/implementation checks
- [ ] Build a source-to-spec matrix for all Arena mechanics and relevant data columns/config keys.
- [ ] Verify client and server agree on Stage wave composition, Boss timing, enemy count and level.
- [ ] Verify Stage has no player ticket deduction or hidden attempt limit.
- [ ] Verify Endless cooldown is independent from Stage and cannot be bypassed by reload/closing tab.
- [ ] Verify rest tiers, multipliers, preservation of longer rest and behavior on win/loss/retreat/disconnect.
- [ ] Verify recovery amount, HP cap, cooldown reset and Ability clear trigger.
- [ ] Verify reward calculations for win/loss/retreat, including Reward Hub on/off, drops, XP conversion and duplicate submission.
- [ ] Verify Clone/Summon/Size Shift and all status/effect cleanup.
- [ ] Verify damage adapter and shared Damage Core integration without changing the approved core formula.
- [ ] Run unit tests, integration tests, Arena gameplay tests and cross-mode regression as separate evidence.
- [ ] Test GAS and Vercel independently if Arena is exposed in both deployments.
- [ ] Record actual gameplay evidence and Owner acceptance.

### Explicit non-goals
- No Stage tickets, daily attempts or per-Stage quota.
- No redesign of Minimon rest.
- No change to between-wave recovery.
- No reward economy redesign.
- No change to shared Damage Core or MoveEffect contracts.
- No unapproved merge or deployment.

## 13. Open verification items

The following are not Owner decisions and must not be guessed:
1. Exact Stage list, names, map presentation, difficulty ordering and per-Stage enemy pools: audit live Stage sheet.
2. Exact client spawn sequence and Boss timing for each Stage: inspect spawn functions and test each representative Stage.
3. Full stat application order for rest, buff, held item, Ability and other combat modifiers.
4. Exact drop probability and item-pool behavior: inspect rollDrop_ and live Item data.
5. Exact Endless reward growth/rounding and per-wave validation: test server/client parity.
6. Browser/gameplay evidence for mobile, desktop, disconnect/retry and Reward Hub on/off.
7. Vercel Arena route parity: verify separately; GAS source inspection does not prove Vercel behavior.

---
**Owner-approved decisions:** ARENA-D01 through ARENA-D05.  
**Current status:** Design baseline approved; implementation audit and gameplay QA remain open.


## 14. Owner-approved Type Pool and wave composition

The detailed design is maintained in `GAME_MECHANICS/ARENA_TYPE_POOL_SPEC.md`. That document is the authoritative specification for Stage enemy selection and supersedes the older limited EnemyPool interpretation once implementation is completed.

Owner-approved rules:
- Stage `EnemyPool` is a weighted Type Pool, using canonical Type keys and Stage-specific positive weights.
- Weighted selection is performed by Type first, then by eligible Minimon of the required rarity within that Type. Weights are renormalized over Types that have eligible candidates for the current slot.
- Wave 1: 3 Common.
- Wave 2: 3 Common + 1 Rare.
- Wave 3: 1 Ultra Boss + 1 Rare + 2 Common.
- Ultra Boss must be Boss-eligible, Ultra rarity and belong to the Stage Type Pool.
- A Minimon ID may appear only once within a wave; reuse in another wave is allowed.
- Creep level increases by exactly +1 per wave from the existing Stage base creep level. Do not also apply the old `ArenaLvRamp` wave scaling on top.
- Boss level is at least `highest selected team Minimon level - 2`, while retaining the existing Boss base formula as the other input.

Implementation status: approved design only. Stage EnemyPool serialization, Minimon Type/rarity/Boss metadata, candidate validation, server authority and GAS/Vercel parity require source audit before implementation. This section does not authorize code changes, merge or deployment.


---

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
