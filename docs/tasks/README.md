# Hướng dẫn khu vực docs/tasks

## Vai trò

Thư mục này giữ **hồ sơ lịch sử và tài liệu kỹ thuật theo task cũ**, không còn là nơi quản lý trạng thái công việc hiện hành.

- Trạng thái, mã nhiệm vụ mới, phân công và vòng đời: `project_tracking/TASKS/README.md` cùng GitHub Issues/PR.
- Hồ sơ hoàn tất chuẩn: `project_tracking/TASKS/COMPLETED/`.
- Nhật ký nhỏ: `project_tracking/MINITASK_LOG.md`.
- Kiến trúc và quyết định đã duyệt: `project_knowledge/`.

## Phân loại nội dung

- `TASK-0001.md` đến các hồ sơ task cũ: snapshot theo hệ mã legacy. Giữ nguyên tên/mã để không đứt liên kết lịch sử; không dùng trạng thái trong các snapshot này làm trạng thái hiện hành.
- `TASK_REGISTER.md`: legacy read-only snapshot; không dùng để tạo hoặc đóng task mới.
- `TASK-0027.md`: hồ sơ kế hoạch Raid pixel atlas (planned). Hồ sơ TASK-0024/TASK-0026 đã nghiệm thu được dẫn chiếu tới `project_tracking/TASKS/COMPLETED/`; báo cáo kỹ thuật và lịch sử chi tiết Raid nằm trong `archive/`.
- `archive/`: báo cáo Raid hoàn tất, lịch sử theo giai đoạn, coding readiness cũ và proposal-only; xem [archive README](archive/README.md).
- `RAID-EVENT-CATALOG-*.jsonl`, `RAID-EVENT-ANIMATION-MAP.jsonl`, `RAID-EVENT-CONFIG.json`, `RAID-CATALOG-SHEET.tsv`: dữ liệu/catalog thiết kế Raid; không tự coi toàn bộ đề xuất là cấu hình runtime đã bật.
- `RAID-EVENT-ANIMATION-DESIGN.md`: thiết kế trình bày sự kiện, không phải logic gameplay.

## Quy tắc

1. Không tạo task mới tại đây; dùng hệ mã #0123 và Minitask #9999 trong `project_tracking/`.
2. Không xóa báo cáo kỹ thuật nếu hồ sơ hoàn thành còn dẫn chiếu.
3. Không sửa snapshot lịch sử để làm chúng giống trạng thái hiện tại; bổ sung correction có ngày nếu cần.
4. Khi di chuyển tài liệu lịch sử, phải cập nhật toàn bộ liên kết nội bộ và kiểm tra các hồ sơ đang tham chiếu.
