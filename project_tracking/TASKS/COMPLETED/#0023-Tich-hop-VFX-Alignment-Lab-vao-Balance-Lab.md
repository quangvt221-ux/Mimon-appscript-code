# #0023 — Tích hợp VFX Alignment Lab vào Balance Lab

- **Trạng thái:** Done — hồ sơ hoàn tất theo xác nhận của Owner.
- **Ngày ghi nhận:** 2026-12-26
- **Phạm vi:** Tích hợp công cụ căn chỉnh Minimon/VFX vào giao diện Balance Lab; không thay đổi gameplay, dữ liệu Sheets hoặc triển khai GAS.
- **Phân biệt mã:** Không dùng #0007 vì mã đó đã được cấp cho Arena Duel / VFX Lab (PR #70). Đây là hạng mục độc lập, được cấp mã mới #0023.
- **Tham chiếu kỹ thuật:** Balance Lab `Index.html`; helper `mblVfxAlignment(root)`; luồng gọi trong `viewVfxGame(root)`.
- **Commit tham chiếu:** `2701d8ea70fccd57e5bdd6f96475ee2fd101efdf` (tích hợp công cụ); `5906af4028cd7893249c5cffbc3fc95d35c0b368` (log trên main theo hồ sơ hiện có).
- **Kết quả kiểm tra nguồn:** PASS — xác nhận gọi helper tại tab VFX đang hoạt động; cú pháp JavaScript của helper hợp lệ; kiểm tra script blocks; bộ chọn hàng Minimon; FPS độc lập Minimon/VFX; preview zoom 3×; cleanup vòng lặp animation/object URL khi đổi tab.
- **Giới hạn kiểm thử:** Kiểm thử trực tiếp trên trình duyệt/GAS runtime: NOT RUN. Triển khai GAS: NOT RUN. Không ghi nhận các lớp kiểm thử này là PASS.
- **Ngoài phạm vi:** Thay đổi vị trí tâm bóng và vòng nền dưới chân từ biểu thức cũ sang `+0.30R` được tách riêng thành **Minitask #0001**, không tính vào tiêu chí nghiệm thu của #0023.
- **Đóng hồ sơ:** Chuyển vào `project_tracking/TASKS/COMPLETED/`; giữ nguyên các giới hạn QA nêu trên.
