# Move VFX — Human Guide

## Các lớp VFX
- Cast/telegraph.
- Projectile/travel.
- Impact/hit.
- Area/AoE.
- Status/loop.
- End/cleanup.

Không phải Move nào cũng cần đủ các lớp.

## VFX spec
| Trường | Nội dung |
|---|---|
| VFX key | Stable asset key |
| Trigger | Gameplay event |
| Anchor | Caster/target/projectile/ground/screen |
| Coordinate space | World/screen/local |
| Direction | Facing/rotation |
| Timing | Delay/duration/frame timing |
| Layer | Draw order |
| Asset | Atlas/sprite/particle/audio |
| Motion | Path/speed/easing/scale |
| Loop | One-shot/loop/stop condition |
| Multi-target | Instance policy |
| Cleanup | Death/reset/timeout handling |
| Fallback | Missing asset behavior |
| Performance | Pool/cache/instance budget |

## Nguyên tắc
- VFX không tự quyết định hit/miss, damage hoặc status.
- Xác minh frame size, grid, pivot, facing và alpha từ asset thật.
- Không hardcode atlas coordinates nếu có registry.
- Có cleanup cho projectile, particle và loop.
- Kiểm tra multi-target, scene reset và performance.

## Các hệ thống VFX trong dữ liệu Move

- **Legacy VFX:** các trường vị trí cũ như Cast, Projectile và Hit; phù hợp cấu hình đơn giản.
- **VFX Flow:** chuỗi giai đoạn gắn với sự kiện thực của engine. `>` nối giai đoạn; `&` ghép hiệu ứng đồng thời. Các vai đã có gồm C/P/V/H/M/S/E/W.
- **VFX Timeline:** dùng `VfxMode=tl` và cấu hình trong `VfxTl`; chia thời gian cast thành 10 tick, bố trí các lớp C/P/R/T/G/L và đồng bộ mốc `Dame`/`Effect`.

Timeline hợp lệ được ưu tiên cho lượt cast đó; không mặc định Flow và Timeline chạy đồng thời. Parser hiện tại không nhận mọi ký tự được đề xuất trong tài liệu cũ. Chỉ dùng vai/lớp đã xác nhận trong parser.

## Phân biệt trình diễn và gameplay

- P là projectile gameplay khi được gắn với projectile engine; V chỉ là hình đạn ảo.
- T/H là hiệu ứng hiển thị tại mục tiêu, không tự xác định hit.
- G/L là lớp nền/trail trình diễn; không tự tạo hitbox hoặc sát thương.
- Mốc `Dame` và `Effect` là điểm đồng bộ gameplay do Timeline gọi, không phải bản thân sprite gây ra damage/status.

## Tham chiếu chuẩn

Cú pháp chi tiết, modifier, giới hạn parser và ví dụ cấu hình được duy trì tại `project_knowledge/07_MOVE_VFX_SPEC.md`. Register và tiến độ từng Move nằm trong `project_tracking/LOGS/`; trạng thái `Not Run` không được hiểu là đã gameplay-test.
