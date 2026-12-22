# Combat Core

## Phạm vi
Combat runtime, Move execution, effect pipeline và các subsystem lõi liên quan.

## Ranh giới
- Move Code mô tả hành động và kết quả gameplay.
- Damage Core xử lý pipeline damage theo contract dùng chung.
- Status/effect quản lý trạng thái và thời gian tồn tại.
- VFX thể hiện diễn biến/kết quả, không quyết định gameplay.

## Nguyên tắc
- Không tự tạo công thức damage hoặc thứ tự modifier.
- Không suy ra mode support từ một mode đã chạy.
- Giữ stable IDs và tương thích dữ liệu trừ khi Owner duyệt migration.
- Mọi effect cần lifecycle: trigger, apply, update/tick, expire, cancel, cleanup.

## Kiểm chứng
Kiểm tra parser, logic, edge cases, regression và gameplay runtime riêng biệt. Ghi rõ mode, build/commit và bằng chứng.