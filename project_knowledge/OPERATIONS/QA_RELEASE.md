# QA & Release Operations

Mỗi QA record phải ghi commit/branch, môi trường, mode, bước test, expected/actual, kết quả và bằng chứng.

Không đánh đồng:
- Build pass với runtime pass.
- Preview pass với online gameplay pass.
- Gallery pass với combat mode acceptance.
- Unit test pass với end-to-end pass.

Chỉ phát hành khi acceptance criteria đạt, regression đã chạy, known issues được ghi nhận và Owner duyệt.