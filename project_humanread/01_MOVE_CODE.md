# Move Code — Human Guide

## Phân tích một Move
1. Identity: Move key/ID và nguồn dữ liệu.
2. Syntax: grammar, token, kiểu tham số, default.
3. Preconditions: điều kiện dùng chiêu, tài nguyên, cooldown, trạng thái.
4. Targeting: caster, target, range, AoE, hướng, số mục tiêu.
5. Execution: thứ tự effect và điều kiện rẽ nhánh.
6. Result: damage/heal/status/summon/movement theo contract.
7. Presentation handoff: event/payload gửi sang VFX.
8. Lifecycle: cancel, interruption, death, timeout, reset, cleanup.
9. Tests: parser, logic, edge cases, regression và gameplay acceptance.

## Đặc tả tối thiểu
| Trường | Nội dung |
|---|---|
| Move key | Stable identity |
| Syntax | Cú pháp và ví dụ hợp lệ |
| Parameters | Kiểu, đơn vị, giới hạn, default |
| Preconditions | Điều kiện sử dụng |
| Targeting | Quy tắc chọn mục tiêu |
| Execution order | Thứ tự effect |
| Result | Kết quả gameplay |
| Mode support | Mode đã xác minh |
| VFX contract | Event, anchor, timing, payload |
| Lifecycle | Cancel/expire/cleanup |
| Tests | Evidence và acceptance |

Không nhúng công thức damage riêng nếu Damage Core có contract dùng chung. Không để VFX quyết định kết quả gameplay. Không tự suy ra mode support hoặc default chưa xác minh.