# HISTORICAL HANDOFF SNAPSHOT — 16 DECEMBER 2026

> This file is preserved as historical context. Its task list, branches, deployment state and next steps are stale. Current handoff: `project_knowledge/OPERATIONS/CURRENT_HANDOFF.md`.

---

# MINIMON BATTLE — CURRENT HANDOFF

**Snapshot: 16 December 2026**

## Repository / runtime
- Code repo: `quangvt221-ux/Mimon-appscript-code`.
- Owner tests GAS from `main`; GitHub merge is not a GAS deployment.
- Damage branch merged via PR #45; merge commit `3cefd5078208d95264ed70885b7b6f4e14bb9fc8`.
- No Production deployment is confirmed by this handoff.

## Damage System
- Owner has closed the overall Damage System task.
- Read `GAME_MECHANICS/DAMAGE_SYSTEM_COMPLETION.md`.
- MoveEffect catalog section 17 consolidates `hp-`, `hpo-`, Shield, Armor, Reflect, Thorn, True ratio, Fixed Damage and references to Clone/Size Shift/Summon.
- `hpo` is the current-HP token; do not rename it `hp0` without parser/MoveGuide evidence.
- Mode-level Damage Core integration and gameplay QA are not automatically complete.
- Critical Hit rebuild remains separate Issue #44.

## Next phase: mode completion
- TASK-0017 Arena — #46.
- TASK-0018 1vs1 — #47.
- TASK-0019 Global Champion — #48.
- TASK-0020 RPG — #49.
- TASK-0021 Static/TS — #50.
- TASK-0022 TD — #51.
- TASK-0023 Dungeon — #52.
- TASK-0024 Raid — #53.

Start each mode with source/lifecycle discovery and feature matrix. Owner approves mechanic order and any rule change. Implement in small scopes, test actual gameplay, then run shared-system regression. GAS and Vercel evidence must be recorded separately.

## Arena — approved design baseline (16 December 2026)
- Owner approved ARENA-D01–ARENA-D05: keep Stage + Endless; no Stage tickets; keep Minimon rest (1h ×0.5 / KO 2h ×0.25); keep 20% max-HP + cooldown reset between waves; keep current rewards.
- Endless cooldown remains independent from Stage tickets; Minimon rest applies to both branches.
- Owner additionally approved weighted Type Pool and fixed Stage wave composition, recorded as ARENA-D06–ARENA-D13.
- Read `GAME_MECHANICS/ARENA_GAMEPLAY_SPEC.md` and `GAME_MECHANICS/ARENA_TYPE_POOL_SPEC.md`.
- Type Pool decisions: Stage-specific weighted canonical Types; weighted Type then rarity-eligible Minimon; no repeated Minimon ID within a wave; Ultra Boss only from Ultra Boss-eligible candidates in the Stage Type Pool.
- Wave 1: 3 Common. Wave 2: 3 Common + 1 Rare. Wave 3: 1 Ultra Boss + 1 Rare + 2 Common.
- Creep gains +1 level per wave from existing Stage base. Boss level floor = highest selected team Minimon level -2, while retaining existing Boss base formula.
- The exact EnemyPool serialization, live Type keys/weights, Boss eligibility field and multi-Type data model still require source/data audit. The specification does not invent these values.
- No gameplay code changed, no merge/deploy authorized. TASK-0017 implementation and actual Arena gameplay QA remain open.

## Branch cleanup
- Merge-history cleanup candidates: `migration/damage-system-core` (#45), `docs/task-registry-unification` (#40), `migration/vercel-rpg-ts-td` (#32).
- Preserve `main`, backup branch, `task-44-rebuild-crit`, and all branches not proven obsolete.
- `migration/vercel-reward-hub` merged into `migration/vercel-playable-mvp`, not directly into main; inspect ancestry before deleting either.
- Branch deletion was not performed: available GitHub connection exposes branch search but no branch-delete action.

## Rules
- Owner approves gameplay rules, acceptance, merge and deployment.
- Never infer runtime PASS from syntax, unit tests, Gallery or build.
- Mark unrun tests NOT RUN.
- No unapproved merge/deploy/publish.

## Release update — 17 December 2026 (PR #55)

- **Status:** merged to `main`; Vercel Production deployment is **READY**.
- **PR:** [#55](https://github.com/quangvt221-ux/Mimon-appscript-code/pull/55), squash merge.
- **Main commit:** `c72e0cc007c2eecf99c4a451cbdcaaf5881a5ea8`.
- **Production URL:** https://myminimon.vercel.app
- **Deployment:** `dpl_AivwBvgGKsCLiqvRMh7213YpbfqJ`, target production, state READY, commit matches main.
- **Code scope:** Arena Stage pool fallback rarity selection; Arena team save lock validation and team suggestions; Minimon cross-mode availability guards; RPG pickup pool rarity unlock by floor; arrival car orientation/smoke placement; duplicate Training Room loading caption removal; Dungeon independent selection from RPG/Global Champion pool locks; Dungeon attack-range line styles; animated Dungeon reward reveal.
- **Important separation:** Arena Stage pool and RPG pickup pool are separate systems. RPG floors unlock Common (floor 1), Rare (floor 2), Ultra (floor 3), Legend (floor 4). Arena wave pool fix does not change RPG pool logic.
- **QA evidence:** Vercel Production deployment READY for exact main commit. No claim of end-to-end gameplay acceptance. Actual Arena wave composition, formation save/suggestion, lock behavior across modes, RPG floor rarity progression, Training Room loading display, Dungeon availability/range colors/reward animation remain **NOT RUN / awaiting Owner gameplay verification**.
- **GAS:** no GAS deployment is evidenced by this GitHub/Vercel release.
- **Next:** Owner verifies gameplay in production; log any reproducible issue with mode, steps, expected/actual and screenshot/video. Do not mark affected mode tasks fully DONE until acceptance.


## Tracking reset — 17 December 2026

- Completed task reports are archived under DONE/; the canonical completed-name index is DONE/DONE_LIST.md. Do not repeat completed tasks in active progress summaries.
- Minimon Balance/VFX Lab is a separate parallel side project. Its history is in PROJECT_LOGS/MINIMON_BALANCE_VFX_LOG.md and is excluded from main-game task tracking.
- New active focus: TASK-0025 Weather System, GitHub Issue #56.
- Weather discovery starts read-only on main. Existing commits: fd32351 (separate Weather from Move multipliers), 69da010 (route Arena status/weather damage through Shield adapter), a61709b (route Arena DoT/Weather and Clone explosion through typed Fixed Damage Core). These are source history, not independent Weather acceptance.
- First inspect minimongame/js_status.html, minimongame/Code.js, minimongame/Stages.js, Move parser/engine call sites and any Vercel counterpart. Do not change rules, Sheet/Config, merge or deploy before Owner approval.


## Weather discovery update — 17 December 2026

- TASK-0025 / Issue #56 is the active focus. First source pass is read-only.
- Arena GAS has Weather rule handling in minimongame/js_status.html and Stage map weather cycle via stageWxPick/stageWxTick; js_battle.html calls weatherTick and stageWxTick.
- Weather sheet loading/validation is in minimongame/Ability.js; Player bootstrap returns weatherList_(); Stage schema carries Weather/WeatherOn/WeatherOff.
- Vercel has Weather sheet mapping in google-sheets.ts and a turn-based Weather engine in game-engines.generated.js for RPG. Do not infer other mode support or parity.
- Candidate gap: wxUnitTick is defined in js_status.html but was not seen called in inspected js_battle/js_action tick blocks. Keep as TO VERIFY, not a confirmed bug.
- No live Sheet read, automated Weather test, gameplay test, GAS deploy or Vercel deploy was performed in this discovery pass.
- Full details and source blob SHAs: docs/tasks/TASK-0025.md.
