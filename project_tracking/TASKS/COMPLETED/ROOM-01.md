# DONE — ROOM-01: Fix nút Nâng cấp Phòng tập

**Completed:** 14 December 2026  
**Status:** DONE for source fix and Vercel Production deployment  
**Issue:** #25, under QA-FIX-01 / #24  
**Repository:** `quangvt221-ux/Mimon-appscript-code`  
**Branch:** `main`  
**Commit:** `a211417b24ab28d66768f2a2c7e4b2dbb359affe`  
**File:** `minimongame/js_room.html`  
**Production:** https://myminimon.vercel.app  
**Deployment:** `dpl_C7SbGYPPZ4GZFfeR4s817nC1HrXx` — READY

## Delivered
- Disable the Training Room Upgrade button when the player has insufficient coins.
- Keep the button synchronized when the coin balance changes.
- Recheck the balance when opening confirmation and immediately before sending the upgrade request.
- Preserve existing upgrade price, game rules, rewards, API, data schema and server-side validation.

## Tests recorded PASS
- JavaScript syntax.
- Logic harness at balances 399 / 400 / 401.
- Balance decrease after render.
- Final pre-API guard prevents request when balance is insufficient.
- `ROOM.ready=false` guard.
- Vercel client build and Production deployment READY.

## Explicitly NOT RUN
- Real-player gameplay operation in Production browser.
- Write request against Production database.
- Real browser verification on GAS.

This task is archived as DONE for its defined code/deployment scope. These NOT RUN items are limitations, not hidden PASS claims.
