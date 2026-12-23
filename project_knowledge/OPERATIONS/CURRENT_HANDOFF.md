# Current Handoff

## Trình tự tiếp nhận
1. Đọc README và package liên quan trong project_knowledge.
2. Kiểm tra task đang mở trong hệ thống quản lý task hiện hành.
3. Đối chiếu source, branch và commit thực tế.
4. Đọc decision log trước khi thay đổi behavior hoặc kiến trúc.
5. Báo cáo fact, unknown, risk và đề xuất tách biệt.

Không coi handoff là bằng chứng thay thế source hiện hành.

## Move learning data migration — 2026-12-22

- The normalized `Learn` tab is now the authoritative source for move eligibility. Columns A-D are `MinimonID`, `MoveID`, `LearnType`, `RequiredLevel`; E-F are user-owned formula columns and must never be written by automation.
- Wildcards: `MinimonID=Any`; `MoveID=Any`, element, or Category (`Physical`, `Special`, `Status`). Exact selectors override broader selectors.
- Basic/current and inherited moves are derived from Minimon + Evolution. Do not generate or restore b/y rows in Learn.
- GAS and Vercel catalog readers were migrated to Learn. Old Movesheet matrix / Move Pool readers remain compatibility fallbacks only when Learn is absent. `setupMovesheet()` is retired and throws instead of rewriting the old matrix.
- QA/build/runtime parity and deployment are still pending; do not claim production deployment from source commits alone.

### Live Learn data audit — 22/12/2026

- SheetDB snapshot: 1,428 Learn records; 215 Move records; 217 Minimon records.
- LearnType counts: blank 1,055; b 236; y 126; x 11. Reader uses blank + positive RequiredLevel as numeric gate, x as no-level-gate permission, and ignores legacy b/y rows because basic/inherited moves are derived.
- Four current global species rows use MinimonID=Any (MV000 level 0, MV014 level 10, MV047 level 12, MV038 level 10). No MoveID=Any row was present in the snapshot; code supports it, as well as element and Category selectors.
- No duplicate MinimonID/MoveID pairs; no unknown Minimon/Move references among non-b/y rows; no malformed LearnType/RequiredLevel values found in the snapshot.
- E-F formula columns were read only; no workbook write was performed during code migration.
- Live data audit is not a substitute for executing the automated test, build, runtime parity or deployment checks.

- Audit note: 5 legacy b/y rows do not match the current Minimon.Move1/Move2 or ancestor chain: rows 20 (M094/MV010), 21 (M095/MV010), 441 (M094/MV027), 442 (M095/MV027), and 753 (M048/MV051). The old runtime already derived free moves from Minimon + Evolution, so the new reader ignoring these rows preserves runtime behavior; these records were not deleted or changed. Owner review is recommended only if they were intended as extra free-move overrides.

- Production GAS parser smoke test: PASS on the live snapshot and synthetic wildcard fixture. Expanded 1,713 eligible species–move pairs across 217 Minimon, with 1,702 numeric gates. Synthetic Any/element/Category/exact-level/invalid-row checks and production price-helper checks all passed. The committed Node self-test command itself, Vercel TypeScript/build and GAS/Vercel runtime parity are still pending.


## Raid closure — 2026-12-22

- Owner confirmed: Raid GAS test successful; TASK-0024 and TASK-0026 accepted for closure. Owner then confirmed Vercel is temporarily OK and instructed to close the tasks.
- TASK-0024 and TASK-0026 are archived under `DONE/`; do not reopen for the same accepted scope. New Raid features, balance revisions, or pixel atlas work require a new task/decision.
- PR #64 is merged into `main` at `6fb0709d4342a3e19329500cb0195fbbce11da63`.
- Supabase RAID-03 settlement migration and supplemental service_role grants were applied and verified. Raid daily-use table, RLS, privileges, RPC signatures and immutable snapshot trigger exist; schema cache reload was requested.
- Current platform status for Raid: GAS tested successfully by Owner; Vercel temporarily accepted by Owner. This is the latest Owner status and supersedes the earlier “Vercel smoke test pending” notes in historical QA reports.
- TASK-0027 remains PLANNED; it is not a blocker to the closed Raid scope.
