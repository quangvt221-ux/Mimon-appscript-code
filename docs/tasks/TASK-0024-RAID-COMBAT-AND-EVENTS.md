# Raid Combat Engine & Event Catalog — 200 mẫu

**DATA CATALOG — PROPOSAL_ONLY.** Owner đã cho phép đưa các file dữ liệu Event và thông số đề xuất lên `main`. Quyền này chỉ áp dụng cho tài liệu/dữ liệu tĩnh trong `docs/tasks/`; không bao gồm code, runtime, Google Sheets/Config hoặc gameplay. TASK-0025 Weather gate đã được Owner gỡ ngày 20/12/2026. RAID-01/RAID-02 đã có báo cáo và branch riêng; tài liệu/catalog này vẫn là proposal/design, không phải chấp thuận bật event, sửa Sheets/Config, merge hoặc deploy.

## Source audit
Đã đối chiếu Raid.js và Raidengine.js. Raid hiện snapshot HP/ATK/DEF, gộp ATK+SATK và DEF+SDEF rồi combat đơn giản; chưa tích hợp rõ Move, TypeChart, power/category/accuracy hoặc basic moves của Creep. Engine còn cộng EXP; triển khai phải loại bỏ EXP, chỉ Gold/Items.

## Combat contract
- Snapshot Minimon người chơi: instanceId/speciesId/name/level; scaled HP/ATK/DEF/SATK/SDEF/SPE/crit nếu source xác nhận; type(s); Move đang mang theo với ID/power/type/category/accuracy/priority/target/PP/cooldown/Effect thật. Ability/held item chỉ khi adapter xác minh hỗ trợ.
- Creep chọn từ Minimon catalog thật theo environment/type/level. Lấy species ID, type, base stats, growth, basic moves, sprite thật. Enemy snapshot = scaled stats × encounter multiplier; multiplier không ghi vào catalog. Không tự tạo ID/stat/type/Move.
- Move selection: Minimon dùng Move đang mang theo (Owner chốt); Creep dùng basic moves/learnset hợp lệ. Validate ID, PP/cooldown, target, category, Effect. Effect chưa hỗ trợ phải fallback được duyệt và log warning.
- Physical dùng ATK vs DEF; Special dùng SATK vs SDEF; True/Fixed theo contract Move thật. Ưu tiên tái sử dụng Damage Core/TypeChart/stat scaling thuần; nếu phụ thuộc mutable state mode khác, viết RaidCombatAdapter riêng.
- Đề xuất finalDamage = round(base(level, power, attack, defense) × typeMultiplier × STAB × variance × critical × approvedModifiers). Công thức base/floor/cap phải xác minh source hoặc Owner duyệt; không tự hardcode hệ số.
- Accuracy roll trước damage; miss=0. Type multiplier đọc TypeChart hiện hành; dual-type/immunity theo helper hiện hữu. Immunity=0, không ép minimum 1.
- Log Move ID, category, type, accuracy, crit, TypeEffectiveness, raw/mitigated/final damage, target.
- raidHpAfter = clamp(raidHpBefore - totalDamageTaken + healingDuringCombat, 0, raidMaxHp). HP=0 → DOWN Raid-local; toàn đội DOWN → WIPE. Không sửa HP/stats/level/XP dùng chung. Không tự hồi sinh/mất thưởng.
- creepLevel = clamp(teamLevelReference + roll(levelOffset), speciesMinLevel, speciesMaxLevel). Đề xuất teamLevelReference là average level của thành viên sống; Owner chốt average/weighted average.
- Event Log ghi template/sequence/leg/time/environment, snapshot refs, Raid HP before/after, RNG rolls, branch, enemy IDs/level/stats/moves, actions/damage/type multipliers/KO, loot delta, VFX/SFX keys, dataVersion/fallback. Cùng seed + dataVersion phải cùng log. Renderer chỉ đọc log.

## 200 mẫu
Có 80 combat (Creep đơn/đàn/tinh anh/phục kích) và 120 non-combat (nghỉ, hazard, kho báu, buff, route, mystery/sighting). Mỗi JSONL record gồm id, family/category, name, logTemplate, randomVariables (range inclusive hoặc enum), resolver, resolution, effects, vfx, constraints, status. Tất cả range/chance/multiplier là đề xuất, chưa duyệt; 200 mẫu không đồng nghĩa bật hết hoặc tự suy ra event weights.

- RAID-EVENT-CATALOG-01.jsonl: 001–050
- RAID-EVENT-CATALOG-02.jsonl: 051–100
- RAID-EVENT-CATALOG-03.jsonl: 101–150
- RAID-EVENT-CATALOG-04.jsonl: 151–200

## QA
Test Physical/Special/True/Fixed, STAB, single/dual type, immunity, accuracy, crit, mitigation, missing data; Move validation/unsupported effects; Creep eligibility/level scaling; Raid HP/wipe/no shared-state mutation; deterministic replay; 200 unique IDs/fields/ranges/resolver; simulations theo level team, win rate, HP loss, wipe rate, Gold/Item yield. Unit/preview PASS không thay gameplay GAS/Vercel.

## Owner decisions
1. Minimon dùng Move đang mang theo hay basic/learnset? Đề xuất: Minimon mang Move, Creep dùng basic moves.
2. Damage Core hay Raid adapter? Đề xuất adapter riêng nếu core phụ thuộc mutable mode state, tái sử dụng TypeChart/stat scaling.
3. STAB/crit/accuracy/immunity/armor/shield/status.
4. TeamLevelReference, target selection, DOWN/revive/wipe.
5. Combat rounds, difficulty ramp, event weights/rewards sau simulation.
6. Hazard có thể KO? Đề xuất không đến khi Owner duyệt.
7. Chốt ranges/tỷ lệ; hiện PROPOSAL_ONLY.
8. Bảo đảm số Event outbound=return khi có route/time event.

**GATE:** Không được bắt đầu code cho tới khi Owner xác nhận TASK-0025 Weather hoàn thành.
