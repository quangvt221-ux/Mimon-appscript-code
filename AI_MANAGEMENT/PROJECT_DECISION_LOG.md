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
