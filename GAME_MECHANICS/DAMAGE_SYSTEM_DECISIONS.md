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


## DMG-23 — Shield toàn phần và quy tắc Reflect

**Trạng thái: APPROVED — 2026-12-15**

### DMG-23A — Shield là trạng thái chặn toàn bộ sát thương có thời hạn

- Cú pháp thời hạn như `Shield&5` biểu thị Shield có hiệu lực trong 5 giây.
- Trong thời gian hiệu lực, Shield chặn toàn bộ sát thương nhận vào; Damage bị chặn hoàn toàn, không có phần sát thương tràn qua.
- Shield không có Shield HP, không phải lớp hấp thụ sát thương và không bị phá bởi sát thương.
- Shield không tiêu hao sau mỗi lần chặn; chỉ kết thúc khi hết thời hạn hoặc theo cơ chế kết thúc trạng thái riêng đã được định nghĩa.
- Shield đứng trước Armor trong Defense Order. Khi Shield đang hoạt động, Damage không đi tiếp đến Armor, Damage Reduction hoặc các bước xử lý sát thương phía sau.
- Shield áp dụng với mọi nguồn sát thương, bao gồm Move Attack, Fixed Damage, True Damage, DoT, Weather, Reflect, Thorn, Recoil, Confusion tự đánh và sát thương môi trường.
- Quy tắc này cũng áp dụng với sát thương tự gây lên bản thân.
- Khi Shield chặn Damage, không áp dụng các hiệu ứng phụ phụ thuộc vào sát thương thực tế/HP Lost; không phát sinh Reflect hoặc Thorn từ Damage đã bị chặn.
- Không sử dụng `SHIELD_BROKEN` cho Shield hết thời hạn. Các sự kiện trạng thái phù hợp là `SHIELD_ACTIVATED`, `SHIELD_BLOCKED_DAMAGE` và `SHIELD_EXPIRED`.

### DMG-23B — Reflect là Fixed Damage, không thể Reflect tiếp

- Reflect tạo một Damage Request mới theo nhánh `FIXED`; Reflect không phải True Damage.
- Reflect Basis được chốt tại mốc **sau Shield và trước Armor**.
- Khi Shield đang hoạt động và chặn đòn gốc, Reflect Basis bằng 0 và không phát sinh Reflect.
- Khi Shield không hoạt động, Reflect Basis là lượng Damage đi vào Armor, trước khi Armor xử lý.
- Sát thương Reflect được tính theo tỷ lệ cấu hình trên Reflect Basis.
- Damage Request có Source = `REFLECT` là Fixed Damage; không gọi Base Damage Function.
- Fixed Damage từ Reflect không được kích hoạt Reflect lần nữa. Không tạo chuỗi Reflect lặp vô hạn.
- Request Reflect vẫn đi qua Defense của mục tiêu nhận Reflect, bao gồm Shield; nếu mục tiêu đang có Shield thì sát thương Reflect bị chặn.

### Phạm vi chưa được quyết định

- Event sequence chi tiết và thứ tự dispatch các phản ứng gameplay theo ORD-01..ORD-07 vẫn cần được Owner duyệt riêng.
- Cách biểu diễn/đếm thời gian Shield trong từng Mode (giây thực, tick hoặc clock của Mode) cần được Adapter quy đổi đúng với thời hạn tính bằng giây; không được tự đổi `&5` thành 5 lượt.


## ORD-04 đến ORD-07 — Chi tiết còn chờ Owner chốt

**Trạng thái:** Owner đã xác nhận bốn chủ đề này thuộc Processing Pipeline thống nhất, có nhánh theo từng Damage Source; tuy nhiên chi tiết thực thi chưa được chốt. Không tự dùng đề xuất của Assistant làm quyết định.

| Mã | Chủ đề đã xác nhận | Chi tiết chưa được chốt |
|---|---|---|
| ORD-04 | Damage Event Order | Thứ tự event cụ thể; HP commit trước/sau event; thời điểm phát DAMAGE_DEALT, DAMAGE_RECEIVED, HP_LOST, FAINT và phản ứng gameplay. |
| ORD-05 | Nested Damage | Request con chạy ngay hay xếp hàng; thời điểm xử lý Reflect/Thorn/Recoil so với request gốc; thứ tự xử lý nhiều request con. |
| ORD-06 | Recursion Prevention | Quy tắc chain/depth/visited guard tổng quát. Quy tắc đã chốt riêng: Fixed Damage không được Reflect tiếp. |
| ORD-07 | Simultaneous Damage | Cách xử lý nhiều Damage Request cùng thời điểm; thứ tự resolve, snapshot HP, mutual KO và commit. |

**Implementation gate:** Damage Core chỉ tạo event payload và trả nestedRequests cho Adapter; chưa tự dispatch event, chạy queue, áp recursion-depth policy hoặc quyết định simultaneous-hit order cho đến khi Owner chốt chi tiết ORD-04..ORD-07.


## DMG-24 — Implementation convention for True Damage ratio syntax

**Status:** Ratio addition and 100% cap implement the previously approved rule. The literal token forms below are the current branch implementation convention, not a separate Owner-confirmed syntax decision; they can be revised if another notation was intended.

- Move Effect: `true30` or `true[30]` adds 30 percentage points to the current hit's True ratio.
- Ability Effect: `true: +30` adds 30 percentage points to outgoing hit's True ratio.
- Move and Ability values add, with combined ratio capped at 100%.
- The True component uses D = 1, skips Effect 1–8, and still receives Effect 9. The ratio is per-hit metadata, not a persistent status.
- Arena parser/adapter source is wired; gameplay validation is pending.


## DMG-25 — Arena Fixed Damage source classification

- Burn, Blind, Poison DoT, Weather Damage and Clone Explosion: `Damage Mode = FIXED`, `DamageType = TRUE`.
- This is Fixed Damage with a TRUE classification, not `TRUE_ONLY`, not Base Damage, and not a Normal/True split. It still applies Fixed Damage Effect Order 1–9 and Defense Order.
- Reflect/Thorn: separate Fixed Damage Request inheriting PHY/SPE from the original hit. If the original hit is TRUE, keep the legacy adapter pending a separately approved mapping; do not infer a TRUE Reflect.
