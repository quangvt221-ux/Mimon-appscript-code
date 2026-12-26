# MINIMON BALANCE / VFX — SEPARATE PROJECT LOG

**Project type:** Parallel side project  
**Relationship to Minimon Battle main project:** Independent; does not block, complete, or change the status of main-game tasks.

## Purpose
1. Balance Minimon/gameplay parameters through analysis and controlled tuning.
2. Develop and refine VFX assets, effect concepts, timing and visual presentation.
3. Keep experiments, proposals, asset work and observations available as a historical log without mixing them into the main task board.

## Tracking boundary
- Do not add Balance Lab or VFX Lab work to the main project's active task count.
- Do not treat Balance/VFX commits as completion evidence for a main-game task unless a specific integration change is separately linked and verified.
- Main-game integration of an asset or balance change requires its own approved task/scope, source changes, tests and Owner acceptance.
- This file is a chronological log, not an active task register.

## Log

### 17 December 2026 — Repository activity observed
The following recent commit subjects were visible in the repository history:
- Minimon Balance Lab: preserve selected Minimon when filtering the list.
- Minimon Balance Lab: load IconId.
- Animation/VFX Labs: add Minimon filters.
- VFX Lab: align VFX layer order and modifier documentation.
- VFX Lab: improve lifecycle and intermediate evolution display.
- VFX Lab: activate Attack and Hit poses.
- VFX Lab: add VFX Tint and Timeline diagnostics.
- VFX Lab: synchronize parser and Timeline timing with Battle Engine.
- VFX Lab: fix parser syntax.

**Evidence boundary:** these commit subjects establish repository activity, not that every Lab workflow is fully accepted or deployed. Balance/VFX remains a parallel workstream.

## Future entries
Append dated entries with:
- Goal / experiment.
- Files/assets touched and commit/PR.
- Parameters or visual decisions changed.
- Test/render evidence.
- Result, limitations and next experiment.
- Whether any output was separately approved for integration into the main game.


### 26 December 2026 — Embed VFX Alignment Lab in Balance Lab
- **Goal:** bring the standalone Minimon/VFX alignment preview into the existing Balance Lab web app, under its existing **VFX Lab** tab (the active tab renderer is `viewVfxGame`).
- **File:** `minimon-stats/Index.html`.
- **Implementation:** added an embedded alignment panel with Minimon/VFX image uploads, Minimon sheet row selector (Front Idle, Move Right, Back Idle, Attack Right, Hurt Right, Die), independent Minimon FPS and VFX FPS, VFX Back/Front layer toggles, zoomed preview, runtime coordinate readout and adjustable sprite/VFX/shadow parameters.
- **Renderer alignment:** preview default shadow Y is `+0.30R), matching the current game renderer. Removed the old preview reset assumption of `+0.85R`.
- **Animation lifecycle:** preview animation stops and releases uploaded object URLs when the Balance Lab view is rebuilt or left.
- **Commit:** `8b852a4ab122b2c3332b50d4247279c5e57e814f`.
- **QA:** helper JavaScript syntax PASS; active VFX tab invocation, row/FPS controls, 3× preview zoom, default shadow and layer order verified from source. Inline script blocks parse except the expected Apps Script template block, which requires GAS expansion. Full Apps Script runtime / browser interaction test NOT RUN.
- **Scope:** Balance Lab tooling only; no gameplay values, Sheets or main-game runtime behavior changed by this entry.
