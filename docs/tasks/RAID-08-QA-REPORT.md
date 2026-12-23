# RAID-08 — QA tổng thể (báo cáo)

Ngày: 21–22/12/2026 · Cập nhật 22/12/2026 sau xác nhận Owner test GAS và Supabase RAID-03 migration. PR #64 đã merge vào main (merge commit `6fb0709d4342a3e19329500cb0195fbbce11da63`).
Quy ước bằng chứng (TASK-0024 H5): *unit/sandbox*, *SQL*, *UI trình duyệt giả asset*, *gameplay thật* tách riêng; không PASS nếu không có chứng cứ chạy; NOT RUN ghi rõ.

## 1. Kết quả chạy (sau merge main)
| Nhóm | Bộ | Kết quả |
|---|---|---|
| Engine/độc lập/thanh toán | RaidEngine 71 · RaidIndependence 28 · RaidSettlement 30 | PASS |
| Combat/Catalog/lịch/mô phỏng | RaidCombat 32 · RaidCombatWiring 21 · RaidCatalog 32 · RaidSchedule 10 · RaidSim 7 | PASS |
| **E2E toàn trình (mới)** | RaidE2E 9: vòng đời start→xem→kết thúc→nhận thưởng (một lần, không XP, chỉ Xu+vật phẩm); poll chỉ nối thêm; tất định giữa hai sandbox; snapshot bất biến khi sửa kho; gọi về sớm vẫn mất lượt; gục toàn đội + `lootKeepOnWipe`; 200 dòng Catalog tắt = như không có; hiệu năng | PASS |
| UI (Chromium thật, asset giả) | RaidStage.ui 18 | PASS |
| SQL (PGlite, không phải Supabase) | RaidSql 80 | PASS |
| Chéo mode | DamageCore 57/57 (2 bản) · OtherModesDamageRegression 10/10 · WeatherRegression | PASS |
| Build | `tsc --noEmit` exit 0 · `node --check` Raid/Raidengine/RaidCombat/RaidSim OK · 2 bản engine giống hệt byte | PASS |
| Phạm vi thay đổi | Damage Core **không đổi** so với main (0 dòng diff); file ngoài Raid bị sửa chỉ là phần tách Raid khỏi khóa liên mode của RAID-02 (Players/TrainingRoom/TransportCenter/js_core/game-modes/SQL) | xác nhận |
| Mutation (cả quá trình) | ≥ 30 lần cố ý làm sai (chi tiết từng báo cáo RAID-03…07 + E2E: nhận thưởng +1, bỏ `lootKeepOnWipe`, đọc kho sống…) → đều bị test phát hiện; 2 mutation tương đương (không đổi hành vi) bỏ qua | PASS |
**Hiệu năng (chỉ tham khảo, Node, dữ liệu giả):** chuyến xấu nhất 8 giờ × 60 giây/sự kiện = 480 sự kiện có combat: ~71 ms tính log, payload lần đầu ~404 KB (các lần poll sau chỉ gửi phần mới theo `since`). Thời gian thật trên GAS (đọc Sheet, cache) **chưa đo**.
**Lỗi sẵn có ngoài phạm vi:** `tests/ArenaDamageRegression.selftest.cjs` FAIL trên cả main: dòng 26 gọi `check('…')` thiếu tham số điều kiện (lỗi của chính file test; 3 script js_status/js_battle/js_simfx tự parse được).

## 2. Đối chiếu Definition of Done (TASK-0024 §J)
| Tiêu chí | Tình trạng |
|---|---|
| Luật độc lập/thưởng của Owner nhất quán GAS + Vercel | Code + test sandbox: **có**; chạy thật: NOT RUN. Combat Vercel **chưa nối** (Owner chỉ test GAS) |
| Snapshot bất biến, chỉ Gold/Items, không đường XP | Có (test E2E, Settlement, SQL, trigger SQL). Dữ liệu Move/Sheet đổi giữa chuyến vẫn ảnh hưởng Creep/sự kiện (ghi nhận từ RAID-01) |
| Cảnh dùng asset RPG/Raid có sẵn + vẽ phần còn lại + bằng chứng hiệu năng di động | Có sân khấu canvas (RAID-07); **chưa có bằng chứng hiệu năng di động** |
| Creep dùng sprite thật; framework combat + phi-combat | Có (sprite thật chỉ kiểm bằng sprite giả; game thật NOT RUN) |
| Thời lượng/thưởng trong biên Owner duyệt theo band level | **CHƯA**: Owner chưa cung cấp số; có công cụ mô phỏng `RaidSim` |
| Phát lại tất định, không ảnh hưởng kết quả/thanh toán | Có (log tính lại từ seed; sân khấu chỉ đọc; test đóng băng đầu vào) |
| Mọi test tự động/tích hợp/chéo mode/gameplay thật PASS; parity GAS/Vercel được ghi | Tự động/chéo mode: PASS. **Gameplay thật + Vercel/Supabase thật: NOT RUN** |
| Owner xem bằng chứng và nghiệm thu | **Chờ Owner** — trạng thái TASK-0024 vẫn IN PROGRESS |

## 3. Rủi ro / việc còn mở
1. **GAS:** Owner đã xác nhận test GAS thành công ngày 22/12/2026, tạm chấp nhận hồ sơ TASK-0024/0026. Chi tiết phạm vi test thủ công không có checklist PASS/FAIL từng bước trong cuộc xác nhận; xem đây là Owner smoke/acceptance tạm thời, không tự suy diễn mọi ca kiểm thử đều PASS.
2. **Vercel/Supabase:** migration RAID-03 đã chạy trên Supabase Production; bảng `raid_mon_daily`, quyền service_role, RPC và trigger đã xác minh. Lỗi schema cache đã được yêu cầu reload. Vercel post-migration smoke test vẫn NOT RUN; cần Owner tải lại game và thử Raid. Migration RAID-02 chưa chạy trong đợt này.
3. **Cân bằng:** trọng số event, độ khó, thưởng, buff allowlist — chờ Owner (RAID-06).
4. Đổi `twoLeg`/`eventIntervalSec`/Sheet khi có chuyến Active sẽ tính lại chuyến đó (log tính từ dữ liệu hiện hành).
5. Mơ hồ chưa quyết: hòa HP khi chọn mục tiêu (đang chọn con đầu); `RaidAtkMul/DefMul` không còn hiệu lực trong combat; Move True/Fixed chưa hỗ trợ; gọi về sớm không mất thời gian quay về; Xu/vật phẩm cộng thẳng khi nhận ở màn Raid (Owner cần xác nhận rõ).
6. Task phụ: [TASK-0026](TASK-0026.md) (animation sự kiện bằng canvas), [TASK-0027](TASK-0027.md) (nâng cấp ảnh, asset pixel gộp atlas) — mới PLANNED.

## 4. Danh sách kiểm tra thủ công trên GAS cho Owner (gộp RAID-03…07)
1. Dán các file: `Raid.js`, `Raidengine.js`, `RaidCombat` (file mới), `RaidSim` (file mới), `Players.js`, `TrainingRoom.js`, `TransportCenter.js`, `js_core.html`, `js_raid.html`; chạy `clearGameCache()`.
2. Cần có: Move `MV000` (Tackle); loài Common/Rare thuộc các hệ của 3 môi trường; Minimon của bạn có Move1/Move2; tab `Raid` (dán TSV từ `docs/tasks/RAID-CATALOG-SHEET.tsv`; sao lưu tab cũ).
3. **Luật cũ (twoLeg tắt):** vào Raid → chọn đội (Minimon đã raid hôm nay bị làm mờ) → bắt đầu → xem log + sân khấu (Creep đúng sprite, đòn đánh, máu sau mỗi trận tăng 10%) → gọi về → nhận thưởng ở màn Raid (chỉ Xu/vật phẩm, level/EXP Minimon không đổi) → thử bắt đầu lại cùng Minimon: bị chặn.
4. **Catalog:** đặt Enabled=1, Weight=3 cho vài dòng (REST_01, HAZARD_01, TREASURE_01, COMBAT_SOLO_01) **chỉ để thử**; kiểm hazard không làm gục; xong đặt lại 0.
5. **Lịch đi/về:** (không có chuyến Active) RaidConfig `twoLeg=1`, `eventIntervalSec=120` → nút "Đi 10p · về 10p" → nền Rừng→Cầu→Hang, quay đầu, Hang→Cầu→Rừng; số sự kiện đi = về.
6. **Mô phỏng:** chạy `raidSimulateDefault` → Xem → Nhật ký.
7. Ghi lại kết quả PASS/FAIL từng bước (kèm ảnh chụp) để Claude cập nhật hồ sơ; chỉ sau đó mới nghiệm thu.


## 5. Cập nhật sau Owner test GAS và Supabase RAID-03 — 22/12/2026

- Owner xác nhận test GAS thành công và tạm chấp nhận hồ sơ Raid TASK-0024/TASK-0026.
- Supabase Production: migration `raid_03_settlement` đã áp dụng; migration bổ sung `raid_03_daily_table_service_role_grants` đã cấp quyền SELECT/INSERT/UPDATE/DELETE cho service_role trên `public.raid_mon_daily`. Đã xác minh bảng tồn tại/RLS bật, chữ ký RPC `raid_start_once` và `raid_claim_once` mới, trigger `raid_runs_snapshot_immutable`; schema cache được yêu cầu reload.
- Không tạo dữ liệu thử: `raid_mon_daily` có 0 dòng tại thời điểm kiểm tra; không claim thưởng, không tạo run.
- Vercel post-migration smoke test chưa được Owner xác nhận; tiếp tục ghi NOT RUN. Không có deploy Vercel mới trong thao tác này.
- TASK-0026 được Owner xác nhận test GAS thành công; TASK-0027 vẫn PLANNED.
