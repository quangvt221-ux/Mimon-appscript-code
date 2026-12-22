# Project Tracking

Khu vực theo dõi công việc đang diễn ra của Minimon Battle: task, coding test, QA evidence, log, incident và release. Đây là sổ vận hành theo thời gian, tách khỏi tài liệu nền tảng trong `project_knowledge` và tài liệu thiết kế trong `project_humanread`.

## Cấu trúc

- `TASKS/`: danh mục task và hồ sơ từng task, gồm `MOVE-LEARNSET-001`.
- `CODING_TESTS/`: có record `TEST-20261222-001-movesheet-pricing.md`.
- `CODING_TESTS/`: kế hoạch, kết quả coding test, test kỹ thuật và bằng chứng.
- `LOGS/`: nhật ký công việc, thay đổi, điều tra và phiên làm việc.
- `INCIDENTS/`: lỗi nghiêm trọng, sự cố môi trường/dữ liệu và xử lý.
- `RELEASES/`: checklist, biên bản kiểm thử và lịch sử phát hành.
- `templates/`: mẫu thống nhất để tạo record.

## Quy tắc vận hành

1. Mỗi task có ID duy nhất; tên file bắt đầu bằng ID, ví dụ `TASK-001-short-title.md`.
2. Mỗi test run có ID riêng và phải ghi rõ branch, commit SHA, môi trường, lệnh/bước chạy, expected, actual, kết quả và link evidence.
3. Log là ghi nhận sự kiện; không dùng log để thay thế quyết định Owner hoặc kết quả test.
4. Incident phải liên kết task/test liên quan nếu có.
5. Release chỉ ghi nhận khi có commit cụ thể, phạm vi, QA evidence, known issues và trạng thái Owner approval.
6. Trạng thái phải phản ánh bằng chứng hiện có. Không đánh dấu Done/Passed chỉ dựa trên lời báo cáo.
7. Không ghi secret, token, API key, thông tin đăng nhập hoặc dữ liệu cá nhân vào repository.
8. Không tự merge hoặc deploy. Owner approval là điều kiện bắt buộc theo quy định dự án.

## Trạng thái chuẩn

- Task: `Backlog`, `Ready`, `In Progress`, `Blocked`, `In Review`, `Done`, `Cancelled`.
- Test: `Not Run`, `Running`, `Passed`, `Failed`, `Blocked`, `Inconclusive`.
- Incident: `Open`, `Investigating`, `Mitigated`, `Resolved`, `Closed`.
- Release: `Draft`, `QA`, `Ready for Approval`, `Approved`, `Released`, `Rolled Back`.

## Liên kết với các khu vực khác

- `project_knowledge`: kiến trúc, quy tắc, handoff, decision log và QA/release principles.
- `project_humanread`: hướng dẫn đọc/hiểu các hệ thống thiết kế.
- `project_tracking`: trạng thái thực thi, bằng chứng và lịch sử thay đổi.

Nếu một task phát sinh quyết định thay đổi kiến trúc hoặc behavior, ghi decision riêng trong `project_knowledge/OPERATIONS/DECISION_LOG.md` và dẫn link hai chiều; không ghi đè lịch sử task.
