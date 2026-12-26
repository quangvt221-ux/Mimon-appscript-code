# Hướng dẫn khu vực docs/tasks

## Vai trò

Thư mục này giữ **hồ sơ lịch sử và tài liệu kỹ thuật theo task cũ**, không còn là nơi quản lý trạng thái công việc hiện hành.

- Trạng thái, mã nhiệm vụ mới, phân công và vòng đời: `project_tracking/TASKS/README.md` cùng GitHub Issues/PR.
- Hồ sơ hoàn tất chuẩn: `project_tracking/TASKS/COMPLETED/`.
- Nhật ký nhỏ: `project_tracking/MINITASK_LOG.md`.
- Kiến trúc và quyết định đã duyệt: `project_knowledge/`.

## Phân loại nội dung đang lưu

- `TASK-0001.md` đến các hồ sơ task cũ: snapshot theo hệ mã legacy. Giữ nguyên tên/mã để không đứt liên kết lịch sử; không dùng trạng thái trong các snapshot này làm trạng thái hiện hành.
- `TASK_REGISTER.md`: legacy read-only snapshot; không dùng để tạo hoặc đóng task mới.
- `RAID-*-REPORT.md`, `RAID-CODING-READINESS.md`, `RAID-*-DESIGN.md`: báo cáo kiểm thử, audit và đặc tả Raid đã được các hồ sơ hoàn thành dẫn chiếu. Giữ làm bằng chứng lịch sử.
- `RAID-EVENT-CATALOG-*.jsonl`, `RAID-EVENT-ANIMATION-MAP.jsonl`, `RAID-EVENT-CONFIG.json`, `RAID-CATALOG-SHEET.tsv`: dữ liệu/catalog thiết kế Raid; không tự coi toàn bộ đề xuất là cấu hình runtime đã bật.

## Quy tắc

1. Không tạo task mới tại đây; dùng hệ mã #0123 và Minitask #9999 trong `project_tracking/`.
2. Không xóa báo cáo kỹ thuật nếu hồ sơ hoàn thành còn dẫn chiếu.
3. Không sửa snapshot lịch sử để làm chúng giống trạng thái hiện tại; bổ sung correction có ngày nếu cần.
4. Khi di chuyển tài liệu lịch sử, phải cập nhật toàn bộ liên kết nội bộ và kiểm tra các hồ sơ đang tham chiếu.
