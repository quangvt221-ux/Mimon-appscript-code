# Coding Tests

Lưu hồ sơ kiểm thử kỹ thuật độc lập với task: unit/integration tests, script validation, build checks, static checks, performance probes và các thử nghiệm code.

## Quy tắc bắt buộc

- Mỗi lần chạy là một record riêng; không ghi đè kết quả lần chạy trước.
- Ghi commit SHA chính xác và trạng thái working tree nếu có thể.
- Ghi phiên bản runtime/tool, cấu hình liên quan và lệnh chạy.
- Lưu expected/actual, output tóm tắt, lỗi và đường dẫn evidence.
- Phân biệt test tự động, test thủ công, test mô phỏng và test trên môi trường online.
- Test pass không tự động đồng nghĩa gameplay acceptance hoặc release approval.
- Nếu test thất bại, liên kết task/incident và ghi bước tái hiện.

Tên file: `TEST-YYYYMMDD-NNN-short-title.md`. Dùng mẫu `../templates/CODING_TEST_TEMPLATE.md`.
