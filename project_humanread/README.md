# Project Human Read

Tài liệu dành cho người thiết kế Move, VFX, Damage Core và Ability. Nội dung giải thích theo nhiệm vụ và contract, không thay thế source code hoặc dữ liệu runtime.

## Cấu trúc
- 01_MOVE_CODE.md
- 02_MOVE_VFX.md — giới thiệu VFX và nguyên tắc trình bày.
- 03_DAMAGE_CORE.md — checklist đọc/điều tra Damage Core.
- 04_ABILITY_FUTURE.md
- 05_MOVE_LEARNING.md — hướng dẫn Movesheet, điều kiện học và giá học.
- 06_MOVE_EFFECTS.md — tra cứu hiệu ứng, cú pháp và ví dụ.
- 07_ARENA_GAMEPLAY.md — giải thích Stage/Endless và Type Pool theo spec đã duyệt.

## Ranh giới subsystem
- Move Code: hành vi gameplay.
- Move VFX: trình diễn hình ảnh/âm thanh.
- Damage Core: tính và áp dụng damage.
- Ability: khu vực dự trù, chưa xác nhận subsystem production.

VFX chỉ trình bày sự kiện/kết quả đã được gameplay xác định; không tự quyết định hit, damage hoặc status.