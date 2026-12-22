# RAID-03 — Snapshot, HP riêng, Gold/Items, settlement, 1 lượt/ngày/Minimon

Thuộc TASK-0024 (Issue #53). Branch duy nhất: `feature/raid-01-audit-tests`. Ngày: 20/12/2026.
Yêu cầu và quyết định của Owner: TASK-0024 §10.1, §11, §11.1, §11.2, §12 (nguyên văn, không lặp lại ở đây).

## 1. Đã làm (GAS và Vercel cùng lúc)

| Việc | GAS | Vercel |
|---|---|---|
| Bỏ XP/level/chỉ số khi claim | `Raid.js` `raidClaim`: chỉ `hubApply_({gold, drops})`, không `awardXp_`, không ghi kho Minimon | `route.ts` `raidClaim`: bỏ toàn bộ tính XP/level/Math.random; RPC `raid_claim_once` mới (6 tham số) chỉ cộng Xu + vật phẩm |
| Bỏ trạng thái nghỉ (HP chỉ cho RPG) | bỏ hệ số `restUntil` ở snapshot; bỏ ghi nghỉ khi claim | như bên trái |
| Engine không còn EXP | `Raidengine.js` ≡ `raid-engine.js` (byte-identical): bỏ `exp`, bỏ chữ "EXP" trong log; Xu vẫn giữ | |
| Snapshot đội bất biến | squad lưu 1 lần lúc bắt đầu; claim chỉ ghi cột 9-11 (Status/ClaimedAt/Result) | trigger `raid_runs_snapshot_immutable`: không sửa squad/seed/thời lượng/auto_pct/started_at/player |
| 1 lượt/ngày/Minimon (giờ VN 00:00) | sheet mới `RaidMonDaily` (tự tạo); `raidStart` từ chối Minimon đã dùng lượt; `raidDayKey_` cố định `Asia/Ho_Chi_Minh` | bảng mới `raid_mon_daily`; `raid_start_once(...,p_game_day)` kiểm tra + ghi lượt trong cùng transaction; route kiểm tra sớm để báo lỗi dễ hiểu |
| Lượt tính khi bắt đầu, thu hồi sớm vẫn mất | lượt ghi lúc start | như vậy |
| UI làm mờ, không chọn được | `raidInfo` trả `usedToday`; `js_raid.html`: Minimon đó `disabled` + mờ + "Đã raid hôm nay."; tự bỏ chọn khi tải lại | `raidInfo` trả `usedToday`, cùng client |
| Giao diện | bỏ pill EXP, bỏ "Xem lên cấp", bỏ câu "dưỡng sức 1–2 giờ", thêm câu luật 1 lượt/ngày | |

Server vẫn chặn dù client bị lách (GAS `raidStart`, SQL `raid_start_once`; khóa chính `(player, ngày, Minimon)` là chốt cuối).

## 2. Kết quả kiểm thử (20/12/2026)

| Kiểm tra | Kết quả |
|---|---|
| `RaidSettlement.selftest.cjs` (mới) — GAS trong vm trên sheet giả + static Vercel/SQL/client | **30 PASS / 0 FAIL** (đỏ 2/30 trước khi sửa code) |
| `RaidEngine.selftest.cjs` | 71 PASS (test cũ ghim "engine còn EXP" đã đổi có chủ ý thành "không còn EXP") |
| `RaidIndependence.selftest.cjs` (RAID-02) | 28 PASS (chỉ chỉnh stub cho `formatDate`/sheet lượt) |
| `RaidSql.pglite.runtime.cjs` — SQL thật trên PGlite, 4 biến thể (schema cũ + migration RAID-02 + RAID-03; schema cũ + chỉ RAID-03; schema mới; schema mới + chạy migration 2 lần) | **80 PASS / 0 FAIL** (20 kiểm tra × 4) |
| Mutation (cố phá) | GAS: bỏ chặn lượt → 3 FAIL; ngày theo múi giờ script → 2 FAIL; claim lại truyền XP → 1 FAIL; không ghi lượt → 5 FAIL. SQL: bỏ kiểm tra lượt + claim sửa level → 8 FAIL. Đã khôi phục sau mỗi lần |
| `node --check` Raid.js, Raidengine.js; script `js_raid.html` parse; `build-client.mjs` + `tsc --noEmit` (bản sao sạch) | OK, exit 0 |
| DamageCore, OtherModesDamageRegression, WeatherRegression | OK |
| ArenaDamageRegression | **FAIL — có sẵn trên main, ngoài phạm vi** |
| **NOT RUN** | GAS thật, Supabase thật (migration chưa chạy), Vercel API/Preview, trình duyệt/UI thật, gameplay chéo mode, đồng thời (2 request cùng lúc). PGlite không phải Supabase, chỉ 1 kết nối |

## 3. Điều Owner cần biết / quyết (không tự điền)

1. **Không đủ Minimon còn lượt:** luật "đủ `RaidSquad` con mới được đi" giữ nguyên. Ví dụ squad 3, bạn có 4 con, 2 con đã dùng lượt → chỉ còn 2 → không bắt đầu được. Muốn cho đi đội nhỏ hơn? (Quyết định của Owner, chưa code.)
2. **Phần thưởng áp thẳng khi nhận ở Raid** (đúng yêu cầu "nhận ở Raid"); nguyên tắc cũ "Gold/Items qua Hub" chưa áp dụng cho Raid. Báo để Owner xác nhận.
3. GAS: lượt được ghi **trước** khi tạo run; nếu lỗi giữa chừng thì mất lượt chứ không có lượt miễn phí.
4. Run đang chạy từ trước khi cập nhật: chạy tiếp, log mất chữ EXP, nhận thưởng chỉ Xu + vật phẩm.
5. Bản sao `minimon-stats/*` chưa đồng bộ (cố ý).
6. **Thứ tự triển khai khi test thủ công:** (a) chạy `raid-03-settlement-migration.sql` trên Supabase TRƯỚC, (b) rồi mới triển khai Vercel Preview, (c) GAS dán 6 file + `Raid.js`, `Raidengine.js`, `js_raid.html` (xem §4). Code Vercel mới gọi hàm SQL mới, nên thiếu bước (a) thì Raid trên Vercel báo lỗi (các mode khác không ảnh hưởng).

## 4. Hướng dẫn test thủ công (ngôn ngữ thường)

**Chuẩn bị (chỉ Owner làm được):**
- Supabase (staging): mở SQL Editor → dán toàn bộ `vercel-app/supabase/raid-03-settlement-migration.sql` → Run. (Nếu chưa chạy `raid-independence-migration.sql` của RAID-02 thì chạy luôn.) File chạy lại an toàn.
- GAS (bản sao test): dán các file `Raid.js`, `Raidengine.js`, `Players.js`, `TrainingRoom.js`, `TransportCenter.js`, `js_core.html`, `js_raid.html`. Sheet `RaidMonDaily` tự tạo.
- Vercel: Preview deploy (cần Owner duyệt).
- Dùng tài khoản thử có ≥ 4 Minimon.

**Làm lần lượt, mỗi bước ghi "đúng/sai" riêng cho GAS và Vercel:**
1. Mở Raid, chọn đủ Minimon, bắt đầu. → Đội lên đường.
2. Xem nhật ký. → Không có chữ "EXP" ở dòng nào.
3. Bấm Gọi về → Nhận thưởng. → Chỉ thấy **Xu + vật phẩm**; không có "EXP", không có "Xem lên cấp".
4. Mở kho Minimon: level/EXP/chỉ số của các con vừa đi **không đổi**; không có kẹo lên cấp mới; không có trạng thái nghỉ 💤.
5. Quay lại màn chọn đội. → Các con vừa đi **hiện mờ**, có chữ "Đã raid hôm nay.", bấm **không chọn được**. Con khác vẫn chọn được.
6. Nếu còn đủ số con chưa đi → bắt đầu run mới được. Nếu không đủ → nút Bắt đầu bị khóa (xem §3.1).
7. Đóng tab, mở lại / F5. → Vẫn mờ như cũ.
8. Mở 2 tab, cố bắt đầu bằng con đã dùng lượt ở tab cũ. → Server từ chối ("đã raid hôm nay").
9. Chờ qua 0h giờ Việt Nam (hoặc báo mình để chỉnh giờ thử trên staging). → Các con chọn lại được.
10. Một run khác: Bắt đầu rồi Gọi về ngay. → Con đó vẫn bị mất lượt.
11. Đưa 1 con vào Phòng huấn luyện / Trung tâm vận chuyển rồi đem đi Raid; và ngược lại. → Không bị chặn (RAID-02), nhưng vẫn phải còn lượt ngày.
12. Nhận thưởng bấm 2 lần liên tiếp (Vercel). → Chỉ cộng Xu 1 lần.

Còn lại trong checklist RT-01…RT-21 (TASK-0024 §10.5) vẫn áp dụng.

## 5. Chưa làm (đúng phạm vi)
Combat Minimon/Move thật (RAID-04), Event Catalog 200 (RAID-05), lịch/độ khó/cân bằng (RAID-06), canvas (RAID-07), QA tổng thể (RAID-08). Không đụng Damage Core, Sheets, không bật sự kiện.
