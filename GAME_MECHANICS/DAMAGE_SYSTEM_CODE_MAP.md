# DAMAGE SYSTEM — CODE MAP & MIGRATION PLAN

Cập nhật: 2026-12-15  
Phạm vi khảo sát: branch `main` tại commit `4a3c6306ae629d32ea669423d76c636a3e99d870`. Branch phát triển: `migration/damage-system-core`.

## 1. Kết luận kiến trúc

Không có một hàm Damage duy nhất đang phục vụ toàn bộ game. Hiện có ba nhóm:

1. **RPG / Tactical / Tower Defense**: dùng chung lõi `rpgCalc()`, `rpgDeal_()`, `rpgAbsorb_()`, `rpgThorn_()`. TD gọi lại engine Tactical.
2. **Arena / 1vs1 (đấu trực tiếp)**: engine trận ở `js_battle.html`, dùng `calcDamage()` và `hit()`; có xử lý Shield, Armor, Thorn, Reflect riêng. `js_action.html` cung cấp xử lý ActionType/di chuyển/va chạm và gọi vào luồng đánh, không phải một Damage Core độc lập.
3. **Dungeon**: công thức và luồng đánh riêng trong `js_dungeon.html`; không gọi `rpgCalc()`. Có `pdm()`, `attack()`, `ehit()`, Armor/Summon và Thorn/Reflect riêng.

Do đó không được thay đồng loạt hàm cũ hoặc coi việc đổi `rpgCalc()` là đã chuyển toàn bộ Mode.

## 2. Bản đồ theo Mode

| Mode | Điểm tính Damage | Xử lý sau tính Damage | Ghi chú |
|---|---|---|---|
| RPG | `Rpgengine.js: rpgCalc()` | `rpgDeal_()` → `rpgAbsorb_()` → trừ HP → Ability absorb/trigger → `rpgThorn_()` | Engine server; bản trình duyệt tương ứng là `js_rpgengine.html`. |
| Tactical | `Tsengine.js: tsHit_()` gọi `rpgCalc()` | Armor → trừ HP → Ability absorb → Thorn/Reflect → Ability trigger | Dùng chung các hàm `rpg*` từ RPG Engine. |
| Tower Defense | `Tdenegine.js` dùng `tsAttack_()` và `tsHit_()` | Kế thừa pipeline Tactical/RPG | TD không có công thức Damage độc lập trong engine mô phỏng. |
| Arena | `js_battle.html: calcDamage()` | `hit()`: Shield/Mirror gate → Fixed hoặc calc → modifier → Armor → trừ HP → Effect → Thorn/Reflect → Ability trigger → KO | Engine client-side; không gọi `rpgCalc()`. |
| 1vs1 | Dùng luồng trận trực tiếp `js_battle.html`, kết hợp `js_action.html` | Cùng lõi đánh trực tiếp, có lớp ActionType/tốc độ/tầm đánh | Không thấy một Damage Core riêng ở `js_action.html`. |
| Dungeon | `js_dungeon.html: pdm()`, `attack()`, `ehit()` | Player attack và enemy attack có công thức riêng; Armor/Summon/Thorn/Reflect tự xử lý | Công thức khác RPG/Arena; không gọi `rpgCalc()`. |

## 3. Các điểm dùng chung quan trọng

### RPG / Tactical / TD
- `Rpgengine.js` là bản server; `js_rpgengine.html` là bản trình duyệt được ghi chú là bản sao cùng phần thân.
- `Tsengine.js` là engine Tactical server; `js_tsengine.html` là bản trình duyệt. Tactical gọi các hàm RPG như `rpgCalc()`, `rpgAbsorb_()`, `rpgThorn_()`.
- `Tdenegine.js` dùng lại `tsAttack_()`, `rpgCalc()`, `tsMakeUnit()`; không được sửa riêng công thức TD trước khi xác định ảnh hưởng đến Tactical.
- `js_status.html` chứa cú pháp và xử lý trạng thái dùng trong luồng client (bao gồm Shield, Armor, Thorn, Reflect, Fixed Damage, HP loss). Đây là một điểm phụ thuộc quan trọng, không chỉ là UI.
- `Ability.js` định nghĩa cú pháp Ability như `dmgout`, `dmgin`, `critdmg`, `stab`, `absorb`; engine áp dụng các kết quả này trong quá trình đánh.

### Arena / 1vs1
- `calcDamage()` có công thức độc lập, sau đó `hit()` thực hiện Damage application.
- `fix[x]` đi đường Fixed Damage riêng, không gọi `calcDamage()`; Armor vẫn được xử lý sau đó.
- Shield và Mirror chặn trước bước tính/trừ Damage.
- Thorn/Reflect hiện lấy Damage trước Armor làm cơ sở phản lại, trong khi RPG/Tactical gọi `rpgThorn_()` với lượng Damage còn lại sau Armor. Đây là khác biệt hành vi cần được Owner quyết định khi chuyển sang pipeline chung; không tự ý đồng nhất.

### Dungeon
- `pdm()` tính Damage của người chơi từ Power, chỉ số tấn công, STAB, buff và tương khắc.
- Enemy đánh người chơi bằng công thức riêng dựa trên `e.ref`, `e.dm`, phòng thủ trung bình có stage, hệ số khắc hệ, modifier và Armor.
- Shield chặn một đòn và bị tiêu thụ; Armor hấp thụ trước khi trừ HP; Thorn/Reflect phản lại dựa trên Damage sau Armor trong luồng hiện tại.
- Dungeon cần một Mode Adapter riêng; không ép dùng RPG formula nếu chưa được Owner phê duyệt.

## 4. Vercel và Apps Script

- Apps Script server engines: `Rpgengine.js`, `Tsengine.js`, `Tdenegine.js`.
- Frontend HTML engines: `js_rpgengine.html`, `js_tsengine.html`; Arena/1vs1/Dungeon nằm trong các file HTML tương ứng.
- Vercel tạo `vercel-app/src/lib/game-engines.generated.js` từ đúng ba file server engine qua `vercel-app/scripts/build-client.mjs`.
- Không sửa trực tiếp `game-engines.generated.js`; sửa nguồn engine rồi chạy build script để tái tạo.
- `vercel-app/src/lib/game-modes.ts` điều phối RPG/Tactical/TD và dùng engine generated. Backend Vercel và Apps Script có kho người chơi riêng; không được giả định sửa backend GAS sẽ tự cập nhật Vercel.
- Thay đổi frontend trong `minimongame/js_*.html` có thể ảnh hưởng cả Apps Script và bản build Vercel ở lần build/deploy tiếp theo.

## 5. Các khác biệt hiện tại phải bảo toàn trong giai đoạn đầu

1. RPG/Tactical/TD hiện dùng chung `rpgCalc()`; thay đổi ở đây có phạm vi ảnh hưởng rộng.
2. Arena/1vs1 và Dungeon có công thức, modifier và bước phòng thủ riêng.
3. Fixed Damage hiện bypass công thức thường ở các luồng đã xác minh; không được tự đổi Fixed Damage thành True Damage.
4. Armor, Shield, Mirror, Ability absorb, Thorn và Reflect đang nằm ở các tầng khác nhau tùy Mode.
5. Các nguồn Damage không phải Move (DoT, Weather, confusion self-hit, HP/KO/HPO effect, Thorn/Reflect...) không đồng nhất; phải chuyển theo Damage Source, không mặc định tất cả dùng cùng Base Damage Function.
6. RPG/Tactical/TD có server engine và browser copy; Vercel có generated copy. Mọi thay đổi cần xác định đủ các bản tương ứng trước khi hoàn tất.

## 6. Trình tự triển khai đề xuất

### Phase A — Tạo Damage Core độc lập (chưa nối vào trận)
- Định nghĩa contract cho Damage Type, Damage Source, request/result/event.
- Tạo pipeline với các hook tách biệt: Base Calculation, Effect 1–8, cộng Normal/True, Effect 9, Defense Order, HP Loss, Events/Attribution.
- Không đưa công thức Base Damage chưa được Owner chốt vào Core.
- Chưa thay thế các hàm cũ; chưa bật cho Mode nào.

### Phase B — Adapter đầu tiên: RPG
- Adapter nhận input từ luồng RPG cũ và gọi Core.
- Giữ Legacy path có thể bật lại.
- Không thay đổi các Move Effect ngoài phạm vi cần thiết.
- Sau khi Owner duyệt kết quả, mới chuyển Tactical và TD vì chúng phụ thuộc RPG Engine.

### Phase C — Arena / 1vs1
- Viết adapter cho `calcDamage()` / `hit()`.
- Đối chiếu rõ các khác biệt như raw damage trước Armor dùng cho Thorn/Reflect.
- Không thay đổi ActionType/ActionSpeed/ActionRadius.

### Phase D — Dungeon
- Adapter riêng cho công thức `pdm()` và enemy attack.
- Giữ luật riêng của Dungeon nếu chưa được Owner duyệt chuyển đổi.
- Không ép Dungeon dùng RPG formula.

### Phase E — Đồng bộ môi trường
- Đồng bộ browser copies.
- Chạy `node vercel-app/scripts/build-client.mjs` để sinh lại engine Vercel.
- Kiểm tra các entry points trong `game-modes.ts` và backend API.
- Chỉ bật Feature Flag theo từng Mode sau khi Owner nghiệm thu.


## 8. Quyết định đã được Owner chốt — Level không tác động trực tiếp vào Damage

**Trạng thái: APPROVED — 2026-12-15**

- Loại bỏ hoàn toàn hệ số Level trực tiếp khỏi Base Damage.
- Không sử dụng thành phần `(2L/5 + 2)` hoặc bất kỳ hệ số Level tương đương nào trong Damage Formula.
- Level chỉ ảnh hưởng gián tiếp thông qua các chỉ số ATK, SATK, DEF, SDEF đã được xác định theo Level.
- Không nhân thêm hệ số Level lần thứ hai trong quá trình tính Damage.
- Quyết định này áp dụng chung cho Damage Core và mọi Mode Adapter; không tự tạo ngoại lệ riêng cho RPG, Tactical, TD, Arena, 1vs1 hoặc Dungeon.
- Đây là quyết định về công thức Damage mới; chưa phải chỉ thị thay đổi ngay công thức legacy trong các Mode. Việc chuyển đổi thực hiện theo từng Phase/Adapter đã nêu ở trên.

Công thức khung sau khi loại bỏ Level:

- Physical: `BaseDamage = F(A, D)`, mặc định `A = ATK`, `D = DEF`.
- Special: `BaseDamage = F(A, D)`, mặc định `A = SATK`, `D = SDEF`.
- Move có thể override A và/hoặc D theo quy tắc DMG-02 đã duyệt; override chỉ số không tự đổi Damage Type.
- Công thức cụ thể của `F(A,D)` vẫn phải theo quyết định Base Damage riêng; không tự đưa công thức Pokémon Gen V+ vào triển khai.

Tham chiếu quyết định chi tiết: `GAME_MECHANICS/DAMAGE_SYSTEM_DECISIONS.md`.

## 9. Phạm vi chưa kết luận

- Chưa rà hết mọi đường HP loss từ tất cả Move Effect, DoT, Weather, hazard, mode rule và các hiệu ứng phụ.
- Chưa xác nhận chính xác hành vi runtime giữa Apps Script, browser và Vercel.
- Công thức Base Damage mới theo DMG-02 vẫn là nội dung cần Owner chốt trước khi triển khai vào Core.
- Các khác biệt về thứ tự Damage trước/sau Armor trong Thorn/Reflect cần được xử lý theo quyết định đã duyệt, không tự suy diễn.

