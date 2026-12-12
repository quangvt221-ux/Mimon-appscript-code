# PULL REQUEST – REVIEW CHECKLIST

## Phạm vi
- [ ] PR gắn với Task ID.
- [ ] Đúng repository và đúng target GAS/Vercel/Shared/Assets.
- [ ] Branch không phải nhánh chính.
- [ ] Thay đổi nằm trong phạm vi task.
- [ ] Không có file ngoài phạm vi chưa giải trình.

## Chất lượng code
- [ ] Đã đọc và giữ đúng quy ước code hiện tại.
- [ ] Không viết lại module không cần thiết.
- [ ] Không tạo API/schema/hàm giả định.
- [ ] Không làm hỏng import/export, đường dẫn hoặc phụ thuộc.
- [ ] Đã kiểm tra lỗi cú pháp/build phù hợp.

## Gameplay và dữ liệu
- [ ] Không tự ý đổi luật chơi/chỉ số/công thức.
- [ ] Không làm sai cấu trúc dữ liệu.
- [ ] Không thay đổi hành vi của phiên bản còn lại.
- [ ] Nếu thay đổi đặc tả chung, đã có phê duyệt.

## Assets
- [ ] Đúng asset nguồn và manifest.
- [ ] Không đổi tên/di chuyển asset ngoài yêu cầu.
- [ ] Đúng định dạng, kích thước, alpha, grid/frame theo đặc tả.
- [ ] Không có asset trùng hoặc bản thay thế không được duyệt.

## Bảo mật
- [ ] Không có token, key, mật khẩu hoặc dữ liệu nhạy cảm.
- [ ] Không thay đổi secrets/quyền truy cập ngoài yêu cầu.
- [ ] Không có thao tác production chưa được duyệt.

## Kiểm thử và bàn giao
- [ ] Ghi rõ lệnh test đã chạy.
- [ ] Kết quả test có thể kiểm chứng.
- [ ] Có HANDOFF_REPORT.
- [ ] Đã review diff.
- [ ] Đã giải quyết comment.
- [ ] Chủ dự án phê duyệt merge.

## Quyết định
- [ ] APPROVE
- [ ] REQUEST CHANGES
- [ ] HOLD – cần thêm thông tin
