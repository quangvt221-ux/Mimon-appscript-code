# RAID-05 — Kết nối Event Catalog 200 sự kiện (báo cáo)

Ngày: 21/12/2026 · Branch: `feature/raid-01-audit-tests` · Owner chốt: nạp nguyên số đề xuất nhưng **mọi event TẮT**; làm **GAS + Vercel cùng lúc**; nhập dữ liệu bằng **script JSONL → TSV để Owner dán vào tab Raid**.

## 1. Đã làm
- `tools/raid-catalog-to-sheet.cjs`: đọc 4 file `RAID-EVENT-CATALOG-0*.jsonl` (200 id duy nhất) → `docs/tasks/RAID-CATALOG-SHEET.tsv` (11 cột: Id, Family, Category, Name, **Enabled=0**, **Weight trống**, RandomVariables (JSON), LogTemplate, Resolver, Effects, Status). Script **không ghi Google Sheet**.
- Engine (`Raidengine.js` ≡ `raid-engine.js`): `parseSheets` nhận thêm `catalog` (tab `Raid`), đọc theo **tên cột**; dòng thiếu Id/Family bị bỏ qua. Enabled trống = TẮT; Weight trống = 0 = không bao giờ được chọn. Handler mới `catalog`:
  | Họ | Hành vi |
  |---|---|
  | COMBAT_SOLO/PACK/ELITE/AMBUSH | tung `levelOffset`, `count`, `enemyStatRate` bằng RNG seed → combat thật RAID-04 (level Creep = round(TB level sống) + levelOffset, thay cho −2 cố định; statRate nhân HP/ATK/DEF/SATK/SDEF). Thiếu dữ liệu combat (Vercel / run cũ) → bỏ qua an toàn + cảnh báo. `openingActionAdvantage` chỉ tung & cảnh báo "chưa hỗ trợ". |
  | REST | hồi `healPct`% maxHp, `targetMode` lowest/all (dùng handler hồi cũ) |
  | HAZARD | `damagePct`% maxHp lên `targetCount` mục tiêu, mỗi mục tiêu né theo `avoidChance`; **không làm gục** (chặn ở HP−1, Owner đã duyệt trước) |
  | TREASURE | cộng Xu theo `gold`; `itemChance` → vật phẩm từ `RaidItems` (không bịa ID) số lượng `itemQty` |
  | MYSTERY | thành công theo `successChance` mới được Xu/đồ |
  | BUFF | **chỉ ghi log** cho tới khi RaidConfig `catalogBuffAllow` liệt kê stat (vd `loot`); Owner chưa duyệt allowlist/stacking |
  | ROUTE | chỉ minh họa (không đổi thời gian/số event, chờ Owner duyệt đối xứng đi/về) |
  Mọi số tung được ghi vào `rolls` trong log (chỉ event Catalog mới có `rolls`; log event cũ giữ nguyên hình dạng).
- Sửa lỗi nền: event pool rỗng (không event nào bật) trước đây ném `TypeError`; nay mỗi bước là "yên ắng".
- `Raid.js` đọc tab `Raid`; `RaidCombat.encounter` nhận `levelOffset`/`statRate`; Vercel `google-sheets.ts` thêm tab `Raid` vào danh sách đọc.

## 2. Test (chỉ test mô phỏng, KHÔNG phải GAS/Vercel thật)
| Bộ | Kết quả |
|---|---|
| `RaidCatalog.selftest.cjs` (mới, GAS+Vercel) | **32 PASS** (200 dòng nạp đủ & đều tắt; bật 200 dòng không đổi kết quả run; không weight không được chọn; Enabled trống = tắt; từng họ; hazard không KO; BUFF log-only; ROUTE minh họa; tất định; không Math.random; bật cả 200 không crash) |
| `RaidCombatWiring` | **19 PASS** (+4 combat catalog: levelOffset, statRate, count + cảnh báo, không chạm kho) |
| `RaidEngine` 71 · `RaidIndependence` 28 · `RaidSettlement` 30 · `RaidCombat` 32 · SQL PGlite 80 | PASS; `tsc --noEmit` exit 0; engine hai bản giống hệt byte |
| Mutation | đổi (hazard gây KO / bỏ levelOffset / bỏ statRate / Enabled mặc định 1 / mystery luôn trả thưởng) → test báo lỗi |
**NOT RUN:** GAS thật với Sheet thật, Vercel + Google Sheets thật, trình duyệt/UI, hiệu năng log 8 giờ.

## 3. Cần Owner biết / quyết
1. **Tab `Raid` hiện có** (200 dòng chuẩn bị sẵn) có thể khác cột với TSV này. Đọc theo tên cột nên không hỏng, nhưng dòng thiếu cột `Family` sẽ bị bỏ qua. Nên sao lưu rồi dán TSV mới vào tab `Raid`.
2. **Vercel:** tab `Raid` được thêm vào lần đọc Google Sheets. **Nếu tab `Raid` không tồn tại, lần đọc hàng loạt có thể lỗi** → tạo tab trước khi dùng Vercel. Combat catalog chưa chạy trên Vercel (vì RAID-04 chưa nối Vercel).
3. Chưa có trọng số event → Owner phải điền Weight + Enabled mới có event Catalog chạy (RAID-06).
4. Giả định cần xác nhận: `enemyStatRate` không nhân SPE/crit; `openingActionAdvantage` chưa có nghĩa; BUFF `evasion` chưa có cơ chế; Elite/Pack dùng cùng thưởng cũ (RaidConfig).
5. Muốn BUFF có hiệu lực: thêm key `catalogBuffAllow` vào RaidConfig (vd `loot,damageTaken`); các giá trị hợp lệ: `damageDealt`, `damageTaken`, `loot`.

## 4. Hướng dẫn test thủ công trên GAS
1. Dán `Raid.js`, `Raidengine.js`, `RaidCombat` (đã có từ RAID-04) lên Apps Script; `clearGameCache()`.
2. Sao lưu tab `Raid`, rồi dán nội dung `docs/tasks/RAID-CATALOG-SHEET.tsv` vào ô A1 (tab `Raid`).
3. Chạy Raid bình thường: **không có gì đổi** (mọi event Catalog tắt).
4. Thử: ở vài dòng (vd `REST_01`, `HAZARD_01`, `TREASURE_01`, `COMBAT_SOLO_01`) đặt Enabled=1 và Weight=3 **chỉ để thử, không phải cân bằng**; xóa cache; bắt đầu Raid mới → log có dòng riêng cho event Catalog, chi tiết hiển thị số đã tung.
5. Kiểm: hazard không làm ai gục; thưởng chỉ là Xu/vật phẩm trong RaidItems; không có EXP; combat Catalog hiển thị Creep theo môi trường.
6. Test xong nhớ đặt lại Enabled=0.
