# RAID-04 — Combat bằng Minimon và Move thật (đợt 2: nối vào Raid trên GAS)

Thuộc TASK-0024 (Issue #53), branch `feature/raid-01-audit-tests`. 21/12/2026. Quyết định Owner: TASK-0024 §13.2, §13.4, §13.5. Thiết kế: `RAID-04-COMBAT-DESIGN.md`.
Phạm vi nối: **chỉ GAS** (Owner chỉ test GAS). Vercel chưa nối: `route.ts` không truyền `combat` nên Vercel vẫn chạy luật cũ.

## 1. Đã làm
| Việc | Nơi |
|---|---|
| Khung combat thuần, tất định (Damage Core qua adapter, không sửa Core) + luật Owner duyệt | `minimongame/RaidCombat.js` (FILE MỚI trong Apps Script) |
| Sự kiện `enemy` đánh bằng combat thật khi có `combat` và snapshot mới; không thì luật cũ | `Raidengine.js` ≡ `vercel-app/src/lib/raid-engine.js` (byte-identical) |
| Snapshot đội thêm `types`, chỉ số scale đầy đủ (atk/def/satk/sdef/spe/crit), 2 Move đang mang (đóng băng); Move hỏng → Tackle MV000 | `Raid.js` `raidStart` |
| Ngữ cảnh combat: STAB/công thức đọc Config (`StabPct`, `DamageFormulaDivisor`, `DamageLevelCoefficient`), loài/Move/TypeChart từ catalog | `Raid.js` `raidCombatCtx_` |

Luật đã áp dụng (Owner duyệt): crit = 5% + chỉ số crit của loài, ×1.5; biến thiên 0.85–1.00; accuracy theo Move (trượt = 0); Minimon chọn Move kỳ vọng cao nhất, bỏ qua PP/cooldown; Minimon đánh Creep máu THẤP nhất, Creep đánh con máu CAO nhất; thứ tự theo SPE; tối đa số hiệp = `maxRounds` RaidConfig (12), hết hiệp → Creep bỏ chạy; level Creep = round(TB level sống) − 2 kẹp 1..`CFG.MAX_LEVEL`; Creep thật chọn theo hệ của môi trường (Rừng → Cầu → Hang chia đều thời gian chuyến đi) + độ hiếm Common/Rare, Move = `move1/move2` của loài (thiếu → Tackle); HP riêng của Raid, không tự hồi theo bước; **sau mỗi trận mỗi con CÒN SỐNG hồi 10% HP tối đa** (Owner 21/12; kẹp ở HP tối đa, con đã gục không hồi) + hồi qua Event; gục tới hết run; cả đội gục → chuyến kết thúc (giữ phần thưởng theo `lootKeepOnWipe` có sẵn); Move True/Fixed chưa hỗ trợ (cảnh báo).

## 2. Kiểm thử (21/12/2026)
| Kiểm tra | Kết quả |
|---|---|
| `RaidCombat.selftest.cjs` (khung + luật Owner) | **32 PASS** |
| `RaidCombatWiring.selftest.cjs` (Raid.js + engine + RaidCombat + Damage Core thật trong vm, catalog giả `TEST_*`) | **15 PASS** (snapshot, tất định, môi trường theo thời gian, level, hồi 10% sau trận chính xác (đã thử đổi 0/20/50% → test báo lỗi), gục không hồi sinh, thưởng Xu, không có Creep thì bỏ qua, run cũ vẫn chạy luật cũ, Config đổi → kết quả đổi, gọi về sớm chỉ cắt log) |
| RaidEngine 71, RaidIndependence 28, RaidSettlement 30, SQL PGlite 80 | PASS |
| DamageCore / OtherModes / Weather regression | OK; Damage Core không bị sửa (so với origin/main) |
| `tsc --noEmit` (Vercel, bản sao sạch) | exit 0 |
| Mutation (10 lần phá: regen, offset level, bảng hệ, mất crit, đảo luật mục tiêu, bỏ miễn nhiễm/STAB/accuracy/crit, ATK/SATK) | đều bị phát hiện |
| **NOT RUN** | GAS thật với Sheet thật, trình duyệt/UI, Vercel/Supabase, hiệu năng/kích thước log trên 8 giờ thật |
`ArenaDamageRegression` vẫn FAIL có sẵn trên main (ngoài phạm vi).

## 3. Cần Owner biết / quyết
1. ✅ Owner chốt 21/12: hồi 10% HP tối đa cho mỗi con còn sống sau mỗi trận (Claude diễn giải: sau MỌI trận kể cả Creep bỏ chạy, làm tròn `round`). Nếu muốn khác, báo lại.
2. ✅ Owner chốt: loài `DoHiem = Creep` KHÔNG vào pool Creep.
3. Thưởng Xu/vật phẩm vẫn là công thức cũ trong RaidConfig (`goldPerLv × level Creep × số lượng`), chưa cân bằng (RAID-06).
4. Hòa HP khi chọn mục tiêu: dùng vị trí đầu (Owner chưa nói luật hòa).
5. `RaidAtkMul/RaidDefMul` cũ không còn tác dụng trong combat thật (dùng chỉ số thật); `RaidHpMul` vẫn tác dụng lên HP tối đa.
6. Log mỗi sự kiện đánh nhau có thêm mảng `combat.acts` (mỗi đòn 9 số) để RAID-07 dựng animation; kích thước log 8 giờ chưa đo trên GAS thật.
7. Vercel chưa nối: nếu sau này chơi trên Vercel thì Raid ở đó vẫn là luật cũ (tạm chấp nhận theo yêu cầu "chỉ test GAS").

## 4. Test thủ công trên GAS (làm lần lượt)
Chuẩn bị: dán vào Apps Script `Raid.js`, `Raidengine.js` và **tạo file mới `RaidCombat`** (nội dung `minimongame/RaidCombat.js`); các file RAID-03 (Players.js, TrainingRoom.js, TransportCenter.js, js_core.html, js_raid.html) nếu chưa dán. Chạy `clearGameCache()`. Cần trong Sheet: dòng Move `MV000` (Tackle), vài loài Common/Rare thuộc hệ của 3 môi trường, Minimon của bạn có `Move1/Move2`, sự kiện enemy bật trong RaidEvents.
1. Bắt đầu Raid mới với 3 Minimon (thời lượng ngắn nhất cho nhanh). → bắt đầu được.
2. Mở nhật ký. → Dòng đánh nhau có dạng "Rừng · <tên loài> Lv N", số hiệp, "Gây X sát thương · nhận Y", có "💀 <tên> gục" khi gục. Không có chữ EXP.
3. Chờ qua 1/3 và 2/3 thời lượng. → Môi trường đổi Rừng → Cầu → Hang; loài Creep đổi theo hệ tương ứng.
4. Nhìn thanh máu: sau mỗi trận máu mỗi con còn sống **tăng 10% HP tối đa** (dòng '💚 Nghỉ sau trận' trong chi tiết).
5. Con đã gục không đánh tiếp. Cả đội gục → chuyến kết thúc, nhận thưởng.
6. Nếu thấy dòng "Không có loài Creep hợp lệ cho môi trường …" → Sheet Minimon thiếu loài Common/Rare thuộc các hệ đó; báo mình.
7. Một Raid đã chạy từ TRƯỚC khi dán code (nếu còn): vẫn chạy luật cũ, không lỗi.
8. Nhận thưởng: chỉ Xu + vật phẩm; level/EXP Minimon không đổi (như RAID-03).

## 5. Chưa làm
Nối Vercel; Move True/Fixed và hiệu ứng phụ của Move; Event Catalog 200 (RAID-05); lịch đi/về, độ khó, cân bằng (RAID-06); hiển thị đòn đánh/sprite/animation (RAID-07); QA tổng thể (RAID-08).
