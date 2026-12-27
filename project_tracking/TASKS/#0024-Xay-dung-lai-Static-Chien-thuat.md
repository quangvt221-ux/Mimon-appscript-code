# #0024 — Xây dựng lại Static thành Chiến thuật

- **Trạng thái:** In Review — đã gộp vào `main`, chờ chủ dự án nghiệm thu.
- **Tham chiếu:** phát triển tiếp sau #0012 (Static / TS, đã nghiệm thu 26/12/2026); không mở lại #0012.
- **Nhánh:** `Staticbuild` (đầu nhánh `7e15e2f`, đã nằm trọn trong `main` tại `99dfa66`; chủ dự án yêu cầu xoá; **chưa xoá được** vì phiên làm việc bị chặn quyền xoá nhánh (HTTP 403), cần xoá trên GitHub).
- **Bản sao `main` trước khi gộp:** nhánh `backup-v1` = `d861047`.
- **Phiên bản engine:** `TS_ENG` = 14.

## Nội dung đã làm
- Chiến thuật theo lượt trên bản đồ isometric 10x10: xoay, vùng đi và đường đi, vùng nguy hiểm, dự báo sát thương, bong bóng hành động, phản đòn bằng Tackle.
- Tầm đi lấy từ cột `StaticMove` của sheet Minimon (217 dòng, giá trị khởi tạo = floor(SPE gốc / 10), giới hạn 1..10).
- Quái 3 wave theo độ hiếm (Common; Common + Rare; Boss Ultra/Legend + Common + Rare); cấp quái theo cơ chế Arena; thời tiết 5 lượt bật / 5 lượt tắt.
- Sửa chế độ tự động: không còn đứng yên khi bị choáng/hồi chiêu, không còn hai bên né nhau mãi.
- Thanh máu chia vạch, giáp, hiệu ứng miễn nhiễm; thông số đối thủ ở Phiêu lưu hiện "?" khi chưa có dữ liệu.
- Đồng bộ engine máy chủ và trình duyệt; Tackle ở Phiêu lưu mạnh gấp đôi (chủ dự án xác nhận); bỏ đòn đánh đôi ở Tháp thủ và Chiến thuật.

## Bằng chứng kiểm thử (27/12/2026, `main` tại 99dfa66)
- `tests/*.cjs`: 13/13 PASS. `vercel-app` build: PASS. `tsc --noEmit`: PASS.
- AI tự đấu 600 ván (cấu hình giả định): không lỗi, không ván nào kẹt; cân bằng game chưa đo.
- `tests/raid/*`: còn lỗi có từ trước thay đổi này (không xử lý trong task).
- **NOT RUN:** GAS thật, tài khoản thật trên Vercel, điện thoại thật.

## Còn lại
- Vercel production đã build `9c0c032` (READY, 27/12/2026); chưa chơi thử trên bản này.
- Xoá nhánh `Staticbuild` trên GitHub.
- GAS: chủ dự án cần dán các file trong `minimongame/` và triển khai lại.
- Phạm vi tung chiêu mới: chờ chủ dự án mô tả.
- Tháp thủ có chuyển sang cơ chế Arena hay không: chờ chủ dự án xác nhận (hiện chạy trên engine Chiến thuật).
