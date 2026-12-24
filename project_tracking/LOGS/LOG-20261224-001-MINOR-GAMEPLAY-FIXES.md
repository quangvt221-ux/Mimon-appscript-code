# LOG-20261224-001 — Minor gameplay fixes: Training Room and reward notifications

- **Date/time + timezone:** 2026-12-24, Asia/Ho_Chi_Minh
- **Actor:** ChatGPT + Owner direction
- **Related task / test / incident / release:** Small fixes outside the formal task register; no task ID assigned.
- **Repository / branch:** `quangvt221-ux/Mimon-appscript-code` / `main`
- **Commit SHAs:** see commit list below.

## Scope

Independent small corrections made directly on `main`, as requested. No feature redesign, data migration, or deployment was performed.

## Actions performed

### Training Room — harvest interaction
- Checked the client harvest button and click handler in both the GAS source and the runtime copy.
- The collect action is handled before the generic `ROOM.ready` guard, so unrelated room loading state does not block the harvest action.
- Kept the actual safety conditions: no collection while preparation is incomplete (`roomTrUnready()`) or while another room action is busy.
- The button still displays a preparing/disabled state while any transport entry is not ready.
- Checked GAS server `TrainingRoom.js`: collection has a server-side fallback that calculates a missing prepared summary before settlement.
- Checked Vercel `route.ts` and `room_collect_once`: Vercel collection requires prepared transport summaries; the client readiness gate is therefore retained and no bypass was added to the server/database path.

### Reward notifications
- Reduced notification density and constrained width.
- Auto-dismiss is 6.5 seconds.
- Clicking opens the supplied action, or the Reward Hub by default.
- A claim increments a claim-generation marker and removes currently displayed notices.
- The async hub refresh only shows a notice if Pending rewards still exist and no claim happened since the notice request began.
- Initialized `HUB.claimedAt` explicitly in both hub copies.
- Corrected the stale source comment that said notifications lasted 20 seconds.

## Files changed

- `minimongame/js_room.html`
- `minimon-stats/Runtime_js_room.html`
- `minimongame/js_ui.html`
- `minimon-stats/Runtime_js_ui.html`
- `minimongame/js_hub.html`
- `minimon-stats/Runtime_js_hub.html`

## Commits

- Room UI source: `0df5f848`, `8ff876b4`
- Room runtime copy: `414d138a`, `043d7921`
- Notification UI source: `9177305b`, `deaa996a`
- Notification runtime copy: `e41502b9`, `2dbec4f3`
- Hub source: `1d3c622c`, `66a1b2ca`
- Hub runtime copy: `78d36264`, `954d8a79`

## Verification and limitations

- **Static source inspection:** Completed for the six GAS source/runtime files and Vercel API route.
- **Behavioral parity checked:** Room collect readiness, pending-state guard, toast dismissal/click behavior, and stale-notification suppression.
- **Vercel backend:** Inspected `roomPrepare`, `roomCollect`, `hubList`, and `hubClaim`; the room RPC settlement contract requires prepared summaries.
- **Vercel client build path:** Inspected `vercel-app/scripts/build-client.mjs`; Vercel builds `public/game.html` by including the current `minimongame/*.html` sources, so the notification and room UI changes are in the Vercel build input. The build itself was not executed.
- **GAS backend:** Inspected `TrainingRoom.js` collection fallback.
- **Automated build/CI:** No GitHub Actions push workflow runs or commit status checks were returned for the inspected commits.
- **Live runtime QA:** Not performed. No signed-in GAS/Vercel gameplay session was available for exercising these interactions end-to-end.
- **Deployment:** Not performed. Commits on `main` do not prove that GAS or Vercel production is serving these revisions.

## Open issues / next steps

- Owner should perform a short live smoke test in GAS and Vercel before treating the UI behavior as runtime-verified:
  1. Have at least one Minimon in transport; wait for preparation to finish; confirm harvest is enabled and succeeds.
  2. Trigger a mode result with a Pending reward; confirm the compact notice appears, clicking opens Reward Hub, and it disappears after 6.5 seconds.
  3. Claim the reward before a delayed refresh completes; confirm no stale Pending notice reappears.
- If any live test fails, append a dated correction to this log or create a task if the scope is no longer a small isolated fix.
