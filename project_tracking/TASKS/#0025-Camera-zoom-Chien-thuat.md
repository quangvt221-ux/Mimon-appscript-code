# #0025 — Camera zoom bám nhân vật cho Chiến thuật (bật/tắt)

- **Status:** Done — chủ dự án nghiệm thu 27/12/2026 ("Ổn rồi").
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

## Đã chốt và đã làm (B1 + B2)

- Nút 🔍 trên thanh trên, mặc định tắt, nhớ ở `minimon.tscam`.
- Phóng 1,7x (màn nhỏ) / 1,5x (PC), ô tối đa 120px.
- Kiểu khung chết (dead zone / box camera): camera chỉ kéo khi nhân vật ra khỏi khung giữa, trượt 0,3 giây; chạm lại con đang thấy rõ thì không động.
- Kéo nền để xem quanh; kéo đường đi tới mép thì khung tự trượt; bong bóng ghim trong khung.
- Điện thoại dọc: khung nhìn cao khoảng 42% màn để còn chỗ cho thông số.
- B3 (mũi tên chỉ địch ngoài khung): chưa làm, để sau.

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

- **Result:** Đạt trên trình duyệt giả lập (27/12/2026), chưa thử máy thật.
- Playwright Chromium, trận giả lập: điện thoại dọc 2D/3D, ngang 3D, PC 2D/3D; không lỗi trang. Tắt lại thì cỡ ô và cỡ bàn như ban đầu.
- Cảm ứng giả lập (dọc 2D/3D): kéo nền, kéo đường đi, tự trượt ở mép, bong bóng trong khung khi kéo ra xa.
- 13 test `tests/*.cjs` và `npm run build` đều qua.
- Chưa kiểm: máy thật, bản GAS, ảnh ô địa hình/sprite thật khi phóng to (môi trường test không tải được ảnh), cảm ứng ở khổ ngang, đường đi ở cả 4 góc xoay.

## Updates

| Date/time | Update | Evidence / link |
|---|---|---|
| 27/12/2026 | Tạo task và đề xuất | — |
| 27/12/2026 | Code B1 + B2, test trình duyệt | `minimongame/js_static.html` |
| 27/12/2026 13:25 | Chủ dự án xác nhận ổn, đóng task. B3 không làm trong task này. | Commit `eaddbe6`, Vercel production READY |
