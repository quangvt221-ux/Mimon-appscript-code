# DAMAGE SYSTEM — OWNER DECISIONS

Cập nhật: 2026-12-15  
Branch: `migration/damage-system-core`  
Trạng thái: Tài liệu quyết định thiết kế; chưa phải xác nhận đã triển khai vào runtime.

## DMG-02 — Base Damage: không có hệ số Level trực tiếp

**Trạng thái: APPROVED**

Owner đã quyết định **bỏ tác động Level trực tiếp khỏi Damage Formula**.

### Quy tắc bắt buộc

1. Không đưa Level vào Base Damage Formula.
2. Không sử dụng hệ số `(2L/5 + 2)`.
3. Không thêm bất kỳ hệ số Level trực tiếp hoặc hệ số tăng Damage theo Level tương đương nào.
4. Level chỉ ảnh hưởng gián tiếp thông qua các chỉ số chiến đấu đã được tính theo Level, gồm ATK, SATK, DEF và SDEF.
5. Không nhân hệ số Level lần thứ hai sau khi đã lấy các chỉ số trên.
6. Quy tắc này áp dụng thống nhất cho Damage Core và các Mode Adapter. Không tự tạo ngoại lệ theo Mode.

### Công thức khung

- Physical: `BaseDamage = F(A, D)`; mặc định `A = ATK`, `D = DEF`.
- Special: `BaseDamage = F(A, D)`; mặc định `A = SATK`, `D = SDEF`.
- Move có thể override A và/hoặc D theo cấu hình được duyệt.
- Override A/D không tự động làm thay đổi Damage Type.
- Giữ phần thập phân trong quá trình tính toán; chỉ làm tròn Damage cuối cùng trước khi trừ HP.

### Phạm vi chưa được quyết định bởi lựa chọn này

Việc bỏ hệ số Level **không đồng nghĩa** Owner đã phê duyệt một công thức cụ thể cho hàm `F(A,D)). Công thức Base Damage chi tiết vẫn là quyết định riêng.

Công thức Pokémon Gen V+ có thành phần `(2L/5 + 2)` **không được sử dụng** trong thiết kế đã duyệt.

### Ảnh hưởng đến các quyết định Damage khác

Quyết định này chỉ loại bỏ Level khỏi Base Damage. Không thay đổi các quy tắc đã duyệt về:

- Damage Type: Physical, Special, True.
- Damage Source độc lập với Damage Type.
- Effect Order (Effect 1–8, cộng Normal/True, sau đó Effect 9).
- Fixed Damage độc lập với Base Damage thông thường.
- Type Effectiveness, STAB, Critical, Random, Weather, Ability, Item, Move Modifier.
- Defensive Mechanics, HP Loss, Damage Events, Attribution, Multi-hit, Multi-target và Processing Order.

Các quy tắc trên tiếp tục có hiệu lực như đã được Owner duyệt; tài liệu chi tiết tương ứng cần được duy trì đồng bộ.

## Ghi chú triển khai

- Đây là quyết định thiết kế đã được duyệt, không phải xác nhận code đã thay đổi.
- Không sửa trực tiếp các công thức legacy ở RPG, Tactical, TD, Arena, 1vs1 hoặc Dungeon chỉ vì quyết định này.
- Khi triển khai Damage Core/Adapter, phải bảo đảm không đưa Level vào công thức mới.
- Chuyển đổi runtime tiếp tục theo từng Phase và có thể giữ Legacy path để rollback.
