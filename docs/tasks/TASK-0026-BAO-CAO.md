# BÁO CÁO TASK-0026 — Raid: animation sự kiện bằng Canvas

Ngày lập: 22/12/2026 · Task phụ của TASK-0024 · Branch `feature/raid-01-audit-tests` · Commit `1a7ad04`.
**Trạng thái:** COMPLETE trong phạm vi Canvas và GAS; Owner xác nhận test GAS thành công, tạm chấp nhận hồ sơ ngày 22/12/2026. Mobile/performance dài hạn chưa kiểm thử.

## 1. Yêu cầu
Owner (21–22/12/2026): làm animation riêng cho từng sự kiện **bằng vẽ canvas trước**, tách thành task phụ; sau đó "Làm cả task 26 nếu đơn giản". Nâng cấp ảnh (asset pixel gộp atlas) là TASK-0027, chưa làm.

## 2. Đã làm
- Nguồn thiết kế: `RAID-EVENT-ANIMATION-MAP.jsonl` (200 sự kiện, 10 họ). Mỗi họ có **10 variant** (sự kiện _11…_20 lặp lại _01…_10) → 100 variant.
- `minimongame/js_raid.html` (khối `RS`): bảng `VAR_FAM` (họ → 10 variant) và `VM` (variant → motif, màu, tham số) → **25 motif vẽ bằng canvas**: rustle, dust, eyes, ripple, shadow, crack, roar, shimmer, fall, roll, mist, flash, gust, ring, link, beam, sparkle, flame, steam, chest, door, path, glyph, surround, web.
- Cảnh combat: motif chạy ở pha báo hiệu trước khi Creep xuất hiện, rồi vào trận phát lại từng đòn (RAID-07). Các họ Nghỉ/Hazard/Kho báu/Bí ẩn/Buff/Ngã rẽ: motif chạy suốt cảnh cùng đạo cụ và số HP/Xu/vật phẩm lấy từ log.
- Chỉ đọc `eventId` trong Event Log; không tung RNG, không tính sát thương/thưởng, không đổi HP/thời gian; giảm chuyển động khi `prefers-reduced-motion`; lỗi vẽ một motif không làm hỏng cảnh.

## 3. Kiểm thử (Chromium thật qua Playwright, sprite/asset GIẢ)
`tests/raid/ui/RaidStage.ui.cjs` — **23 PASS / 0 FAIL**, gồm:
- 200 mã sự kiện đều ra variant đúng với bảng map (so từng mã).
- Mỗi variant ánh xạ tới một motif đã cài (25 motif).
- Mỗi motif thật sự vẽ pixel (đo trên canvas trống ở 3 mốc tiến độ).
- Phát đủ 200 cảnh qua đường `sync` thật: 0 lỗi trang.
- Mutation: hoán đổi variant → báo lỗi; làm rỗng một motif → báo lỗi.
Các bộ Raid cũ (Engine 71, Independence 28, Settlement 30, Combat 32, Wiring 21, Catalog 32, Schedule 10, Sim 7, E2E 9) vẫn PASS. Ảnh chụp thử một số motif: `raid-vfx-*.png` (thư mục làm việc).

## 4. Giới hạn / NOT RUN
- **Chưa kiểm** trong game thật (nền/sprite thật), điện thoại, hiệu năng lâu, tiếng.
- Mỗi họ chỉ **10 cảnh khác nhau** (đúng theo map; 20 sự kiện/họ dùng lại). Hình vẽ đơn giản (hình học + hạt), chưa phải pixel art.
- Thời lượng cảnh theo bảng riêng từng họ; chưa đọc `beats`/camera chi tiết của map.
- Tên Move chưa hiện trên sân khấu (log chỉ có ID Move).

## 5. Câu hỏi cho Owner
1. Mức công phu mong muốn: giữ 10 cảnh/họ hay muốn 20 cảnh khác nhau mỗi họ?
2. Họ ưu tiên làm đẹp trước (đề xuất: Combat → Hazard → Treasure → Rest)?
3. Có chuyển sang TASK-0027 (asset pixel gộp atlas) sau khi Owner xem bản canvas này không?

## 6. Cách xem thử trên GAS
Dán `js_raid.html` (cùng các file RAID-04…07 nếu chưa dán), `clearGameCache()`. Trong tab `Raid` đặt Enabled=1 và Weight=3 **chỉ để thử** cho vài dòng thuộc nhiều họ (vd REST_01, HAZARD_01, TREASURE_01, BUFF_01, ROUTE_01, MYSTERY_01, COMBAT_SOLO_01); bắt đầu chuyến Raid ngắn; xem sân khấu. Xong đặt lại Enabled=0.

## 7. Cập nhật sau đồng bộ main (22/12/2026)
Nhánh đã merge `main@dda39da` (commit `fbad714`). Phần animation không xung đột; `RaidStage.ui` chạy lại **23 PASS**. Vẫn chưa thử trong game thật.


## 8. Owner xác nhận kiểm thử GAS — 22/12/2026

Owner xác nhận test GAS thành công và tạm chấp nhận hồ sơ TASK-0026. Kết quả này bổ sung cho bộ UI Chromium Playwright 23 PASS / 0 FAIL ở §3. Không có bằng chứng kiểm thử Vercel hoặc mobile trong xác nhận này; TASK-0027 (pixel atlas) vẫn là task riêng, chưa bắt đầu.
