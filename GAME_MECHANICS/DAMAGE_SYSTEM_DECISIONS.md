# DAMAGE SYSTEM — OWNER DECISIONS

Cập nhật: 2026-12-15  
Branch: `migration/damage-system-core`  
Trạng thái: Tài liệu quyết định thiết kế; chưa phải xác nhận đã triển khai vào runtime.

## DMG-02 — Base Damage theo Pokémon Generation V

**Trạng thái: APPROVED**

Owner đã quyết định sử dụng công thức sát thương Base Damage theo Pokémon Gen V:

[
BaseDamage =
left(
rac{
(2L/5+2)	imes Power	imes A/D
}{50}
ight)+2
]

### Các thành phần

- `L`: Level của bên tấn công.
- `Power`: Power của Move.
- `A`: chỉ số tấn công được chọn; mặc định Physical dùng ATK, Special dùng SATK.
- `D`: chỉ số phòng thủ được chọn; mặc định Physical dùng DEF, Special dùng SDEF.

### Quy tắc bắt buộc

1. Level tham gia trực tiếp thông qua hệ số `(2L/5 + 2)`, đúng theo công thức Pokémon Gen V.
2. Physical mặc định dùng ATK/DEF.
3. Special mặc định dùng SATK/SDEF.
4. Move có thể override A và/hoặc D; các chỉ số được chọn có thể lấy từ attacker hoặc target theo cấu hình Move đã duyệt.
5. Override A/D không tự động làm thay đổi Damage Type.
6. Giữ số thập phân trong toàn bộ quá trình tính toán; chỉ làm tròn Damage cuối cùng ngay trước khi trừ HP.
7. Power đã được tính trong Base Damage; không nhân Power lần thứ hai ở Move Modifier.
8. Không thay công thức này bằng `Power × A/D`; không bỏ hệ số Level hoặc hằng số `+2`.
9. True Damage tiếp tục sử dụng nhánh tính riêng theo quy tắc DMG-02 đã thống nhất; không mặc định áp dụng toàn bộ công thức Normal Damage cho nhánh True.

### Thay thế quyết định trước

Quyết định mới này **thay thế hoàn toàn** quyết định trước đó về việc loại bỏ Level khỏi Base Damage. Thành phần `(2L/5 + 2)` được sử dụng trở lại theo công thức Pokémon Gen V.

### Phạm vi chưa được quyết định bởi DMG-02

- Công thức Base Damage nêu trên đã được Owner phê duyệt về mặt thiết kế, nhưng chưa được triển khai vào runtime.
- Cách xử lý trường hợp `D ≤ 0` cần được xác định rõ trong phần triển khai để tránh chia cho 0; không tự coi đây là thay đổi công thức đã được phê duyệt.
- Quy tắc làm tròn được chốt là giữ số thập phân trong các bước tính và chỉ làm tròn kết quả Damage cuối cùng trước khi trừ HP.

### Ảnh hưởng đến các quyết định Damage khác

Quyết định này thay đổi công thức Base Damage và việc Level tham gia trực tiếp. Không tự thay đổi các quy tắc đã duyệt về:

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
- Khi triển khai Damage Core/Adapter, phải sử dụng công thức Pokémon Gen V đã chốt và bảo toàn quy tắc làm tròn.
- Chuyển đổi runtime tiếp tục theo từng Phase và có thể giữ Legacy path để rollback.


## DMG-21 — Quy tắc đầu vào và True Damage stacking

**Trạng thái: APPROVED — 2026-12-15**

### DMG-21A — DEF/SDEF tối thiểu bằng 1

- Giá trị DEF/SDEF được chọn làm mẫu số `D` trong công thức Base Damage có giá trị tối thiểu là `1`.
- Nếu giá trị được chọn nhỏ hơn `1`, bao gồm 0 hoặc số âm, Core sử dụng `D = 1` khi tính toán.
- Chỉ chuẩn hóa giá trị dùng trong phép tính; không tự sửa stat gốc của actor/target trong snapshot.

### DMG-21B — Một Damage Request cho một mục tiêu

- Mỗi Damage Request chỉ chứa đúng một target.
- Khi một đòn đánh tác động nhiều mục tiêu, Adapter tạo một request riêng cho từng mục tiêu.
- Mỗi mục tiêu được tính độc lập theo stat, hiệu quả hệ, Ability, phòng thủ và trạng thái riêng.

### DMG-21C — Cộng tỷ lệ True Damage từ Move và Ability

- Tỷ lệ `true[x]` từ Move và Ability được cộng trực tiếp.
- Ví dụ: Move `true[30]` và Ability `true[20]` tạo tổng `trueRatio = 50%`.
- Tổng tỷ lệ sau khi cộng được giới hạn tối đa 100%.
- Phần trăm còn lại là Normal Damage.
- Adapter/tầng Move-Ability phải resolve tỷ lệ cuối cùng và truyền vào Damage Core trong khoảng 0–100.

### Phạm vi chưa được quyết định

Các quyết định trên không tự giải quyết:
- Validation cho các stat khác ngoài mẫu số DEF/SDEF.
- Giới hạn multiplier âm hoặc quá lớn.
- Chi tiết state transition của từng Defense handler và event sequence theo ORD-01..ORD-07.


## DMG-22 — Validation stat và multiplier

**Trạng thái: APPROVED — 2026-12-15**

1. **Stat âm:** Không chấp nhận stat đầu vào âm; Damage Core trả lỗi validation, không tự đổi thành 0 hoặc số dương.
2. **Ngoại lệ DEF/SDEF:** Nếu DEF/SDEF được chọn làm mẫu số `D`, áp dụng quyết định DMG-21A trước: giá trị dùng trong phép tính có mức tối thiểu là 1. Không sửa stat gốc trong snapshot.
3. **Multiplier âm:** Không chấp nhận; trả lỗi validation.
4. **Multiplier lớn:** Không đặt hard cap chung trong Damage Core. Nếu một hiệu ứng cần giới hạn multiplier, giới hạn phải được khai báo trong cấu hình/validation riêng của hiệu ứng đó.
5. Giá trị không hữu hạn (NaN/Infinity) vẫn không hợp lệ và phải bị từ chối.

Quyết định này là quy tắc validation đầu vào; không thay đổi công thức Base Damage, Effect Order hoặc thứ tự xử lý Damage.
