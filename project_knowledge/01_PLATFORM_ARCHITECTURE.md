# Platform & Architecture

## Phạm vi
Kiến trúc nền tảng, ranh giới client/server, dữ liệu, tích hợp và vận hành.

## Nguyên tắc
- Mô tả GAS/Google Sheets và Vercel/Supabase theo trạng thái source hiện hành, không suy ra từ roadmap.
- Tách data authority, runtime execution, presentation và persistence.
- Phân biệt Preview/read-only baseline với gameplay có ghi dữ liệu thực.
- Mọi tích hợp phải nêu rõ contract, quyền truy cập, lỗi và fallback.

## Nội dung cần duy trì
- System map và luồng dữ liệu.
- Module ownership và dependency.
- API/data contract.
- Authentication/authorization.
- Cache, sync, logging và observability.
- Build, Preview, deployment và rollback.

## Acceptance
Thay đổi kiến trúc chỉ hoàn tất khi có bằng chứng source, test phù hợp, deployment/rollback plan và Owner acceptance.

## Raid runtime architecture — verified 22/12/2026

- **Code authority:** GitHub repository `quangvt221-ux/Mimon-appscript-code`, branch `main`. Raid implementation entered main through PR #64, merge commit `6fb0709d4342a3e19329500cb0195fbbce11da63`.
- **GAS runtime:** Owner confirmed Raid gameplay test successful on 22/12/2026. GAS is an independently tested runtime; a Git merge alone is not a GAS deployment.
- **Vercel runtime:** Owner confirmed Vercel Raid is temporarily OK after the missing Supabase table issue was addressed. Treat this as Owner acceptance for the current test scope, not a claim that every browser/device/performance scenario has been exhaustively tested.
- **Supabase persistence:** Raid daily-use state uses `public.raid_mon_daily`. Migration `raid_03_settlement` and supplemental `raid_03_daily_table_service_role_grants` were applied. Verified: table exists, RLS enabled, service_role SELECT/INSERT/UPDATE/DELETE privileges, current `raid_start_once` and `raid_claim_once` RPC signatures, and immutable snapshot trigger `raid_runs_snapshot_immutable`. PostgREST schema cache reload was requested.
- **Raid isolation:** Raid has its own run snapshot, daily-use tracking and settlement guards. Combat integrates through the Raid adapter; shared Damage Core was intentionally left unchanged in the Raid implementation.
- **Release boundary:** The 22/12 acceptance closes TASK-0024 for the agreed current scope. It does not imply that TASK-0027 pixel atlas, future balance changes, new event activation, or mobile/performance expansion are complete.

## Documentation authority

- `project_knowledge/`: current architecture contracts and approved decisions.
- `project_humanread/`: human-facing subsystem explanations.
- `project_tracking/`: full task lifecycle, including active tasks and Owner-accepted completed records under `project_tracking/TASKS/COMPLETED/`, plus QA, incidents and releases.
- `DONE/`: legacy compatibility index only; completed-task records are canonically maintained in `project_tracking/TASKS/COMPLETED/`.
- Older task documents under `docs/tasks/` are retained only as technical history when referenced by a DONE record; they are not the current task register or architecture source.
