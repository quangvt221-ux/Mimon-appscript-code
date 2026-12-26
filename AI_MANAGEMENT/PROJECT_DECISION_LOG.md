# HISTORICAL DECISION LOG ADDENDUM — 16–17 DECEMBER 2026

> Preserve these older decision records for traceability. The current consolidated decision log is `project_knowledge/OPERATIONS/DECISION_LOG.md`; check it before applying any decision.

---

# MINIMON BATTLE — PROJECT DECISION LOG ADDENDUM

## D-006 — Close the shared Damage System task
- **Date:** 2026-12-16
- **Decision:** Owner considers the overall Damage System task complete after PR #45 merged the full `migration/damage-system-core` branch into `main`.
- **Scope:** Shared Damage Core foundation, contracts, source integration and documentation.
- **Qualification:** This is task-level closure, not a claim that every mode has complete adapter integration or gameplay QA PASS. Per-mode runtime work continues in TASK-0017–TASK-0024.
- **Evidence:** PR #45; merge commit `3cefd5078208d95264ed70885b7b6f4e14bb9fc8`.
- **Status:** APPROVED / COMPLETED BY OWNER.

## D-007 — MoveEffect catalog is a living reference
- **Date:** 2026-12-16
- **Decision:** Consolidate known MoveEffect mechanics including `hp-`, `hpo-`, Shield, Armor, Reflect, Thorn, True Damage ratio, Fixed Damage, Clone, Size Shift and Summon.
- **Qualification:** `hpo` is the current-HP token supported by current documentation/source. Do not invent a separate `hp0` token without parser/MoveGuide evidence. Preserve mode-specific differences and mark unverified behavior.
- **Status:** APPROVED.
- **Evidence:** `GAME_MECHANICS/12B_MOVE_EFFECT_CATALOG.md` section 17.

## D-008 — Complete one mode at a time
- **Date:** 2026-12-16
- **Decision:** Shift the next phase from shared Damage System work to completing one mode at a time.
- **Tasks:** TASK-0017 Arena; TASK-0018 1vs1; TASK-0019 Global Champion; TASK-0020 RPG; TASK-0021 Static/TS; TASK-0022 TD; TASK-0023 Dungeon; TASK-0024 Raid.
- **Required sequence:** source/lifecycle discovery → feature support matrix → owner-approved mechanics order → scoped implementation → mode gameplay QA → shared-system regression → Owner acceptance.
- **Status:** APPROVED.
- **Evidence:** GitHub Issues #46–#53; `docs/tasks/TASK-0017.md`–`TASK-0024.md`.

## ARENA-D01–ARENA-D05 — Arena gameplay baseline
- **Date:** 2026-12-16
- **Domain:** Arena / Stage and Endless.
- **Approved by:** Owner.
- **Decisions:**
  1. Keep Stage and Endless as separate branches within Arena.
  2. Stage has no player ticket or attempt quota.
  3. Keep Minimon rest: 1 hour at ×0.5 after ordinary participation; 2 hours at ×0.25 when KO. Rest remains a power penalty, not a hard lock.
  4. Keep between-wave recovery: 20% maximum HP and cooldown reset.
  5. Keep the existing reward system for both Stage and Endless.
- **Separation:** Endless retains its own cooldown/run limiter; this is not a Stage ticket. Minimon rest is shared by both branches. 1vs1 ticket rules are unrelated.
- **Specification:** GAME_MECHANICS/ARENA_GAMEPLAY_SPEC.md.
- **Source audit:** minimongame/Stages.js, Endless.js, Players.js, Code.js, js_battle.html and Index.html on main.
- **Status:** APPROVED DESIGN BASELINE. Implementation audit and gameplay QA remain open; this decision does not authorize gameplay code changes, merge or deployment.

## ARENA-D06–ARENA-D13 — Weighted Type Pool and fixed wave composition
- **Date:** 2026-12-16
- **Domain:** Arena Stage enemy generation and level balance.
- **Approved by:** Owner.
- **Decisions:**
  1. Stage `EnemyPool` is to represent a weighted Type Pool, using canonical Minimon Type keys and Stage-specific positive weights.
  2. Selection is weighted by Type first, then by eligible Minimon within the selected Type and required rarity. Weights are renormalized over Types that have eligible candidates for the current slot.
  3. Wave 1: Common ×3.
  4. Wave 2: Common ×3 + Rare ×1.
  5. Wave 3: Ultra Boss ×1 + Rare ×1 + Common ×2.
  6. Ultra Boss must be Ultra, Boss-eligible and belong to the Stage Type Pool.
  7. No duplicate Minimon ID within the same wave; reuse across different waves is allowed.
  8. Creep level increases exactly +1 per wave from the existing Stage base creep level. The old `ArenaLvRamp` must not double-apply this progression.
  9. Boss level floor is highest selected team Minimon level minus 2; retain the existing Boss base formula as the other input and use the higher result.
- **Specification:** `GAME_MECHANICS/ARENA_TYPE_POOL_SPEC.md`; linked from `GAME_MECHANICS/ARENA_GAMEPLAY_SPEC.md`.
- **Unresolved implementation details:** exact EnemyPool serialization, actual Type keys and weights per Stage, source fields for Boss eligibility, multi-Type representation and GAS/Vercel parity must be audited from live data/code before implementation.
- **Status:** APPROVED DESIGN. Documentation only; no code change, merge or deployment authorized.

## D-009 — Approve merge and production release of 17 December hotfix
- **Date:** 2026-12-17
- **Decision:** Owner explicitly authorized merging the current consolidated game-engine branch to `main`.
- **Scope:** Arena pool/formation fixes; Minimon availability rules; RPG rarity progression; arrival animation; Training Room loading text; Dungeon availability, range indicators and reward presentation.
- **Evidence:** PR [#55](https://github.com/quangvt221-ux/Mimon-appscript-code/pull/55), squash merge commit `c72e0cc007c2eecf99c4a451cbdcaaf5881a5ea8`.
- **Deployment evidence:** Vercel Production deployment `dpl_AivwBvgGKsCLiqvRMh7213YpbfqJ` reached READY for the same commit; production alias https://myminimon.vercel.app.
- **Qualification:** Production deployment readiness is confirmed; gameplay acceptance is not. Arena, RPG, formation editor, lock behavior, Training Room loading, and Dungeon visual/reward flows require actual in-game verification. No GAS deployment is claimed.
- **Status:** APPROVED / MERGED / VERCEL PRODUCTION READY; GAMEPLAY QA PENDING.
