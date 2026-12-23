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

## Các quyết định Damage Core đã chốt

- Damage Type (`PHY`, `SPE`, `TRUE`) độc lập với Damage Source (`MOVE`, `DOT`, `REFLECT`, `THORN`, `RECOIL`, `WEATHER`, `MODE_RULE`...).
- Damage Mode phân biệt `NORMAL`, `FIXED`, `TRUE_ONLY`. Fixed Damage không đồng nghĩa True Damage và không được suy ra chỉ từ source.
- Base Damage dùng công thức Pokémon Gen V đã được Owner duyệt; Physical mặc định ATK/DEF, Special mặc định SATK/SDEF. Move có thể override A/D theo cấu hình đã duyệt.
- DEF/SDEF dùng làm mẫu số có giá trị tối thiểu 1. Giữ số thập phân qua pipeline; chỉ làm tròn Damage cuối cùng ngay trước khi trừ HP.
- Một Damage Request chỉ có một target. Đòn nhiều mục tiêu phải tạo request riêng cho từng mục tiêu.
- True ratio từ Move và Ability cộng trực tiếp, tối đa 100%; Normal và True component xử lý theo Effect Order đã duyệt.
- Adapter của từng Mode chịu trách nhiệm tạo request, snapshot, commit HP/state và dispatch event. Core không tự sửa state của Mode.
- Shield, Armor, Reflect, Survival, Conversion và các defense handler phải theo đúng contract/order đã duyệt; không tự tạo thứ tự mới.

## Cách đọc trạng thái

`APPROVED` là quyết định thiết kế; `IMPLEMENTED` là có đường code; `TESTED` cần bằng chứng test thực chạy. Tích hợp source không tự động chứng minh gameplay acceptance. Mỗi Mode phải được đánh giá riêng.

## Nguồn chuẩn

Đầy đủ contract, Owner decisions và các cập nhật chi tiết: `project_knowledge/09_DAMAGE_SYSTEM_CONTRACT.md`. Bản đồ code và completion evidence: `project_tracking/LOGS/DAMAGE_SYSTEM_CODE_MAP.md` và `DAMAGE_SYSTEM_COMPLETION.md`.
