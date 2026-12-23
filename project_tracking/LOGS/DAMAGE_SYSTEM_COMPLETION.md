# DAMAGE SYSTEM — TASK COMPLETION SUMMARY

- **Ngày chốt:** 16/12/2026
- **Trạng thái task tổng:** **OWNER-ACCEPTED / COMPLETED**
- **Repository:** `quangvt221-ux/Mimon-appscript-code`
- **Branch tích hợp:** `main`
- **PR:** [#45 — Merge migration/damage-system-core](https://github.com/quangvt221-ux/Mimon-appscript-code/pull/45)
- **Merge commit:** `3cefd5078208d95264ed70885b7b6f4e14bb9fc8`
- **Branch source:** `migration/damage-system-core`
- **Ghi chú:** Owner quyết định khép task Damage System tổng để chuyển trọng tâm sang hoàn thiện từng cơ chế chơi theo mode. Điều này không có nghĩa mọi mode đã tích hợp Damage Core hoặc gameplay QA toàn bộ đã PASS.

## 1. Phạm vi đã tổng kết

### 1.1. Damage model
- Tách Damage Type: Physical, Special, True và Fixed Damage.
- Base Damage dùng công thức Pokémon Generation V theo quyết định của Owner.
- Physical mặc định dùng ATK/DEF; Special dùng SATK/SDEF; có khả năng override theo cấu hình đã duyệt.
- Damage rounding thực hiện ở bước cuối trước HP subtraction.
- True Damage ratio từ Move `true[x]` và Ability được cộng, giới hạn tối đa 100%; True component dùng D=1 và bỏ qua Effect 1–8, vẫn nhận Effect 9.
- Fixed Damage không gọi Base Damage Function; không đồng nhất Fixed Damage với True Damage.
- Damage Core là pure calculation/orchestration; Adapter của mode chịu trách nhiệm runtime state, HP/Armor commit, event dispatch và mode-specific behavior.

### 1.2. Effect / Defense order
- Immunity/Negation preflight trước Shield.
- Shield gate chặn Damage Request trước Effect Order/Armor; Shield không bị tiêu hao theo từng hit theo thiết kế đã duyệt.
- Effect Order 1–9 và các handler phòng thủ sau Shield được điều phối theo contract.
- Defense handlers theo thứ tự đã chốt: Armor → Damage Reduction → Damage Cap → Endure/Survival → Conversion → Reflection.
- Reflect Basis theo quyết định Owner: damage sau Shield, trước Armor.
- Fixed Damage không được Reflect/Thorn tiếp; request phản sát thương cần attribution và defense của bên nhận.

### 1.3. HP trực tiếp
- `hp-N`: trừ theo tỷ lệ HP tối đa.
- `hpo-N`: trừ theo tỷ lệ HP hiện tại. Dữ liệu cũ `hpoN` vẫn được parser ghi nhận.
- Cả hai có thể kết liễu; bỏ qua Armor.
- Tự áp dụng lên bản thân xuyên Shield; áp dụng lên đơn vị khác bị Shield chặn.
- `hp+` là hồi phục, không phải Damage Request và không bị Shield chặn.

### 1.4. Damage lifecycle / batch
- ORD-04: commit trước event; thứ tự event chuẩn và Shield-block event riêng.
- ORD-05/06: nested request FIFO, không recursive; Fixed Damage chống lặp Reflect/Thorn.
- ORD-07: simultaneous batch theo snapshot; HP commit aggregate; mutual KO được phép.
- ORD-07A: shared Armor resolution một lần trên tổng damage cùng target trong batch.
- ORD-07B–07D: Arena phase boundaries, Pre-Tick DOT aggregation, KO attribution, healing/revive and flush safety.
- PERF-01: combat feedback đồng bộ trong frame; không chờ network/backend.

## 2. Code đã tích hợp vào main

Các thành phần chính được merge qua PR #45:
- `minimongame/DamageCore.js` — canonical pure Damage Core.
- `minimongame/js_damagecore.html` — browser/GAS include.
- `minimongame/Index.html` — include order.
- `minimongame/js_battle.html`, `js_status.html`, `js_action.html` — Arena adapter, hit flow, status and batch handling.
- `minimongame/Rpgengine.js`, `Rpg.js`, `Tsengine.js`, `Tsstatic.js` và các mode files — phần thay đổi liên quan theo phạm vi PR.
- Vercel API / game-mode files được cập nhật riêng trong cùng nhánh.

## 3. Trạng thái kiểm thử — không đánh đồng các lớp

| Lớp kiểm thử | Trạng thái |
|---|---|
| Source review / syntax / parser checks | Có kết quả PASS được ghi trong code map và handoff của nhánh |
| Damage Core self-test / helper tests | Có harness và kết quả được ghi theo từng mốc; số check thay đổi theo phiên bản |
| Arena Adapter source integration | Đã tích hợp source vào main |
| Arena browser gameplay | **NOT RUN / chưa có bằng chứng nghiệm thu** |
| GAS gameplay trên main sau merge | **Chờ Owner kiểm thử** |
| RPG / 1vs1 / Champion / Static / TD / Dungeon / Raid runtime parity | **Cần kiểm tra riêng theo từng TASK mode** |
| Vercel build/deploy/post-deploy smoke | Không suy ra từ GitHub merge; phải xác minh riêng |

Không dùng số test của một commit cũ làm số test hiện tại nếu chưa chạy lại tại HEAD của main.

## 4. Các việc không còn nằm trong task Damage System tổng

Chuyển sang các task hoàn thiện mode:
- Kiểm tra và tích hợp adapter đúng mode.
- Kiểm thử Damage/MoveEffect theo lifecycle và engine thực tế.
- Chuẩn hóa Shield, Armor, Reflect, Thorn, HP direct effects theo contract khi Owner duyệt.
- Cross-mode regression và sửa sai khác runtime.
- Xử lý cơ chế Critical theo issue riêng [#44](https://github.com/quangvt221-ux/Mimon-appscript-code/issues/44) — không tự coi là đã hoàn thành chỉ vì Damage Core đã merge.

## 5. Kết luận

Task Damage System tổng được Owner chấp nhận khép lại ở cấp độ nền tảng/code integration và tài liệu. Các khoảng trống runtime còn lại được chuyển thành checklist trong TASK-0017 đến TASK-0024. Không thay đổi Damage Core contract hoặc công thức nếu chưa có quyết định mới của Owner.
