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
- Read GAME_MECHANICS/ARENA_GAMEPLAY_SPEC.md. Source audit was performed on GAS main; no gameplay code changed.
- TASK-0017 remains in discovery/implementation QA: source/data parity, full mechanics matrix and actual Arena gameplay tests remain open.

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
