# Project Tracking

Khu vực quản lý vòng đời công việc Minimon Battle: task đang mở và đã hoàn tất, coding test, QA evidence, log, incident và release. Đây là sổ vận hành theo thời gian, tách khỏi tài liệu nền tảng trong `project_knowledge` và tài liệu hướng dẫn trong `project_humanread`.

## Quy ước mã task (áp dụng từ 26/12/2026)
- Task lớn: mã bốn chữ số dạng `#0123`, cấp tuần tự và không tái sử dụng; bảng chuẩn tại `TASKS/README.md`.
- Minitask: `Minitask #9999`, ghi tập trung trong `MINITASK_LOG.md`.
- GitHub Issue/PR numbers và mã TASK-xxxx cũ giữ nguyên làm liên kết lịch sử, không đánh số lại GitHub.

## Cấu trúc
- `TASKS/`: task đang mở, task mirror và hồ sơ hoàn tất trong `TASKS/COMPLETED/`.
- `CODING_TESTS/`: kế hoạch, kết quả coding test và bằng chứng.
- `MANUAL_TEST_LOG.md`: nhật ký manual test theo thời gian, nền tảng, chế độ, vấn đề, xử lý và retest.
- `LOGS/`: nhật ký công việc, tài liệu trạng thái/snapshot và đề xuất chưa duyệt; không thay thế canonical knowledge.
- `MINITASK_LOG.md`: sổ append-only duy nhất cho các công việc nhỏ.
- `INCIDENTS/`: lỗi nghiêm trọng, sự cố môi trường/dữ liệu và xử lý.
- `RELEASES/`: checklist, biên bản kiểm thử và lịch sử phát hành.
- `templates/`: mẫu thống nhất để tạo record.

## Vòng đời task
1. Tạo task với ID duy nhất, mục tiêu, scope/out-of-scope, dependency và acceptance criteria.
2. Theo dõi trạng thái thực thi trong `TASKS/` và GitHub Issue gốc nếu có.
3. Ghi commit/PR, QA evidence, known limitations và Owner acceptance.
4. Khi Owner chấp nhận đúng scope, chuyển hồ sơ vào `TASKS/COMPLETED/`; không xóa lịch sử.
5. Các cải tiến mới hoặc phần chưa nằm trong scope tạo task mới, không tự mở lại task đã nghiệm thu.

## Trạng thái chuẩn
- Task: `Backlog`, `Ready`, `In Progress`, `Blocked`, `In Review`, `Done`, `Cancelled`.
- Test: `Not Run`, `Running`, `Passed`, `Failed`, `Blocked`, `Inconclusive`.
- Incident: `Open`, `Investigating`, `Mitigated`, `Resolved`, `Closed`.
- Release: `Draft`, `QA`, `Ready for Approval`, `Approved`, `Released`, `Rolled Back`.

## Liên kết
- `project_knowledge`: kiến trúc, quy tắc, handoff và decision log.
- `project_humanread`: hướng dẫn đọc/hiểu các hệ thống thiết kế.
- `project_tracking`: vòng đời task, bằng chứng thực thi và lịch sử.
- `DONE/`: chỉ mục tương thích cũ; hồ sơ completed chuẩn được quản lý tại `project_tracking/TASKS/COMPLETED/`.

Nếu task phát sinh quyết định thay đổi kiến trúc hoặc behavior, ghi decision riêng trong `project_knowledge/OPERATIONS/DECISION_LOG.md` và dẫn link hai chiều.
