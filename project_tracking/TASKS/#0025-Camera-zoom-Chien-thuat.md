# #0025 — Camera zoom bám nhân vật cho Chiến thuật (bật/tắt)

- **Status:** Backlog — chờ chủ dự án chốt đề xuất, chưa code.
- **Priority:** P2
- **Owner / Assignee:** Chủ dự án / Claude
- **Created / Updated:** 27/12/2026
- **Branch:** `main`
- **Related tasks / incidents:** #0024 (Chiến thuật, đang chờ nghiệm thu)

## Objective

Chế độ nhìn gần, camera bám theo Minimon đang thao tác. Là chức năng bổ sung, bật/tắt bằng nút, mặc định tắt; khi tắt thì Chiến thuật hiển thị và chơi như hiện tại.

## Scope

### In scope
- Nút bật/tắt, nhớ lựa chọn trong trình duyệt (như `minimon.tsrot`, `minimon.tsdanger`).
- Khung nhìn di chuyển được (tăng cỡ ô `cs`, chỉ dịch chuyển bàn, không CSS scale).
- Camera bám con đang chọn, đang đi, đang đánh (cả lượt địch và Tự động).
- Kéo nền để xem quanh; kéo đường đi tới mép thì khung tự trượt.
- Tính lại vị trí bong bóng (`tsBub`, `tsDock`, `tsRing`) theo khung nhìn.

### Out of scope
- Luật chơi, engine (`TS_ENG` giữ 14), sheet dữ liệu.
- Các chế độ khác (Tháp thủ, Đấu trường...).

## Current facts

- Đã đọc code: `tsLayout`/`tsIsoGeom` co ô cho vừa bản đồ 10x10, `cs` tối đa 70.
- Tính theo công thức (chưa đo trên máy): điện thoại rộng 390px ở 3D có `cs` khoảng 26.
- `tsBub`, `tsRing`, `tsDock` định vị theo `b.offsetLeft/offsetTop` của bàn.
- Phần sửa dự kiến: `minimongame/js_static.html` (gồm cả CSS của Chiến thuật).
- Chưa xác minh: độ nét ảnh ô địa hình khi phóng to; chỗ cho thêm một nút trên thanh trên ở điện thoại.

## Dependencies and risks

- Kéo nền (xem quanh) phải tách được với chạm chọn ô và kéo chọn đường đi.
- Địch hoặc vùng nguy hiểm có thể nằm ngoài khung.

## Acceptance criteria

- [ ] Tắt chế độ: bố cục và thao tác giống trước khi có task.
- [ ] Bật/tắt giữa trận không mất trạng thái; lựa chọn được nhớ.
- [ ] Bật: camera bám đúng khi chọn, đi, đánh, lượt địch, Tự động.
- [ ] Chạm chọn ô và kéo đường đi vẫn đúng ở cả 2D, 3D và 4 góc xoay.
- [ ] Bong bóng không nằm ngoài màn hình.
- [ ] Test trên trình duyệt (PC, khổ điện thoại dọc và ngang); điện thoại thật do chủ dự án thử.

## Verification

- **Result:** Not Run

## Updates

| Date/time | Update | Evidence / link |
|---|---|---|
| 27/12/2026 | Tạo task và đề xuất | — |
