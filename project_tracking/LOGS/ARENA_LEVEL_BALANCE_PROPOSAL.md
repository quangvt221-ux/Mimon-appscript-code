# ARENA — CREEP LEVEL & DIFFICULTY BALANCE PROPOSAL

**Version:** 0.1 — discussion draft  
**Date:** 2026-12-16  
**Status:** NOT YET APPROVED BY OWNER  
**Scope:** Documentation and balance design only. No gameplay code changes.

## 1. Objective

Keep Arena challenging and fair from low-level to high-level teams, while ensuring that:
- Raising Minimon levels remains meaningful.
- Stage progression makes later stages harder.
- Wave 2 and Wave 3 can be deliberately harder than Wave 1.
- Bosses are meaningfully stronger than ordinary creeps.
- A mixed-level team does not create unintended difficulty exploits.
- The difficulty curve remains understandable and data-driven.

Enemy level is only one input to difficulty. Final difficulty must also be assessed through enemy base stats, species/rareness, abilities, moves, type matchups, enemy count, spawn pacing, weather, and team recovery.

## 2. Current source behavior — verified

### 2.1 Stage level formula

Source: `minimongame/Stages.js`, functions `arenaCfg_()`, `arenaLvOf_()`, `stageIndex_()`.

Let:
- `A` = average level of all selected team Minimon.
- `T` = average level of the highest `ArenaBossTop` team members.
- `i` = Stage index, starting at 0 for the first Stage.
- `C` = `ArenaCreepOff`, fallback -3.
- `B` = `ArenaBossOff`, fallback 0.
- `S` = `ArenaStageStep`, fallback 1.

Then:

    CreepBaseLv = max(1, round(A + C + i * S))
    BossBaseLv  = max(1, round(T + B + i * S))

Default values:
- ArenaCreepOff = -3
- ArenaBossTop = 2
- ArenaBossOff = 0
- ArenaStageStep = 1
- ArenaLvRamp = 0

Important:
- Arena does not use `StageLvBase` / `StageLvRate` for this formula. `lvAddOf_()` is a separate shared helper and its result is not the Arena creep level formula.
- The client preview in `js_ui.html` uses the same Arena formula.
- The server calculates the authoritative values at Stage start and stores them in the run.
- The server's reward validation accepts reported enemy levels only up to a derived maximum. This validation ceiling is not the intended target level.

### 2.2 Stage wave adjustment

Source: `js_ui.html`, `arenaWaveLv()`; server reward cap in `Stages.js`.

    WaveCreepLv(k) = max(1, CreepBaseLv + round(ArenaLvRamp * (WaveData[k].lv - WaveData[0].lv)))

With the default `ArenaLvRamp = 0`, all three Stage waves use the same creep base level, regardless of the difference between W1/W2/W3 data levels.

Therefore:
- W1/W2/W3 count still affects the number of enemies.
- W1/W2/W3 level fields are present in data.
- Their differences affect actual Arena creep level only when ArenaLvRamp is greater than zero.

### 2.3 Boss level

- Boss uses the average of the top `ArenaBossTop` Minimon, not the average of the entire team.
- Default `ArenaBossTop = 2`.
- Boss offset defaults to 0.
- Boss receives the same Stage progression increment as creep.

### 2.4 Endless scaling

Source: `minimongame/Endless.js`, `endCfg_()`; client generator `endRoll()` in `js_battle.html`.

    CreepLv(wave) = max(1, ArenaBaseCreepLv + floor((wave - 1) * EndlessLvPerWave))
    BossLv(wave)  = max(1, ArenaBaseBossLv  + floor((wave - 1) * EndlessLvPerWave))

Default `EndlessLvPerWave = 0.5`.
- Creep level receives a small random variation around the calculated wave level (normally -1, 0 or +1).
- Boss spawns every `EndlessBossEvery` waves; default 4.
- Creep count grows separately and is capped by `EndlessMaxCreep`.

## 3. Worked examples using current defaults

All values below are calculated examples, not new design decisions. Assume a three-Minimon team unless stated otherwise.

### Example A — equal-level teams

| Team levels | Average A | Stage 1 creep | Stage 1 Boss | Stage 4 creep | Stage 4 Boss |
|---|---:|---:|---:|---:|---:|
| 10 / 10 / 10 | 10 | 7 | 10 | 10 | 13 |
| 20 / 20 / 20 | 20 | 17 | 20 | 20 | 23 |
| 50 / 50 / 50 | 50 | 47 | 50 | 50 | 53 |
| 80 / 80 / 80 | 80 | 77 | 80 | 80 | 83 |

Interpretation:
- Player level growth is followed one-for-one by creep level.
- The level gap remains -3 on the first Stage and increases by one for each later Stage.
- Boss is at team level on the first Stage when the two highest Minimon have equal levels.

### Example B — mixed-level team

| Team levels | Team average A | Top-2 average T | Stage 1 creep | Stage 1 Boss |
|---|---:|---:|---:|---:|
| 50 / 30 / 10 | 30 | 40 | 27 | 40 |
| 60 / 30 / 15 | 35 | 45 | 32 | 45 |
| 50 / 50 / 10 | 36.7 | 50 | 34 | 50 |

Interpretation:
- The low-level third Minimon lowers creep level because creep uses the whole-team average.
- The same low-level Minimon does not lower Boss level as much because Boss uses the top two.
- This creates a deliberate distinction between ordinary wave difficulty and Boss difficulty, but may also make a deliberately mixed team more efficient against ordinary creeps.

### Example C — Stage progression

Assume team 30 / 30 / 30, so average and top-2 average are both 30.

| Stage index | Displayed Stage number | Creep base | Boss base |
|---:|---:|---:|---:|
| 0 | 1 | 27 | 30 |
| 1 | 2 | 28 | 31 |
| 2 | 3 | 29 | 32 |
| 3 | 4 | 30 | 33 |
| 4 | 5 | 31 | 34 |
| 9 | 10 | 36 | 39 |

Interpretation:
- The current curve adds only one level per Stage.
- If there are many Stages, the difference between early and late stages can become meaningful, but the step is gradual.
- This is not the same as increasing difficulty per player level; team-level scaling and Stage progression are separate axes.

### Example D — Wave ramp

Assume Stage 1 team levels 30 / 30 / 30, so base creep level is 27. Suppose the Stage data has W1=1, W2=3, W3=5.

| ArenaLvRamp | Wave 1 | Wave 2 | Wave 3 |
|---:|---:|---:|---:|
| 0.0 (current default) | 27 | 27 | 27 |
| 0.5 | 27 | 28 | 29 |
| 1.0 | 27 | 29 | 31 |

Interpretation:
- `ArenaLvRamp = 0` makes the wave level fields have no effect on creep level.
- A ramp of 0.5 makes each +2 data-level difference add +1 actual level.
- A ramp of 1.0 directly transfers the full difference in Stage wave level to actual creep level.

### Example E — Endless progression

Assume team 30 / 30 / 30. Base creep = 27, Boss = 30. Default `EndlessLvPerWave = 0.5`.

| Wave | Creep base before random variation | Boss level if this is a Boss wave |
|---:|---:|---:|
| 1 | 27 | — |
| 2 | 27 | — |
| 3 | 28 | — |
| 4 | 28 | 31 |
| 5 | 29 | — |
| 6 | 29 | — |
| 7 | 30 | — |
| 8 | 30 | 33 |
| 9 | 31 | — |
| 10 | 31 | — |
| 12 | 32 | 35 |
| 20 | 36 | 39 |

Interpretation:
- A 0.5 level-per-wave parameter advances one full level every two waves.
- The random creep variation can make individual enemies differ slightly.
- Endless difficulty also grows through creep count, which increases separately until its cap.

## 4. What “difficulty remains consistent at every level” should mean

A constant level gap is not sufficient proof of constant difficulty. The level-to-stat growth curve, team stat growth, species base stats, rarity, abilities, moves, type matchups, enemy count and battle pacing all affect the result.

Recommended balance targets to measure in gameplay:
1. Average time to defeat an ordinary creep.
2. Average time to defeat the Boss.
3. Percentage of team HP lost per wave before recovery.
4. Number of Minimon KO per Stage.
5. Clear rate and average clear time by team-level band.
6. Effect of team composition (equal-level vs mixed-level).
7. Difference between Stage 1 and later Stages at the same team level.

Suggested player-level test bands (adjust to actual MAX_LEVEL):
- Early: near starting level.
- Early-mid: around 25% of level cap.
- Mid: around 50%.
- Late: around 75%.
- Endgame: near level cap.

At each band, test:
- Three Minimon at the same level.
- One high-level + two mid-level Minimon.
- One high-level + two low-level Minimon.
- A low-stat/species team and a high-stat/species team.

Do not tune level offsets until these tests show whether the current -3 creep gap and same-level Boss are too easy, fair or too hard.

## 5. Candidate balance models for Owner review

These are alternatives for discussion, not approved changes.

### Model A — Keep current scaling, add wave ramp
- Creep: average team level -3 + Stage progression.
- Boss: top-2 average +0 + Stage progression.
- Set ArenaLvRamp to a positive value so later waves are harder.
- Pros: minimal change, preserves existing player-vs-creep level advantage.
- Risk: if player stat growth is nonlinear, fixed level gap may not preserve difficulty at endgame.

### Model B — Creep closer to team level
- Creep: average team level -1 + Stage progression.
- Boss: top-2 average +1 or +2 + Stage progression.
- Add moderate wave ramp.
- Pros: more demanding at every player level.
- Risk: may make early game punishing, especially with rest penalty ×0.5 and recovery limits.

### Model C — Tiered offset by player level band
- Use a lower creep offset for early levels and gradually move toward parity at mid/endgame.
- Example only: early average levels use -4; mid levels -2; endgame -1.
- Boss offset similarly rises by band.
- Pros: allows early-game onboarding and endgame challenge.
- Risk: more tuning parameters and transition boundaries; can feel inconsistent if thresholds are visible.

### Model D — Preserve level gap; tune enemy strength by Stage difficulty
- Keep current level formulas.
- Use Stage enemy pool, rarity/species, boss stats, wave counts, weather and spawn pacing to create difficulty tiers.
- Pros: Minimon level remains meaningful; difficulty can be designed per Stage rather than forcing inflated levels.
- Risk: requires careful Stage data authoring and playtesting.

## 6. Initial recommendation for discussion

Do not immediately change the current creep offset. The existing formula already tracks team level at a 1:1 rate, which is a reasonable baseline for keeping the game relevant as players level up.

First:
1. Correct the documentation so it reflects the real Arena formula.
2. Audit actual Stage data and the game's MAX_LEVEL / stat growth curve.
3. Decide whether difficulty should be primarily increased through Stage progression, wave ramp, or enemy composition.
4. Test five level bands and mixed-team compositions.
5. Only then approve new offsets or a new formula.

A practical first experiment is Model A: retain the existing -3 creep offset and top-2 Boss baseline, then test ArenaLvRamp values 0.5 and 1.0 using representative Stages. This is a test proposal, not a final setting.

## 7. Owner decisions required

Before this proposal becomes an approved balance rule, Owner should decide:
- Should ordinary creeps be below, equal to, or above average team level?
- Should Boss be equal to the top-2 average, or have a positive level offset?
- Should wave 2 and wave 3 gain level through ArenaLvRamp?
- Should Stage progression add +1 level each Stage, or use difficulty tiers?
- Should mixed-level teams be balanced using the whole-team average, or should low-level members be prevented from lowering enemy level too much?

---
**Status:** discussion draft only. No code changes requested or made.
