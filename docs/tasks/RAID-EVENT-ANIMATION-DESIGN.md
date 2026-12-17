# RAID — Event Animation System Design

**Status:** DESIGN DRAFT / VISUAL-ONLY. This is a static animation design deliverable. It does not implement Raid gameplay and does not change the TASK-0025 Weather gate.

## 1. Visual direction
- Match Minimon's established HD 2D cartoon / anime-RPG raster style. Crisp silhouettes, hand-painted shading, 2–3 value levels, restrained lighting and readable shapes.
- Reuse real Minimon sprites, existing environments, weather, VFX and backgrounds where verified. New props/VFX should be raster PNG with true alpha; do not replace the game's visual language with flat vector graphics.
- Minimon are the actors. Avoid emoji creatures, generic monster silhouettes as substitutes, or invented species.
- Use short, expressive, composable animation clips rather than rendering a unique long video for every event.

## 2. Architecture: template + event variant
There are 200 Event IDs in the current catalog, across 10 families (20 each). Build 10 reusable scene templates, with a named visual variant for each Event. A renderer resolves:
1. Event record and event-log sequence.
2. Family template and per-event variant.
3. Environment/background and real Minimon sprite references.
4. Outcome data from the authoritative event log.
5. Timeline clips and optional VFX/SFX keys.

The animation is a presentation layer only. It MUST NOT roll RNG, select targets, calculate damage, grant loot, alter HP, advance time, or change the Event count. It reads the already-resolved event log.

## 3. Shared scene timeline
- **0.0–0.4s:** transition from travel scene; preserve camera continuity.
- **0.4–1.4s:** establish the event cue and identify the interactable/threat.
- **1.4–2.8s:** reveal, interaction, approach, or hazard activation.
- **2.8–3.6s:** result cue; show actual outcome (damage/heal/reward/route result).
- **3.6s onward:** return to travel scene. Durations are family-specific in the mapping file.
- Combat scenes may continue as long as the battle log requires; never compress or omit gameplay actions just to fit the intro duration.

## 4. Family direction
| Family | Template | Core staging |
|---|---|---|
| COMBAT_SOLO | RAID_COMBAT_SOLO | Environmental tell → single real Creep reveal → battle framing |
| COMBAT_PACK | RAID_COMBAT_PACK | Multiple entry points → sequential arrivals → readable group formation |
| COMBAT_ELITE | RAID_COMBAT_ELITE | Ambient hush → low-angle signature reveal → elite pose/nameplate |
| COMBAT_AMBUSH | RAID_COMBAT_AMBUSH | Quiet travel/rest → warning tell → directional ambush → party reaction |
| REST | RAID_REST | Establish sanctuary → party settles → water/shelter/rest interaction → healing result |
| HAZARD | RAID_HAZARD | Warning tell → visible hazard source/path → affected Minimon reaction → resolved result |
| TREASURE | RAID_TREASURE | Discover object → approach → open/collect → reward reveal |
| BUFF | RAID_BUFF | Source appears → energy/aura travels to party → buff result indicator |
| ROUTE | RAID_ROUTE | Pan to terrain → show route/obstacle → traversal or choice → route result |
| MYSTERY | RAID_MYSTERY | Discover relic → inspect → mechanism/runes activate → result branch |

## 5. Combat presentation
- Use the actual Minimon sprite/animation set for both player team and Creep.
- Use the combat log as the shot list: actor, Move ID, target, accuracy, critical, type multiplier, damage, HP before/after, KO and outcome.
- A Move's cast/projectile/hit effects should reuse its VFX keys where available. Fallback to a restrained generic impact only when the log identifies the Move but its visual asset is missing; record a visual fallback warning.
- Do not show a hit before its resolved log action. Miss, immunity, shield, KO and flee must match the result.
- Pack and ambush scenes must preserve count, positions and entry direction from the event record.
- Elite scenes may have a unique intro pose and environment accent, but never change combat stats or grant extra turns.

## 6. Non-combat presentation
- REST: environment ambience and small party acting loops; healing is shown only if HP delta in log is positive.
- HAZARD: telegraph the hazard clearly before impact; avoid visual ambiguity about who is affected. Damage/avoidance is log-driven.
- TREASURE: open/collect once; show only actual Gold/Item deltas from log.
- BUFF: aura duration and icon follow the modifier's actual lifetime; no decorative aura may imply a buff that was not applied.
- ROUTE: landscape and traversal only. Do not change event timing, route duration or event count in the renderer.
- MYSTERY: object-specific interactions; result branch comes from resolver log. No generic portal used for every mystery event.

## 7. Technical clip contract
Each event map record includes:
- event ID/name/family, animationTemplate and variant
- sceneCue/opening, beats, camera
- durationSec and loopPolicy
- dataBindings and assetPolicy
- gameplayAuthority = VISUAL_ONLY_READ_EVENT_LOG

Recommended clip primitives: `scene.fade`, `camera.pan`, `camera.pushIn`, `sprite.enter`, `sprite.pose`, `sprite.play`, `prop.reveal`, `prop.interact`, `particle.burst`, `particle.loop`, `vfx.play`, `ui.result`, `scene.return`. These are design-level names, not existing APIs.

## 8. Performance and accessibility
- Target 30 FPS minimum on supported mobile devices; keep simultaneous particle counts bounded and pool particles.
- Use deterministic clip timing from event log timestamps so replay and Skip/Summary modes remain consistent.
- Full mode plays the complete scene; Summary plays key reveal/result beats; Skip jumps directly to the resolved log result.
- Respect reduced-motion preference: remove camera shake, shorten pans, reduce flashing and particle density.
- Never flash full-screen rapidly; keep result text readable and UI controls unobscured.

## 9. Asset production order
1. Shared travel transition, camera moves, dust/leaf/water/rune/impact particles.
2. Four combat intros (solo, pack, elite, ambush) and common combat action presentation.
3. Six exploration templates (rest, hazard, treasure, buff, route, mystery).
4. Per-event prop/variant overlays for all 200 IDs.
5. QA on representative low/high-end mobile devices and Full/Summary/Skip modes.

## 10. Acceptance checklist
- [ ] All 200 event IDs map to exactly one animation template and one named variant.
- [ ] No duplicate/missing event IDs.
- [ ] All actor sprites reference real Minimon IDs from catalog/event log.
- [ ] All gameplay outcomes are read from the event log; renderer does not mutate state.
- [ ] Every event has opening cue, beats, camera, duration and loop policy.
- [ ] Combat log actions, Move VFX, HP, damage, KO and result are visually consistent.
- [ ] Skip/Summary/Full produce the same underlying outcome.
- [ ] Mobile performance and reduced-motion checks pass.
- [ ] New assets match raster/alpha art direction.

## 11. Scope and gate
This commit is design documentation and static event-to-animation mapping only. No GAS/Vercel source, Raid runtime, Sheets/Config, balance values, gameplay or deployment is changed. TASK-0025 Weather remains the implementation gate.
