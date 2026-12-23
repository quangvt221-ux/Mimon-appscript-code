# BÁO CÁO TỔNG HỢP TASK-0024 — Raid (RAID-01 → RAID-08)

Ngày lập: 22/12/2026 · **Cập nhật lần 3: 22/12/2026, sau test GAS và đồng bộ Supabase** · Issue #53 · PR #64 đã merge vào `main` (merge commit `6fb0709d4342a3e19329500cb0195fbbce11da63`).
**Trạng thái:** TẠM CHẤP NHẬN phạm vi GAS — Owner xác nhận test GAS thành công ngày 22/12/2026. Chưa nghiệm thu end-to-end trên Vercel; số cân bằng và các quyết định còn mở vẫn chờ Owner.

## 0. Điều chỉnh mới nhất (đồng bộ với main)
| Mục | Nội dung |
|---|---|
| Phạm vi | Chỉ merge `main` → nhánh Raid. Không merge vào main, không deploy |
| Khôi phục | Checkpoint `e0b5f6d` (nội dung trước khi merge) |
| Commit sau đồng bộ | `fbad714`, tương ứng `main@dda39da` (22/12, lúc kiểm tra không còn commit nào chưa merge) |
| Thay đổi lớn từ main | Nguồn học Move chuyển sang sheet `Learn`; giá học Move theo cấp; siết kiểm tra dòng `Learn`; tài liệu `project_knowledge`/`project_tracking`; TASK-0028 |
| Xung đột | `js_core.html` (ghép tay: giữ `moveLearnLevels/hasMovesheet`, bỏ `raidIids`); `google-sheets.ts` (giữ cả `Learn` và `Raid`). `Players.js`, `route.ts` tự ghép. File Raid không xung đột |
| Lưu ý | Yêu cầu đồng bộ nhận được bị cắt ở cuối mục C; `google-sheets.ts` được ghép theo cùng nguyên tắc — **cần Owner xác nhận** |
| Task 27 | Đã nêu đề xuất (thử atlas pixel 32×32, khoảng 20 đạo cụ/VFX, giữ nền và sprite Minimon); **chờ Owner đồng ý**, chưa bắt đầu |

## 1. Kết quả theo giai đoạn
| Giai đoạn | Nội dung | Kết quả chính | Báo cáo chi tiết |
|---|---|---|---|
| RAID-01 | Audit source + bộ test nền | Engine tất định, log tính lại từ seed; 71 test nền | RAID-01-AUDIT-REPORT.md |
| RAID-02 | Tách Raid khỏi khóa liên mode | Raid không bị Training Room/Hub/Global Champion/mode khác chặn; luật riêng: 1 chuyến Active/người | RAID-02-INDEPENDENCE-REPORT.md |
| RAID-03 | Snapshot, HP riêng, thưởng, thanh toán | Snapshot bất biến; HP chỉ của Raid; **không XP/level/chỉ số/nghỉ**; chỉ Xu + vật phẩm, nhận ở màn Raid; 1 lượt/ngày/Minimon (ngày giờ VN 00:00, mất lượt khi bắt đầu); GAS + Vercel + SQL | RAID-03-SETTLEMENT-REPORT.md |
| RAID-04 | Combat bằng Minimon và Move thật | `RaidCombat.js`: Damage Core qua adapter riêng (Core không đổi); Minimon dùng 2 Move đang mang, Creep dùng Move cơ bản; Creep thật theo hệ môi trường + độ hiếm Common/Rare; level Creep = TB level sống − 2; crit 5% + chỉ số, STAB, accuracy, biến thiên 0.85–1.0; Minimon đánh máu thấp nhất, Creep đánh máu cao nhất; sau mỗi trận mỗi con sống hồi 10% HP tối đa; gục toàn đội → giữ thưởng theo `lootKeepOnWipe`. **Chỉ nối GAS** | RAID-04-REPORT.md, RAID-04-COMBAT-DESIGN.md |
| RAID-05 | Kết nối Event Catalog 200 sự kiện | Script JSONL→TSV (tab `Raid`), adapter 10 họ sự kiện (GAS + Vercel); **mọi event TẮT, không trọng số** (Owner chốt); hazard không làm gục; buff chỉ ghi log tới khi Owner duyệt allowlist | RAID-05-REPORT.md |
| RAID-06 | Lịch đi/về, độ khó, cân bằng | Lịch đi/về (`twoLeg`, mặc định tắt): đi 10–60 phút, về = đi, 120 giây/sự kiện, môi trường đi xuôi/về ngược, số sự kiện đối xứng; công cụ mô phỏng `RaidSim` (chỉ đọc). **Độ khó/thưởng/trọng số: chưa làm — chờ số của Owner** | RAID-06-REPORT.md |
| RAID-07 | Canvas, sprite, animation, playback | Sân khấu phát lại Event Log: combat từng đòn, sprite Creep thật, 10 họ Catalog, quay đầu lượt về; chỉ đọc log | RAID-07-REPORT.md |
| RAID-08 | QA tổng thể | E2E toàn trình (9), đo hiệu năng tham khảo, sweep toàn bộ test sau merge main, đối chiếu Definition of Done, checklist thủ công | RAID-08-QA-REPORT.md |
| TASK-0026 (phụ) | Animation sự kiện bằng canvas | 200 sự kiện đều có cảnh (xem báo cáo riêng) | TASK-0026-BAO-CAO.md |
| TASK-0027 (phụ) | Nâng cấp ảnh, asset pixel gộp atlas | PLANNED — chưa bắt đầu | TASK-0027.md |

## 2. Bằng chứng kiểm thử (sandbox/giả lập — KHÔNG phải game thật)
| Bộ | Kết quả |
|---|---|
| RaidEngine 71 · RaidIndependence 28 · RaidSettlement 30 | PASS |
| RaidCombat 32 · RaidCombatWiring 21 · RaidCatalog 32 · RaidSchedule 10 · RaidSim 7 · **RaidE2E 9** | PASS |
| UI Chromium (sprite/asset giả) RaidStage.ui | **23 PASS** |
| SQL (PGlite, không phải Supabase) | 80 PASS (4 biến thể × 20 kiểm tra) |
| Chéo mode: DamageCore 57/57 (2 bản) · OtherModesDamageRegression 10/10 · WeatherRegression | PASS |
| `tsc --noEmit` · `node --check` · hai bản engine giống hệt byte | PASS |
| Damage Core so với main | không đổi (0 dòng diff) |
| Mutation (cố ý làm sai để thử test) | hàng chục lần qua các giai đoạn; mọi lần có ý nghĩa đều bị test phát hiện |
Sau đồng bộ main đã chạy lại toàn bộ: các bộ trên vẫn PASS, `tsc` 0.
**Lỗi sẵn có ngoài phạm vi Raid (FAIL cả trên main@dda39da):** `tests/ArenaDamageRegression.selftest.cjs` (file test gọi `check()` thiếu tham số điều kiện); `tests/MovesheetLearnset.selftest.cjs` (`legacy.getRange is not a function`) — cần báo người làm Movesheet/Learn.
**Hiệu năng (tham khảo, Node):** chuyến xấu nhất 8 giờ × 60 giây = 480 sự kiện có combat: ~71 ms tính log, ~404 KB payload lần đầu (các lần poll sau chỉ gửi phần mới). Tốc độ thật trên GAS chưa đo.

## 3. NOT RUN (chưa kiểm chứng)
- GAS thật với Sheet thật, Move/loài thật; giao diện trong game thật (asset Adv*/sprite Minimon thật); điện thoại/màn hình hẹp; hiệu năng thật.
- Vercel + Supabase thật: migration SQL RAID-02/03 chưa chạy ở đâu (Owner bỏ test Vercel/Supabase, chỉ test GAS); combat/Catalog chưa nối ở Vercel; đọc tab `Raid` mới trên Vercel chưa thử.
- Đồng thời/tranh chấp nhiều người dùng; chạy mô phỏng cân bằng với dữ liệu thật.

## 4. Quyết định Owner đã chốt (tóm tắt)
Raid không bị giới hạn bởi mode khác; HP chỉ dùng cho RPG; run mới chỉ bắt đầu khi đã nhận thưởng; nhận thưởng ở màn Raid; sửa GAS + Vercel cùng lúc; 1 lượt/ngày/Minimon, giờ VN, mất lượt khi bắt đầu, Minimon hết lượt làm mờ; chỉ test thủ công trên GAS; Damage Core qua adapter riêng; Minimon dùng 2 Move mang theo, Creep dùng Move cơ bản; crit 5% + chỉ số; Minimon đánh máu thấp/Creep đánh máu cao; hồ sơ 3 môi trường Rừng→Cầu→Hang; hồi 10% sau combat; loài `DoHiem=Creep` không vào pool; thưởng giữ công thức cũ tới khi cân bằng; Catalog nạp nguyên nhưng TẮT; lịch dùng đề xuất catalog; Owner tự điền số cân bằng (Claude chỉ làm công cụ mô phỏng); animation sự kiện làm trước bằng canvas (TASK-0026); nâng cấp ảnh là task riêng, nghiêng về asset pixel gộp atlas (TASK-0027).

## 5. Rủi ro và việc còn mở
1. Bước rủi ro lớn nhất: **chạy GAS thật** (checklist ở RAID-08-QA-REPORT.md §4).
2. **Cân bằng:** trọng số event, độ khó, thưởng, buff allowlist, số Xu/vật phẩm — chờ Owner (dùng `RaidSim` để tham khảo).
3. Đổi `twoLeg`/`eventIntervalSec`/Sheet khi có chuyến Active sẽ tính lại chuyến đó.
4. Chưa quyết: hòa HP khi chọn mục tiêu (đang chọn con đầu); `RaidAtkMul/DefMul` không còn tác dụng trong combat; Move True/Fixed chưa hỗ trợ; gọi về sớm không mất thời gian quay về; xác nhận rõ Xu/vật phẩm cộng thẳng khi nhận ở màn Raid.
5. Vercel: tạo tab `Raid` trước khi dùng (thiếu tab có thể làm lỗi đọc Sheets hàng loạt); chạy migration khi muốn dùng Vercel.

## 6. Việc Owner cần làm để đi tới nghiệm thu
0. Vì `main` đã đổi phần học Move, khi dán lên GAS cần dán cả các file mới từ main trên nhánh (`Code.js`, `Players.js`, `Training.js`, `SetupSheet.js`, `js_core.html`, `js_train.html`, `js_gallery.html`) và kiểm tra sheet `Learn` trước khi test Raid.
1. Dán file lên GAS và test thủ công theo checklist (RAID-08-QA-REPORT.md §4), gửi kết quả PASS/FAIL từng bước.
2. Cung cấp/duyệt số cân bằng (Weight/Enabled tab `Raid`, RaidConfig).
3. Trả lời các điểm mở ở mục 5; quyết định có làm Vercel không.
4. Xem bằng chứng và nghiệm thu rõ ràng; chỉ khi đó TASK-0024 mới chuyển COMPLETE.


## 7. Cập nhật sau Owner test GAS và migration Supabase — 22/12/2026

### 7.1. GAS
- Owner xác nhận: “Test gas thành công, tạm ok hồ sơ raid 24 26.” Ghi nhận TASK-0024 ở trạng thái tạm chấp nhận theo phạm vi GAS; TASK-0026 được xác nhận test thành công trên GAS.
- Không suy rộng kết quả GAS sang Vercel/Supabase.

### 7.2. Git và Vercel/Supabase
- PR #64 đã merge vào `main`, merge commit: `6fb0709d4342a3e19329500cb0195fbbce11da63`. Không cần merge nhánh Raid lần nữa.
- Khi Owner thử link Production, UI Raid hiển thị lỗi PostgREST: `Could not find the table public.raid_mon_daily in the schema cache`.
- Đã áp dụng migration `raid_03_settlement` từ file `vercel-app/supabase/raid-03-settlement-migration.sql`; sau kiểm tra phát hiện bảng mới chưa có quyền cho `service_role`, nên đã áp dụng migration bổ sung `raid_03_daily_table_service_role_grants` (GRANT SELECT/INSERT/UPDATE/DELETE trên `public.raid_mon_daily`).
- Xác minh sau sửa: bảng `public.raid_mon_daily` tồn tại, RLS bật, service_role có quyền đọc/ghi, hai RPC đúng chữ ký mới tồn tại, trigger snapshot bất biến tồn tại; schema cache đã được yêu cầu reload. Bảng chưa có dòng dữ liệu tại thời điểm kiểm tra.
- **Vercel post-migration smoke test: NOT RUN / chờ Owner tải lại và thử lại.** Chưa xác nhận Raid hoạt động end-to-end trên Production.

### 7.3. Trạng thái và giới hạn
- Tạm chấp nhận test GAS; không ghi Vercel gameplay PASS.
- Chưa có số cân bằng được Owner duyệt; Catalog giữ trạng thái tắt/không trọng số. Test đồng thời thật và mobile/performance thật chưa thực hiện.
- Không có migration RAID-02 trong lần thao tác này; không deploy Vercel mới; không sửa dữ liệu người chơi; không tạo giao dịch thưởng thử.
