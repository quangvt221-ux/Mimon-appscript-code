# Ability — Future Design Area

**Status: Future area. Not confirmed as an implemented production subsystem.**

## Questions to settle
- Ability gắn với Minimon, player, equipment hay mode?
- Passive, triggered, active, aura hay loại khác?
- Ability sửa stat/rule hay kích hoạt Move?
- Có tạo status/VFX không?
- Stack, priority, cooldown, charge và resource rules?
- Data nằm trong Sheet, code hay kết hợp?
- Versioning và migration?
- Mode support và multiplayer authority?
- UI/debug tools cần thiết?

## Proposed schema checklist
Đây chỉ là checklist thảo luận, chưa phải schema được duyệt: Ability key, name/description/category, trigger, preconditions, effect contract, parameters, stacking/priority, cooldown/resource, mode support, VFX/audio binding, lifecycle và tests.

## Architecture boundaries
- Không viết lại Damage Core.
- Nếu kích hoạt Move, dùng Move contract đã duyệt.
- Nếu sửa stat, xác định timing và rollback/revert.
- Không tạo production API hoặc data table trước khi Owner duyệt.

## Gate để mở triển khai
1. Owner-approved definition.
2. Entity ownership và mode scope.
3. Architecture placement.
4. Data contract và lifecycle.
5. Interaction với Move, VFX, Status và Damage Core.
6. Implementation task và acceptance criteria.