# DONE — TASK-0024: Hoàn thiện chế độ Raid

- **Trạng thái:** DONE — Owner đóng task ngày 22/12/2026.
- **Issue:** [#53](https://github.com/quangvt221-ux/Mimon-appscript-code/issues/53) — closed as completed.
- **PR:** [#64](https://github.com/quangvt221-ux/Mimon-appscript-code/pull/64) — merged.
- **Merge commit:** `6fb0709d4342a3e19329500cb0195fbbce11da63`.
- **Phạm vi runtime:** GAS đã được Owner test thành công; Vercel được Owner xác nhận tạm ổn sau xử lý Supabase RAID-03.
- **Ngày hoàn tất:** 22/12/2026.

## Kết quả chính

- RAID-01…08 hoàn thành theo hồ sơ kỹ thuật; Raid có engine/lifecycle riêng, tách khóa liên mode, snapshot chuyến, lượt/ngày/Minimon, settlement Gold + Items, adapter combat riêng không sửa Damage Core, Event Catalog và lịch đi/về.
- RAID-07/08 cung cấp sân khấu Canvas phát lại Event Log, combat playback và QA tự động.
- TASK-0026 (animation sự kiện Canvas) đã được Owner test GAS thành công và đóng cùng đợt.
- Owner xác nhận: “Test GAS thành công, tạm ok hồ sơ raid 24 26.” Sau đó Owner xác nhận Vercel tạm ổn và yêu cầu đóng task.

## QA và triển khai

- Automated suites: RaidEngine 71; Independence 28; Settlement 30; Combat 32; CombatWiring 21; Catalog 32; Schedule 10; Sim 7; E2E 9.
- UI Chromium Playwright với asset giả: RaidStage 23 PASS.
- SQL PGlite: 80 PASS; đây là test giả lập, không phải Supabase.
- Cross-mode: DamageCore 57/57 (hai bản), OtherModesDamageRegression 10/10, WeatherRegression PASS.
- Build/static: `tsc --noEmit`, `node --check`, hai engine đồng nhất byte — PASS theo báo cáo QA.
- GAS: Owner xác nhận test thành công.
- Supabase Production: migration `raid_03_settlement` và migration bổ sung `raid_03_daily_table_service_role_grants` đã áp dụng; xác minh bảng `public.raid_mon_daily`, RLS, quyền service_role, RPC start/claim và trigger snapshot bất biến. Schema cache reload đã được yêu cầu.
- Vercel: Owner xác nhận tạm ổn sau sửa lỗi thiếu bảng `public.raid_mon_daily` trong schema cache. Ghi nhận là Owner acceptance tạm ổn, không diễn giải thành một bộ Vercel E2E tự động đầy đủ.

## Giới hạn / follow-up không chặn đóng task

- Chưa có benchmark hiệu năng dài hạn trên mobile.
- Cân bằng event/difficulty/reward và việc bật event vẫn theo quyết định Owner; Catalog không tự ý bật hoặc đặt trọng số.
- TASK-0027 pixel atlas là công việc riêng, vẫn PLANNED, không nằm trong TASK-0024.
- Các quyết định cân bằng hoặc mở rộng Raid trong tương lai phải tạo task/decision mới; không mở lại TASK-0024 cho các cải tiến mới.

## Hồ sơ kỹ thuật tham chiếu

- `docs/tasks/archive/TASK-0024-BAO-CAO-TONG-HOP.md`
- `docs/tasks/archive/RAID-08-QA-REPORT.md`
- `docs/tasks/archive/RAID-01-AUDIT-REPORT.md` … `docs/tasks/archive/RAID-07-REPORT.md`
- `docs/tasks/archive/RAID-03-SETTLEMENT-REPORT.md`
- Merge PR #64 và các migration RAID-03 trong `vercel-app/supabase/`

## Kiến trúc tài liệu hiện hành

Nguồn kiến trúc/decision: `project_knowledge/`; toàn bộ task/evidence, kể cả completed record: `project_tracking/`. `DONE/` chỉ là legacy index. Tài liệu cũ trong `docs/tasks/` chỉ còn là bằng chứng kỹ thuật lịch sử, không phải task register hoặc kiến trúc hiện hành.
