# RAID-06 — Lịch đi/về, độ khó, cân bằng (báo cáo đợt 1)

Ngày: 21/12/2026 · Branch `feature/raid-01-audit-tests`. Owner chốt (21/12): dùng đề xuất catalog cho lịch (đi 10/20/30/40/50/60 phút, về = đi, 1 sự kiện/120 giây); lượt về dùng cùng bộ sự kiện, môi trường đi ngược Hang→Cầu→Rừng; độ khó/thưởng: **Claude làm công cụ mô phỏng, Owner điền số**.

## 1. Đã làm
**Lịch đi/về (mặc định TẮT, bật bằng RaidConfig):**
- Key mới trong tab `RaidConfig`: `twoLeg` (0/1, mặc định 0 = hành vi cũ không đổi), `outboundMinutes` (mặc định `10,20,30,40,50,60`). Để dùng đúng đề xuất, Owner đặt `twoLeg=1`, `eventIntervalSec=120` (và `maxDurationSec` ≥ 7200).
- Khi `twoLeg=1`: tổng thời gian = 2 × lượt đi; số sự kiện lượt đi = lượt về (engine ép đối xứng); mỗi dòng log có `leg` = `out` / `return`; chỉ nhận thời lượng nằm trong danh sách (sai → lỗi rõ ràng), không còn kẹp tự do.
- Môi trường combat: lượt đi Rừng→Cầu→Hang, lượt về Hang→Cầu→Rừng, mỗi lượt chia đều theo thời gian.
- UI Raid (`js_raid.html`): nút chọn dạng "Đi 10p · về 10p"; `raidInfo`/Vercel trả `twoLeg`, `outboundMin`; GAS `Raid.js` và Vercel `route.ts` cùng kiểm tra thời lượng.
**Công cụ mô phỏng (`minimongame/RaidSim.js`, chỉ đọc):** chạy N lượt Raid giả bằng đúng engine + combat thật + dữ liệu Sheet hiện hành, in tỉ lệ gục toàn đội, tỉ lệ thắng trận, số trận, HP mất (TB, p10/p50/p90), Xu/vật phẩm (TB, phân vị), số con sống. Không ghi Sheet, không đổi gameplay, không tự điền số.

## 2. Test (mô phỏng, KHÔNG phải GAS/Vercel thật)
| Bộ | Kết quả |
|---|---|
| `RaidSchedule.selftest.cjs` (mới, GAS+Vercel) | **10 PASS** (twoLeg tắt = như cũ; 6 mốc 10–60p: đi = về; môi trường xuôi/ngược; tất định) |
| `RaidSim.selftest.cjs` (mới) | **7 PASS** (tất định, chỉ đọc, phân vị hợp lý, wipe phản ứng với độ khó, tính toán tổng hợp đúng, vỏ GAS không đụng kho/Hub) |
| `RaidCombatWiring` | **21 PASS** (+2: GAS chỉ nhận mốc hợp lệ; combat đi Rừng→Cầu→Hang, về ngược, 15 sự kiện mỗi lượt) |
| `RaidEngine` 71 · `RaidIndependence` 28 · `RaidSettlement` 30 · `RaidCombat` 32 · `RaidCatalog` 32 · SQL PGlite 80 | PASS; `tsc --noEmit` exit 0; hai bản engine giống hệt byte |
| Mutation | đảo môi trường lượt về / bỏ kiểm tra thời lượng / không nối twoLeg vào combat → test báo lỗi |
**NOT RUN:** GAS/Vercel/Sheet thật, giao diện, chạy mô phỏng với dữ liệu thật của Owner.

## 3. CHƯA làm (đợi số của Owner) và câu hỏi
1. **Độ khó theo band level, độ khó tăng dần, phần thưởng thật, trọng số event:** chưa có số → chưa code. Cách làm: Owner chạy mô phỏng, đọc kết quả, điền Weight/Enabled tab `Raid` + RaidConfig; Claude chỉ thêm cơ chế khi Owner nêu rõ luật.
2. **Gọi về sớm / tự về:** hiện kết thúc ngay tại thời điểm gọi (không có thời gian "đi về" thêm). Có muốn gọi về giữa lượt đi phải mất thời gian đi về không?
3. **Đổi `twoLeg` khi đang có chuyến Active:** engine tính lại log từ dữ liệu hiện hành, nên bật/tắt twoLeg hoặc đổi `eventIntervalSec` lúc có chuyến đang chạy sẽ đổi kết quả chuyến đó. Chỉ nên đổi khi không còn chuyến Active.
4. Thưởng vẫn là công thức cũ (`goldPerLv × level Creep × số lượng`), chưa cân bằng.

## 4. Hướng dẫn thử trên GAS
1. Dán `Raid.js`, `Raidengine.js`, `RaidCombat`, **file mới `RaidSim`**, `js_raid.html`; chạy `clearGameCache()`.
2. **Mô phỏng (chỉ đọc):** trong Apps Script chọn hàm `raidSimulateDefault` → Chạy → Xem → Nhật ký. Mặc định: 3 loài đầu danh sách, level 10/20/30, 40 lượt. Muốn kịch bản khác cần gọi `raidSimulate({squad:[{minimonId:'ID',level:25},…], durationSec:3600, autoPct:30, runs:100})` (nhờ Claude tạo hàm gọi sẵn nếu bạn muốn).
3. **Thử lịch đi/về:** (khi không có chuyến Active) trong RaidConfig thêm `twoLeg=1`, `eventIntervalSec=120`; xóa cache; mở Raid → nút dạng "Đi 10p · về 10p"; bắt đầu → log có `leg`. Môi trường combat đi Rừng→Cầu→Hang rồi về ngược lại. Thử xong đặt lại `twoLeg=0` nếu chưa muốn dùng.
