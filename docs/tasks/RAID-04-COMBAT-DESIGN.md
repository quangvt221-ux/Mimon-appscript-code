# RAID-04 — Combat bằng Minimon và Move thật: khảo sát source + thiết kế + quyết định cần Owner

Thuộc TASK-0024 (Issue #53), §13. Branch duy nhất `feature/raid-01-audit-tests`. Ngày 20/12/2026.
Tình trạng: **khảo sát + thiết kế xong; CHƯA code combat** vì các quy tắc combat là quyết định của Owner (roadmap: "không cho AI tự điền"). Số liệu dưới đây lấy từ source, mỗi dòng có vị trí; chưa đọc giá trị thật trong Google Sheets.

## 1. Source có sẵn để tái sử dụng (đã khảo sát, chỉ đọc)

| Thành phần | Có gì | Vị trí | Dùng được cho Raid? |
|---|---|---|---|
| Damage Core | Hàm thuần, không sheet/DOM/mode state; Core không tự chọn ATK/SATK, không tính STAB/crit/accuracy/RNG — người gọi đưa vào `base` và `modifiers` | `DamageCore.js` (`damageCoreProcessRequest` ~927, `damageCoreCalculateBaseDamage` ~481); `js_damagecore.html` là bản y hệt | Có, qua adapter của Raid (đúng hướng tài liệu: "không viết lại Damage Core") |
| Công thức base | `(((hệ_số*level/5+2)*power*atk/max(1,def))/divisor)+2`; thiếu config thì rơi về divisor 3, hệ số 2 | `DamageCore.js` ~476-499 | Có; hệ số lấy từ Config `DamageFormulaDivisor`/`DamageLevelCoefficient` (đang dùng bởi các mode khác) |
| TypeChart | `typeChart_()` (Code.js:1056), `rpgTypeMult(chart,a,d,d2)` (Rpgengine.js:196); 0 = miễn nhiễm, dual-type nhân 2 vế | | Có |
| Move | `moveList_()`: id, he, power, accuracy, category, range, cooldown, pp, priority, effect, target | `Code.js:439` | Có |
| Move mang theo | `inventoryList_`: `move1`, `move2` (chỉ 2 Move), `level`, stat đã lưu, `crit`, `curHp`… | `Inventory.js:119-166` | Có |
| Species | `minimonRead_`: `he`, `he2`, `*_base`, `crit_base`, `grow`, `move1/move2`, `range_basic`, `doHiem` (độ hiếm) | `Code.js:361-402` | Có. **Không có** trường habitat/environment và min/max level |
| Scale chỉ số | `rpgScaled(b, lv)`: hệ số tăng trưởng cố định trong code (HP 10, ATK/DEF/SATK/SDEF 0.6, SPE 0.2) hoặc theo Config `GrowHp/GrowOff/GrowSpe`; có đọc global `rpgGrowCfg_()` (trạng thái ẩn) | `Rpgengine.js:191` | Có, nhưng phải truyền config tường minh để hàm thuần |
| Cách mode khác tính | RPG `rpgCalc` (RNG có seed nhưng gắn với state RPG, không dùng độc lập được); Arena `calcDamageRequest` (dựng request Core đầy đủ, dùng `Math.random` → không tất định) | `Rpgengine.js:572`, `js_battle.html:370-410` | Tham khảo cấu trúc, không dùng nguyên |
| Hằng số đã có trong game | Config: `StabPct` (20), `DamageFormulaDivisor` (3), `DamageLevelCoefficient` (2), `RpgDmgMul` (2), `RpgFoeLvOffset` (-2), `ArenaCreepOff` (-3). Hardcode: crit gốc 5%, crit ×1.5, Tackle power 40 | `Rpg.js:25`, `Rpgengine.js:343,358`, `Stages.js:26` | Chỉ là giá trị đang chạy của MODE KHÁC. **Không** tự coi là luật Raid |
| Chọn creep | Arena chọn theo `typePool` của stage + độ hiếm bằng `Math.random`; RPG `rpgPoolIds_` chọn theo tầng | `Stages.js:52-100`, `Rpgengine.js:408` | Logic tham khảo; không có "environment" gắn species |

## 2. Thiết kế đề xuất (kiến trúc, không có số cân bằng)

- Module thuần mới `RaidCombat` (một file dùng chung GAS và Vercel, test byte-identical như RaidEngine): nhận **snapshot** người chơi + **dữ liệu catalog đã nạp** (species, move, typeChart, config) + RNG có seed, trả **bản ghi hành động** (move, category, type, accuracy roll, crit roll, type multiplier, damage thô/sau giảm/cuối, HP trước/sau, KO). Không đọc sheet, không ghi gì, không đụng HP/stat/level dùng chung.
- Dựng request cho Damage Core (`source:'MOVE'`, `mode:'NORMAL'`, `damageType` PHY/SPE theo category Move); mọi RNG (accuracy, crit, biến thiên) roll **ngoài** Core bằng RNG seed của Raid và ghi vào log → cùng seed + cùng dataVersion = cùng log.
- Snapshot đội mở rộng (đã bất biến từ RAID-03): thêm `types`, `moves` (move1/move2 đã resolve), stat scaled đầy đủ (HP/ATK/DEF/SATK/SDEF/SPE/crit), tại thời điểm bắt đầu. Hiện snapshot chỉ có `maxHp/atk/def` gộp.
- Dữ liệu thiếu/hỏng (species/move không tồn tại, type lạ) → log cảnh báo + hành vi dự phòng do Owner duyệt; **không tự bịa** ID/stat/type/Move.
- Engine cũ (creep chung chung) giữ nguyên cho tới khi Owner duyệt bật combat mới; combat mới nằm sau cờ tắt mặc định để không có hai nguồn sự thật chạy song song.

## 3. Quyết định cần Owner (chưa code phần phụ thuộc)

Mỗi dòng có "đề xuất" từ tài liệu `TASK-0024-RAID-COMBAT-AND-EVENTS.md` (chưa phải quyết định).

| # | Quyết định | Đề xuất trong tài liệu | Trạng thái |
|---|---|---|---|
| 1 | Dùng Damage Core qua adapter riêng, hay cách khác | Adapter riêng, Core nguyên vẹn | CHỜ |
| 2 | Minimon dùng Move nào; Creep dùng Move nào | Minimon: `move1/move2` đang mang; Creep: Move cơ bản/learnset hợp lệ | CHỜ |
| 3 | STAB / crit / accuracy / miễn nhiễm / giáp / khiên / status trong Raid | chưa có đề xuất số | CHỜ |
| 4 | Mức level tham chiếu của đội để sinh level Creep (trung bình / trung bình trọng số) và độ lệch | trung bình level thành viên còn sống | CHỜ |
| 5 | Nguồn chọn loài Creep (source không có habitat/environment trên species) | chưa có | CHỜ |
| 6 | Quy mô nhóm Creep (đơn/đàn/tinh anh/phục kích), hệ số khó của gặp gỡ | chưa có | CHỜ |
| 7 | Chọn mục tiêu, thứ tự lượt, số hiệp tối đa, ưu tiên tốc độ | chưa có | CHỜ |
| 8 | DOWN/hồi sinh/WIPE trong Raid, hồi máu giữa các trận | HP=0 → DOWN cục bộ Raid, cả đội DOWN → WIPE; không tự hồi sinh | CHỜ |
| 9 | Hazard có thể KO không | Không, tới khi Owner duyệt | CHỜ |
| 10 | Hành vi dự phòng khi Move có Effect chưa hỗ trợ | cảnh báo + fallback được duyệt | CHỜ |

## 4. Việc có thể làm ngay mà KHÔNG cần quyết định số (đang chờ Owner đồng ý hướng)

- Khung `RaidCombat` + test với dữ liệu giả `TEST_*` (giá trị tổng hợp, ghi rõ không phải luật game).
- Mở rộng snapshot để chứa types/moves/stat đầy đủ (không đổi cách combat hiện tại).
- Báo cáo khoảng trống dữ liệu (habitat, min/max level) để Owner chốt nguồn.
Tất cả sẽ để **tắt** (không đổi gameplay Raid hiện tại) cho tới khi các mục 1–8 được chốt.

## 5. Phạm vi test (khi code)
Physical/Special/True/Fixed, STAB, đơn/dual type, miễn nhiễm, accuracy, crit, thiếu dữ liệu; Move không hợp lệ; HP Raid-local và WIPE; không ghi state dùng chung; replay tất định; 1v1, nhóm, tinh anh, phục kích; thắng/tiêu hao/bỏ chạy/wipe. Chỉ GAS test thủ công (Owner, 20/12): Vercel/Supabase không test ở giai đoạn này.
