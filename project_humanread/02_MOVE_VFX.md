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