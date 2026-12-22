# Damage Core — Human Guide

## Pipeline cần điều tra
1. Request: attacker, target, source Move/effect.
2. Base value: nguồn damage và đơn vị.
3. Modifiers: buff/debuff, type, status, environment, mode.
4. Critical: điều kiện, roll, multiplier và thứ tự.
5. Mitigation: defense, armor, resistance, shield.
6. Clamp/rounding: min/max, precision, rounding.
7. Apply: HP/shield và alive/dead state.
8. Attribution: source, owner, summon/clone.
9. Events: combat log, reaction, VFX, rewards.
10. Settlement: death, overkill, simultaneous effects.

Đây là checklist điều tra, không phải khẳng định pipeline hiện tại có đúng thứ tự này.

## Contract cần xác minh
| Nhóm | Câu hỏi |
|---|---|
| Attacker/target | Entity identity và ownership? |
| Source | Move/effect/basic/environment? |
| Base damage | Lấy từ đâu? |
| Stats | Snapshot hay live? |
| Modifiers | Thứ tự và stacking? |
| Critical | Roll và multiplier? |
| Defense | Armor/resistance/shield? |
| Result | Raw/final/absorbed/overkill? |
| Attribution | Ai được ghi nhận? |
| Events | Payload và timing? |

Không tự đặt damage formula, multiplier, modifier order, armor formula, rounding, cap hoặc attribution. Nếu chưa có source/spec/Owner decision, ghi UNRESOLVED.