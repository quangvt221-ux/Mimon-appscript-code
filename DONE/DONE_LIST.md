# DONE TASK LIST

**Last updated:** 22 December 2026

Only tasks with explicit completion/Owner acceptance are listed here. Partial or mode-level follow-up work remains in the active tracker.

| Task | Name | Completion date | Evidence | Archive |
|---|---|---|---|---|
| DAMAGE-SYSTEM | Damage System — shared core and code integration | 16/12/2026 | Owner accepted closure; PR [#45](https://github.com/quangvt221-ux/Mimon-appscript-code/pull/45), merge commit `3cefd5078208d95264ed70885b7b6f4e14bb9fc8` | [DAMAGE-SYSTEM.md](DAMAGE-SYSTEM.md) |
| ROOM-01 | Fix nút Nâng cấp Phòng tập | 14/12/2026 | Commit `a211417b24ab28d66768f2a2c7e4b2dbb359affe`; Vercel Production deployment READY | [ROOM-01.md](ROOM-01.md) |
| TASK-0024 | Hoàn thiện chế độ Raid | 22/12/2026 | Owner xác nhận GAS test thành công, Vercel tạm ổn; PR #64 merge commit `6fb0709d4342a3e19329500cb0195fbbce11da63`; Supabase RAID-03 migration + grants đã xác minh | [TASK-0024-RAID.md](TASK-0024-RAID.md) |
| TASK-0026 | Raid Canvas Event Animation | 22/12/2026 | Owner xác nhận GAS test thành công; UI Playwright 23 PASS; thuộc PR #64 | [TASK-0026-RAID-CANVAS.md](TASK-0026-RAID-CANVAS.md) |

## Important boundaries
- Damage System completion means the shared foundation/code integration was accepted. It does **not** mean every game mode has passed gameplay QA or that GAS/Vercel parity is complete.
- ROOM-01 is DONE for the code fix and Vercel Production deployment. Manual real-account gameplay verification and GAS browser verification were NOT RUN.
- TASK-0005 is not listed: only Preview read-only scope was completed; gameplay write remained untested/blocked.
- TASK-0006 is not listed: Reward Hub was merged but Production deployment was not completed.
- TASK-0001/0002/0003 are not listed: their gameplay/mode-wide acceptance remains incomplete.
- UI-01 and HOTFIX-2026-12-17 are not listed: runtime/gameplay QA remains pending.

- TASK-0024 được đóng theo xác nhận mới nhất của Owner: GAS test thành công, Vercel tạm ổn. Không tiếp tục để task ở trạng thái chờ smoke test Vercel.
- TASK-0026 được đóng cùng đợt; pixel atlas TASK-0027 vẫn là hạng mục riêng.
