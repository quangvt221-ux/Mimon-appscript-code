# DAMAGE SYSTEM — CODE MAP & MIGRATION PLAN

Cập nhật: 2026-12-16  
Phạm vi ban đầu: `main` tại commit `4a3c6306ae629d32ea669423d76c636a3e99d870`. Các thay đổi Damage Core đã được merge vào `main` qua PR #45 (merge commit `3cefd5078208d95264ed70885b7b6f4e14bb9fc8`) ngày 16/12/2026. Các mô tả legacy bên dưới cần được đọc cùng `DAMAGE_SYSTEM_COMPLETION.md` và MoveEffect catalog cập nhật 16/12.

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
- Sử dụng công thức Base Damage Pokémon Gen V đã được Owner chốt; giữ số thập phân xuyên suốt và chỉ làm tròn Damage cuối cùng trước khi trừ HP.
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

**Owner priority override (2026-12-16):** triển khai Arena trước theo chỉ đạo Owner; không bắt đầu RPG/Tactical/TD trước khi Arena đạt tiêu chí nghiệm thu.

### Phase E — Đồng bộ môi trường
- Đồng bộ browser copies.
- Chạy `node vercel-app/scripts/build-client.mjs` để sinh lại engine Vercel.
- Kiểm tra các entry points trong `game-modes.ts` và backend API.
- Chỉ bật Feature Flag theo từng Mode sau khi Owner nghiệm thu.


## 8. Quyết định đã được Owner chốt — Base Damage theo Pokémon Gen V

**Trạng thái: APPROVED — 2026-12-15**

Owner đã chốt sử dụng công thức Base Damage theo Pokémon Generation V:

`BaseDamage = (((2L/5 + 2) × Power × A/D) / 50) + 2`

Trong đó:
- `L`: Level của bên tấn công.
- `Power`: Power của Move.
- `A`: chỉ số tấn công được chọn; mặc định Physical dùng ATK, Special dùng SATK.
- `D`: chỉ số phòng thủ được chọn; mặc định Physical dùng DEF, Special dùng SDEF.

Quy tắc áp dụng:
- Level tham gia trực tiếp thông qua thành phần `(2L/5 + 2)`, đúng theo công thức Pokémon Gen V.
- Physical mặc định dùng cặp ATK/DEF; Special mặc định dùng SATK/SDEF.
- Move có thể override A và/hoặc D theo quy tắc DMG-02; override chỉ số không tự đổi Damage Type.
- Giữ số thập phân trong toàn bộ quá trình tính toán; chỉ làm tròn Damage cuối cùng ngay trước khi trừ HP.
- Power đã được tính trong Base Damage; không nhân Power lần thứ hai ở Move Modifier.
- Không thay công thức bằng `Power × A/D` và không tự ý bỏ thành phần Level hoặc hằng số `+2`.
- True Damage tiếp tục đi theo nhánh tính riêng đã được Owner duyệt; không tự động áp dụng toàn bộ công thức Normal Damage cho nhánh True.

Quyết định này thay thế hoàn toàn quyết định trước đó về việc loại bỏ Level khỏi Base Damage.

## 9. Phạm vi chưa kết luận

- Chưa rà hết mọi đường HP loss từ tất cả Move Effect, DoT, Weather, hazard, mode rule và các hiệu ứng phụ.
- Chưa xác nhận chính xác hành vi runtime giữa Apps Script, browser và Vercel.
- Công thức Base Damage Pokémon Gen V đã được Owner phê duyệt về mặt thiết kế; chưa triển khai vào Damage Core hoặc các Mode Adapter.
- Các khác biệt về thứ tự Damage trước/sau Armor trong Thorn/Reflect cần được xử lý theo quyết định đã duyệt, không tự suy diễn.


## 10. Audit Move Effect — Shield và Reflect (2026-12-15)

Phạm vi rà soát: các luồng Shield/Reflect trong `js_status.html`, `js_battle.html`, `js_rpgengine.html`, `Rpgengine.js` và `js_dungeon.html` trên branch phát triển. Đây là ghi nhận code hiện tại, không phải xác nhận runtime đã được chuẩn hóa.

### Kết quả theo Mode

| Mode / file | Hành vi Shield được tìm thấy | Sai khác so với quyết định mới |
|---|---|---|
| Arena / 1vs1 — `js_battle.html` | Kiểm tra `shieldT` trước khi áp dụng Damage ở đường đánh chính; có chặn đòn khi Shield còn thời gian. | Một số nguồn trừ HP trực tiếp ở các lớp khác không đi qua cùng một gate Shield. Cần kiểm kê đầy đủ trước khi chuyển sang Core. |
| Shared status — `js_status.html` | Có các đường kiểm tra `shieldT`; có đường status/fx chặn hostile effect, đồng thời có ngoại lệ riêng cho `drain`/`recoil`. | Ngoại lệ hiện tại không còn phù hợp với quyết định Shield chặn cả sát thương tự gây; cần phân biệt Damage với các hiệu ứng không phải Damage khi migrate. |
| RPG — `js_rpgengine.html` / `Rpgengine.js` | `rpgDeal_` có gate `d.s.shield > 0` và trả về event shield trước khi trừ HP. | Shield được xử lý theo state/turn hiện có; cần xác minh bộ đếm thời gian và parser Move Effect để bảo đảm `Shield&5` là 5 giây, không phải 5 lượt. |
| Tactical / TD — `Tsengine.js`, `Tdenegine.js` | Dùng chung một phần pipeline RPG/Tactical. | Cần rà soát clock/tick riêng của Mode và các nguồn HP loss không đi qua hit handler. |
| Dungeon — `js_dungeon.html` | `ehit()` xóa `P.status.shield` ngay khi chặn một đòn; các nguồn môi trường có đường trừ HP riêng. | Hiện là one-hit shield, không phải Shield có thời hạn; cần thay đổi khi triển khai Adapter. |

### Reflect audit

- Arena: nhánh đánh ghi nhận `rawDmg` trước Armor và dùng làm cơ sở Reflect; phù hợp với quyết định Reflect Basis trước Armor.
- RPG/Tactical: đường `rpgDeal_` xử lý Armor trước khi gọi `rpgThorn_`; Reflect hiện có nguy cơ lấy lượng sau Armor, không phù hợp quyết định mới.
- Dungeon: `ehit()` tính Reflect từ biến `dm` sau Armor; khác quyết định mới.
- Các đường Reflect legacy cần được phân loại rõ Fixed Damage và thêm guard để Fixed Damage/Reflect không thể Reflect tiếp.

### Danh sách vị trí cần chuẩn hóa khi triển khai

1. Move Effect parser và state application cho `Shield&seconds`: thống nhất đơn vị giây và thời điểm hết hạn trên từng Mode.
2. Arena/1vs1: giữ gate Shield ở trước mọi bước tính/trừ Damage; rà các đường Fixed, DoT/status, môi trường và HP loss trực tiếp.
3. RPG: thay cách tính thời hạn theo lượt bằng thời hạn quy đổi từ giây; đồng bộ `Rpgengine.js` và `js_rpgengine.html`.
4. Tactical/TD: rà clock/tick và các đường Damage kế thừa RPG/Tactical; bảo đảm không bỏ sót Damage Source.
5. Dungeon: bỏ hành vi tiêu thụ Shield sau một đòn; dùng trạng thái hết hạn theo thời gian; rà cả enemy hit và environmental damage.
6. Reflect: chụp Reflect Basis sau Shield/trước Armor ở mọi Mode; tạo Fixed Damage Request; không Reflect Fixed Damage hoặc Reflect Request.
7. Event: thay event semantics Shield Broken bằng Activated/Blocked/Expired; chỉ dispatch hiệu ứng phụ khi thỏa điều kiện đã duyệt.

### Trạng thái

- Đây là code audit và migration checklist.
- Chưa sửa Runtime Code, Move Effect parser hoặc bất kỳ engine nào.
- Chưa chạy baseline runtime tests.
- Chưa merge vào `main` và chưa deploy.


## 11. Bắt đầu triển khai Damage Core — Foundation 0.8.0

**Branch:** `migration/damage-system-core`  
**Source mới:** `minimongame/DamageCore.js`

Đã tạo các helper thuần, chưa gắn vào engine Mode:

1. `damageCoreShieldGate()` — kiểm tra Shield cho mọi Damage Request; Shield active trả BLOCKED, HP Lost = 0, bỏ qua Armor và trigger sát thương.
2. `damageCoreGetReflectBasis()` — lấy Reflect Basis sau Shield/trước Armor; Shield-blocked trả 0.
3. `damageCoreCanReflect()` — không cho Fixed Damage, Reflect Request hoặc self-target request kích hoạt Reflect.
4. `damageCoreBuildReflectIntent()` — tạo intent Fixed Damage riêng, không trừ HP trực tiếp; yêu cầu Adapter tiếp tục gửi qua Defense của target nhận.
5. `damageCoreCalculateBaseDamage()` — tính Base Damage Gen V, giữ số thập phân và chuẩn hóa DEF/SDEF làm mẫu số tối thiểu 1.
6. `damageCoreBuildBaseComponents()` — tách Normal/True component; True component dùng D = 1.
7. `damageCoreValidateRequest()` — kiểm tra cấu trúc request và các trường bắt buộc.
8. `damageCoreCalculateRequest()` — validate → Shield preflight → Base/Fixed calculation → Effect Order; trả intermediate result trước Defense/HP commit.
9. `damageCoreApplyDefenseOrder()` — chạy handler sau Shield theo Armor → Reduction → Cap → Endure → Conversion → Reflection; không commit HP hoặc dispatch nested request.
10. `damageCoreBuildEvent()` — tạo một event payload; sequence do Adapter cung cấp, không tự quyết định Event Order.
11. `damageCoreProcessRequest()` — điều phối toàn bộ tính toán, Defense handlers và HP accounting; không commit HP/event.
12. `damageCoreSelfTest()` — smoke checks cho helper; chỉ chạy khi gọi tường minh.

### Giới hạn hiện tại

- Chưa nối foundation vào RPG/Tactical/TD/Arena/1vs1/Dungeon.
- Chưa sửa Move Effect parser. Arena đã có các thay đổi riêng cho `hp-`/`hpo-`; các đường HP loss khác vẫn cần được phân loại theo contract.
- Reflect intent chưa tự hoàn thiện DamageType; mapping cần được chốt/đưa vào Adapter, đặc biệt khi đòn gốc có DamageType TRUE. Không gán Reflect thành True Damage.
- Trước khi bổ sung Base Damage, bản foundation 0.1.0 đã có 9/9 helper checks PASS. Phiên bản hiện tại mở rộng bộ test trong source lên 26 checks; chưa chạy lại sau thay đổi. Không coi đây là gameplay/runtime test.
- Chưa chạy baseline runtime tests; chưa tuyên bố gameplay đã hoạt động theo contract mới.
- Chưa merge vào `main`, chưa deploy.


## 12. Arena / 1vs1 — Runtime slice Shield & Reflect (2026-12-16)

**Trạng thái:** Đã sửa source trên branch `migration/damage-system-core`; đây là migration từng phần, chưa phải toàn bộ Damage Core Adapter.

### Source đã thay đổi

- `minimongame/js_battle.html`
  - Thêm `arenaShieldGate(target)` làm gate Shield cho Damage application.
  - Thêm `arenaApplyFixedDamage(owner, target, amount, source, opts)`: áp Shield trước Armor, sau đó mới trừ HP; hỗ trợ attribution cơ bản và tùy chọn không gây chết cho Recoil.
  - Đường `hit()` dùng Shield gate chung cho cả self-target request.
  - Confusion self-hit chuyển qua Fixed Damage helper.
  - Thorn/Reflect chuyển sang một lần áp Fixed Damage riêng; Reflect Basis vẫn là `rawDmg` trước Armor. Fixed Damage không kích hoạt Thorn/Reflect; Reflect được áp như Fixed Damage riêng, không gọi lại handler phản sát thương nên không tạo vòng đệ quy; Shield của người nhận Reflect được kiểm tra.

- `minimongame/js_status.html`
  - Recoil chuyển qua Fixed Damage helper; Shield có thể chặn sát thương tự gây.
  - Burn, Poison, Blind/Root DoT và Weather damage chuyển qua helper, do đó đi qua Shield trước Armor.
  - Clone explosion chuyển qua helper để Shield của mục tiêu chặn được sát thương nổ.

### Kiểm tra đã thực hiện

- Static source checks: **10/10 PASS** cho sự hiện diện của các điểm nối đã nêu.
- Không chạy browser/gameplay runtime test; không chạy baseline runtime test.
- Chưa xác minh bằng trận Arena thực tế các tương tác về hiệu ứng, attribution, UI combat log hoặc VFX.
- Không coi mọi phép ghi HP là Damage Request: `hp-`/`hpo-` đã được triển khai như HP trực tiếp theo quyết định Owner; heal, HP cost và các nhánh KO cũng có phép ghi HP riêng. Cần tiếp tục phân loại và rà soát từng đường.
- Đây chưa phải việc nối toàn bộ `DamageCore.js` foundation vào Arena; helper Arena hiện là adapter chuyển tiếp cục bộ.
- Chưa merge vào `main`; chưa deploy.

### Việc còn lại trước khi nghiệm thu Arena

1. Rà soát mọi phép ghi `hp` còn lại trong Arena/status code và phân loại Damage Request hay HP cost.
2. Xác minh Shield timer, các nguồn Damage phụ và thứ tự Armor trong browser runtime.
3. Bổ sung kiểm thử tình huống: Shield chặn đòn thường, Fixed, Confusion, Recoil, DoT, Weather, Clone explosion và Reflect; Reflect Basis trước Armor; Reflect bị Shield của người nhận chặn; không phản đệ quy.
4. Đồng bộ các bản build/browser/Vercel liên quan sau khi Arena được nghiệm thu.


## 13. Arena — hp-/hpo- direct HP effects

Owner-confirmed semantics implemented in `minimongame/js_status.html` on this branch:
- `hp-N`: subtract N% of MaxHP; lethal.
- `hpo-N`: subtract N% of current HP; lethal. Legacy `hpoN` syntax remains accepted.
- Both bypass Armor. When applied to the caster itself, they bypass that unit's Shield. When applied to any other unit (enemy or ally), active Shield blocks them.
- These are direct HP effects, not ordinary Damage Requests; they do not pass through the Armor pipeline.

Static source review only. Gameplay/browser test has not been run. RPG, TD, Dungeon and Vercel paths remain unaudited/unmodified for this rule.


## 14. Damage Core 0.7.0 — End-to-end pure Damage Request pipeline (2026-12-16)

Source: `minimongame/DamageCore.js`.

- Added `damageCoreCalculateBaseDamage(input)` using the approved Pokémon Gen V formula: `(((2L/5+2) × Power × A/D) / 50) + 2`.
- Rejects non-finite values and negative Level/Power/Attack. DEF/SDEF is the explicit exception: values below 1, including negative values, are normalized to D = 1 for calculation only; the input snapshot is not mutated.
- Added `damageCoreBuildBaseComponents(input, trueRatio)`: Normal component uses selected D; True component is calculated separately with D = 1; both retain decimals.
- These helpers do not yet apply Effect Order 1–9, Defense Order, HP subtraction, or Mode-specific state transitions.
- Self-test source expanded from 9 to 26 checks; the expanded suite has not yet been executed. No gameplay/runtime test.
- DamageCore remains unconnected to Arena/RPG/Tactical/TD/Dungeon runtime. No merge/deploy.


## 15. ORD-04..ORD-07 — initial implementation gate (SUPERSEDED)

Nội dung gate này phản ánh trạng thái trước khi Owner phê duyệt chi tiết ORD-04..ORD-07 ngày 2026-12-16. Được thay thế bởi helper implementation và evidence tại mục 17.


## 16. Damage Core browser include (2026-12-16)

- Added `minimongame/js_damagecore.html`, a script-wrapped copy of canonical `minimongame/DamageCore.js`.
- Added `include('js_damagecore')` to `minimongame/Index.html` before `js_status.html` and `js_battle.html` so functions are available to the browser runtime.
- Added `tests/DamageCore.selftest.cjs` to compare the browser include against the canonical source and run the 40-check suite against both copies.
- The Node harness has not been invoked as a Node process; however, the embedded `damageCoreSelfTest()` was directly executed against both copies and passed 40/40. Arena Adapter calls Damage Core for main Move hits and typed secondary Fixed Damage; no browser gameplay/runtime test, generated Vercel build, merge or deployment.


## 17. Arena Damage Core — initial Move-hit integration (2026-12-16)

- `js_battle.html` `calcDamage()` now builds a one-target Damage Request and calls `damageCoreProcessRequest()` for normal Move damage and Move `fix[x]` Fixed Damage.
- Arena's Armor handler is pure; the adapter commits returned Armor state and HP After.
- Shield preflight uses `damageCoreShieldGate()`; Ability Absorb is passed as Immunity/Negation before Shield.
- Effect mapping: type effectiveness→1, STAB→2, Critical→3, Random→4, Weather (including weather power modifier)→5, Ability→6, Item→7, Dame/Hurt + dby→8, Action/AoE/Double→9.
- Move `true30`/`true[30]` parser and Ability `true: +30` parser are wired; combined ratio capped at 100%.
- `DamageCore.js` is available through `js_damagecore.html` in browser source. This is source integration only; no browser/gameplay runtime test.
- Arena secondary Fixed Damage adapter still uses legacy `arenaApplyFixedDamage()`; Reflect/Thorn/Recoil/DoT/Weather/Confusion/Clone are not yet routed through DamageCore.
- No merge to main, no generated Vercel build, no deployment.


## 18. Arena typed secondary Fixed Damage (2026-12-16)

- `arenaApplyFixedDamage()` uses Damage Core for requests that include `opts.damageType`; fixed amount remains decimal until Core finalization.
- Confusion self-hit supplies PHY/SPE from the Move/Tackle category and uses source GAME_MECHANIC.
- Recoil supplies PHY/SPE from the originating Move and uses source RECOIL. Non-lethal recoil is clamped by the ENDURE_SURVIVAL handler after Armor.
- Reflect/Thorn use Damage Core when the original hit is PHY/SPE; if original hit is TRUE, they remain legacy pending a separate mapping rule. Reflect amount remains pre-Armor basis.
- Burn/Blind/Poison DoT, Weather, Clone explosion and storm-ring Environment are typed Fixed Damage requests through Damage Core.
- HP direct `hp-`/`hpo-` rules remain separate.


## 19. Source-level verification (2026-12-16)

- Damage Core self-test: canonical source 40/40 PASS; browser include 40/40 PASS; copies match exactly.
- Syntax parse PASS for `js_battle.html`, `js_status.html`, `js_core.html`, `js_damagecore.html`.
- Parser spot checks PASS: `true30`, `true[30]?rain`, Ability `true: +30`.
- No browser gameplay/runtime test. The Arena integration remains source-level only.


## 20. Arena secondary Fixed Damage — source mapping update (2026-12-16)

- Burn, Blind and Poison DoT now pass `damageType:'TRUE'` with FIXED mode into `arenaApplyFixedDamage()` and Damage Core.
- Weather Damage and Clone Explosion also pass `damageType:'TRUE'` as FIXED requests.
- Reflect/Thorn inherit `r.damageType` when the original hit is PHY/SPE and are routed through Damage Core. If original type is TRUE, `damageType` is intentionally null and the old adapter remains in use pending a separate mapping rule.
- Confusion and Recoil continue to use originating Move category PHY/SPE.
- All typed requests use Shield and Armor through Damage Core; fixed amount is not treated as Base Damage or TRUE_ONLY.
- No browser gameplay/runtime test yet.

- Arena shrinking-storm hazard in `js_action.html` no longer subtracts HP directly; it calls `arenaApplyFixedDamage()` as FIXED/TRUE with source MODE_RULE, so Shield and Armor are applied.


## 21. Arena adapter harness and direct HP-loss audit (2026-12-16)

- Isolated execution of the actual `arenaApplyFixedDamage()` adapter against Damage Core verified: Burn/DoT with Armor 20 and amount 30 leaves HP loss 10 and Armor 0; Weather with active Shield leaves HP/Armor unchanged; Clone Explosion amount 10 against Armor 15 consumes 10 Armor and leaves HP unchanged; PHY Reflect applies as a Fixed Damage request; Environment amount 1 reduces HP by 1.
- This is an isolated adapter harness with mocked presentation/runtime functions, not browser gameplay validation.
- Arena direct HP-loss audit across `js_battle.html`, `js_status.html`, `js_action.html`, `js_core.html`, `js_movefx.html`, `js_fx.html`, `js_events.html`, `js_simfx.html`: remaining direct damage subtraction is the Owner-defined `hp-`/`hpo-` Move Effect behavior. Other HP assignments found are initialization, healing, state sync, or KO/commit handling.
- The storm-ring environmental damage direct subtraction was migrated to `arenaApplyFixedDamage()`; no remaining direct storm-ring HP loss.

## 17. ORD-04..ORD-07 — Processing helpers (2026-12-16)

**Branch:** `migration/damage-system-core`  
**Damage Core:** `minimongame/DamageCore.js` v0.9.0  
**Browser include:** `minimongame/js_damagecore.html`

### Implemented in the pure Damage Core layer

- `damageCoreBuildRequestEvents()`: builds the approved event sequence after the Adapter has committed HP/Defense state. Shield-blocked damage is a separate `SHIELD_BLOCKED_DAMAGE` branch.
- `damageCoreRunQueue()`: processes parent request, calls its event callback, then appends nested requests FIFO. It uses iterative queue processing, not recursive calls.
- `damageCoreResolveBatch()`: normalizes target HP (and attacker HP where a tick snapshot exists) from the supplied tick-start snapshot, processes every launched request, aggregates HP loss by target, and returns one HP commit record per target.
- Fixed Damage parent requests are rejected if they attempt to enqueue another Reflect/Thorn request. Duplicate request IDs are rejected.

### Important adapter contract

- For simultaneous hits, call batch resolution first; commit the returned per-target HP values; then dispatch each parent request's events in batch order. Append nested requests to the FIFO queue only after the parent event callback has completed.
- The pure helpers do not mutate Arena units, dispatch browser events, or own the Arena tick.
- A nested source other than Fixed Damage must define its own anti-loop rule before integration.
- The queue has no arbitrary depth cap. Duplicate request-ID detection is not a substitute for a source-specific anti-loop rule if a source can continually create new IDs.

### Evidence

- Damage Core self-test: **46/46 PASS** after the ORD helper additions.
- This is a source-level pure-helper test executed against the fetched branch source. It is not an Arena integration test, browser test, actual gameplay test, cross-mode regression, GAS build test, Vercel build test or deployment test.
- Arena adapter has not yet been changed to use the new batch/event/queue orchestration. ORD-04..ORD-07 are implemented as Core primitives and documented contracts; runtime integration remains the next task.

## 18. Arena runtime integration discovery for ORD (2026-12-16)

Source inspected on `migration/damage-system-core`:

- `minimongame/js_battle.html:calcDamage()` calls `damageCoreProcessRequest()` for the primary hit and returns the result to `hit()`.
- `arenaApplyFixedDamage()` calls `damageCoreProcessRequest()` for typed Fixed Damage.
- `hit()` commits Armor/HP immediately, applies hit effects, then calls Reflect/Thorn synchronously through `arenaApplyFixedDamage()`.
- `update(dt)` processes `playerAI()` and `creepAI()` sequentially, processes projectile impacts by calling `hit()`, then runs delayed callbacks from `B.later`. The order is not currently a tick-start Damage Request batch.
- No generic `dispatchEvent` / `CustomEvent` / Damage Event bus or existing `DAMAGE_DEALT` / `HP_LOST` consumer was found in `js_battle.html`, `js_action.html` or `js_events.html`. Existing Ability/status callbacks are feature-specific, not a generic Damage Event dispatcher.

### Consequence / next integration work

1. ORD-04 requires an Arena event consumer/dispatcher contract. The Core can now build ordered payloads, but there is no existing generic event bus to connect to.
2. ORD-05/06 requires moving synchronous Reflect/Thorn execution into a FIFO post-parent queue while preserving existing attribution, effects and KO behavior.
3. ORD-07 cannot be satisfied by wrapping the current `hit()` call: Arena currently resolves hits during sequential AI/projectile/delayed-callback processing. A tick-phase refactor must collect launched Damage Requests, calculate against tick-start snapshots, commit target HP/Defense State after the batch, then dispatch events and process nested requests.
4. Multiple same-tick hits can each return a `nextState` based on the same Defense snapshot. The Owner-approved rule defines HP aggregation, but a generic merge rule for simultaneous Defense State changes (for example multiple hits consuming the same Armor pool) is not yet specified. Do not silently invent one.

**Status:** Core primitives and documentation are implemented; Arena runtime ORD integration is **NOT RUN / NOT IMPLEMENTED**. This is a discovery finding, not a gameplay test.

## 19. ORD-07A / PERF-01 — shared Armor and immediate feedback

- Owner selected option A: aggregate all same-tick pre-Armor damage by target and run Armor handler once per target.
- Added `damageCoreApplyBatchArmor()` to `DamageCore.js`; it calculates shared Armor absorption and proportionally allocates post-Armor damage to individual requests so each hit retains its own attribution and damage-number value.
- Added two self-tests: one Armor handler call per target; proportional allocation and conserved aggregate post-Armor damage.
- `damageCoreResolveBatch()` now also apportions the capped, actually committed HP loss (`committedHpLost`) proportionally across requests and exposes per-request batch HP boundaries plus the single batch-faint attribution. This prevents event/feedback adapters from summing uncapped per-hit HP loss beyond the target's tick-start HP.
- Added `damageCoreProcessBatch()` to compose tick-start HP normalization, Shield/Immunity preflight, per-request calculation, one shared Armor pass per target, per-hit finalization, and capped aggregate HP commits. It returns the original normalized request with each result, per-target HP commits, and per-target next Armor states; per-request `hpLost`/`hpBefore`/`hpAfter` are rewritten to the committed batch allocation so ORD-04 event building reports actual HP loss and attributes FAINT only to the request that crosses HP to zero. It does not mutate Arena units or dispatch events.
- Added two ORD-07 tests for capped HP-loss attribution and unequal proportional contributions.
- Owner also requires immediate combat feedback. Runtime design: synchronous local calculation/commit in the current combat update; presentation events are queued immediately after commit; existing renderer draws once in its next frame. No backend round-trip and no artificial delay to collect a batch.
- **Not yet integrated into Arena runtime.** `calcDamage()` currently applies Armor independently per hit and `hit()` commits immediately. A tick-phase refactor must collect launched hits before using the shared Armor helper.
- Test evidence at this revision: executed `damageCoreSelfTest()` directly against the fetched canonical `DamageCore.js` and the script body extracted from `js_damagecore.html`: **53/53 PASS on each copy**. Verified the browser include body matches the canonical source exactly after trimming. `tests/DamageCore.selftest.cjs` now expects 53 checks, but the Node harness was not run as a Node process. This is pure-helper execution only; Arena browser timing/gameplay validation remains pending.


## 22. Arena hit pipeline extraction (2026-12-16)

**Branch:** `migration/damage-system-core`  
**Implementation commits:** `da24ef022f3de158fa77ac0ce6d04db9a07017c2`, `5179739790f109b9c53dfa9b9b72d7e982687739`

- Refactored the Arena `hit()` entry point into a synchronous wrapper that calls `hitPrepare()` followed by `hitApplyOutcome()`.
- `hitPrepare()` retains the existing pre-damage gates and timing: weather filtering, VFX-flow hit signal, direct-action block, target/liveness/hidden checks, Ability Absorb and Shield gate, Accuracy, Confusion self-hit, move/behind delayed movement, delayed `after` effects, status-only effects, Mirror, `pre` effects, and hit calculation context creation.
- `hitApplyOutcome()` now delegates to `hitResolveDamage()` and then `hitCommitOutcome()`. The latter retains the current per-hit state/presentation/effect sequence.
- `hitResolveDamage()` still calls the existing `calcDamage()`, which uses `damageCoreProcessRequest()` and per-hit Armor. It is **not** batch resolution yet.
- Current function locations in `minimongame/js_battle.html`: `function hit(a,d,power,type,fx,isTackle,acc,mv,fl){` line 510, `function hitPrepare(a,d,power,type,fx,isTackle,acc,mv,fl){` line 517, `function hitApplyOutcome(ctx){` line 570, `function hitResolveDamage(ctx){` line 576, `function hitCommitOutcome(ctx,r){` line 584.
- Static syntax check of the extracted function declarations: **PASS**. This is not an Arena runtime, browser, gameplay, or regression test.
- **Behavioral status:** intended as a structure-only refactor with immediate execution preserved. Runtime parity remains **UNVERIFIED** until Arena tests compare the affected hit paths.
- **Batch integration status:** NOT IMPLEMENTED. No tick boundary, batch collection, shared Armor runtime call, Event dispatcher, or FIFO nested Damage integration was enabled by these commits.


## 23. Arena Damage Request preparation extraction (2026-12-16)

**Branch:** `migration/damage-system-core`  
**Commit:** `49e9126269a3ffc9457e56d2aeb9689ef59fae1e`

- Added `calcDamageRequest()` to build the canonical MOVE Damage Request, resolved preflight flags, Armor snapshot, and calculation metadata without calling `damageCoreProcessRequest()`.
- `calcDamage()` now remains the compatibility/immediate adapter: it calls `calcDamageRequest()`, then invokes the existing `damageCoreProcessRequest()` with the per-hit Armor handler, and maps the result to the legacy `calcDamage()` result shape. Existing callers therefore remain synchronous and keep the previous result fields.
- This creates the request-preparation seam needed for a later Arena batch adapter. It does **not** enable batching; current hits still resolve Armor and HP independently.
- Current function locations in `minimongame/js_battle.html`: `function calcDamageRequest(a,d,power,type,isTackle,critB,cat,tags,fx,weatherPowPct,actionMul,targetMul,dbyPct,fixedAmount){` line 364, `function calcDamage(a,d,power,type,isTackle,critB,cat,tags,fx,weatherPowPct,actionMul,targetMul,dbyPct,fixedAmount){` line 407, `function hit(a,d,power,type,fx,isTackle,acc,mv,fl){` line 517, `function hitPrepare(a,d,power,type,fx,isTackle,acc,mv,fl){` line 524, `function hitApplyOutcome(ctx){` line 577, `function hitResolveDamage(ctx){` line 583, `function hitCommitOutcome(ctx,r){` line 591.
- Validation: Damage Core self-test executed directly in the V8 tool runtime: **53/53 PASS**. Extracted `calcDamageRequest()`/`calcDamage()` functions passed syntax and a mocked adapter check confirming request shape and legacy result mapping. Full Arena/browser gameplay and Node harness remain **NOT RUN**.


## 24. Prepared Hit Request seam and tick-order constraints (2026-12-16)

**Branch:** `migration/damage-system-core`  
**Commit:** `22f9188c8df742b34e31ef85d7ca3815de906ff1`

- `hitApplyOutcome(ctx, resolvedResult)` can now receive an externally resolved result; when omitted, it preserves the immediate legacy path by calling `hitResolveDamage(ctx)`.
- `hitBuildDamageRequest(ctx)` converts the prepared hit context into the canonical MOVE request and returns its Defense/Armor snapshots and metadata without resolving or committing Damage.
- `hitResolveDamage(ctx)` uses `hitBuildDamageRequest()` plus `calcDamagePreparedRequest()`; this keeps the immediate path and creates the same prepared-request path for a future batch adapter.
- `calcDamagePreparedRequest()` is the compatibility resolver for one prepared request. `calcDamage()` continues to expose the old call signature and result shape.
- Validation after this step: full `js_battle.html` JavaScript syntax **PASS**; canonical Damage Core **53/53 PASS**; browser include synchronized and **53/53 PASS**; mocked prepared-hit request and immediate result mapping **PASS**. Browser gameplay and the Node test harness remain **NOT RUN**.

### Tick-order constraint discovered

- Arena `update(dt)` runs `playerAI()`, then `creepAI()`, then projectile impacts, then due `B.later` callbacks.
- Both `playerAI()` and `creepAI()` call `tick()` before their action. `tick()` calls `statusTick()`, which can apply Burn/Blind/Poison Fixed Damage immediately and can stop later status processing when HP reaches zero.
- Therefore, simply deferring every `hit()` commit until the end of `update(dt)` would let later units' status ticks observe stale HP and could change which DOTs/actions execute. This must be resolved in the Arena batch boundary design; do not enable queueing until this ordering is explicitly handled.
- `js_action.html` has a separate action-mode update loop but shares `hit()`. Keep that runtime on the immediate compatibility path unless its own batch behavior is separately approved and tested.

Current source locations: `function calcDamageRequest(a,d,power,type,isTackle,critB,cat,tags,fx,weatherPowPct,actionMul,targetMul,dbyPct,fixedAmount){` line 364, `function calcDamage(a,d,power,type,isTackle,critB,cat,tags,fx,weatherPowPct,actionMul,targetMul,dbyPct,fixedAmount){` line 407, `function calcDamagePreparedRequest(prepared,d){` line 412, `function hit(a,d,power,type,fx,isTackle,acc,mv,fl){` line 521, `function hitPrepare(a,d,power,type,fx,isTackle,acc,mv,fl){` line 528, `function hitApplyOutcome(ctx,resolvedResult){` line 581, `function hitBuildDamageRequest(ctx){` line 587, `function hitResolveDamage(ctx){` line 594, `function hitCommitOutcome(ctx,r){` line 598, `function tick(u,dt){` line 700, `function update(dt){` line 888.


## 25. Arena batch adapter and aggregate rounding correction (2026-12-16)

**Branch:** `migration/damage-system-core`  
**Core commits:** `2f08fc6407e601e1d2e46fd051abbb5522fdae7f`, `a19537248d72ddb20ba758af59dfb9644f2b13fb`  
**Browser include sync:** `ed4de8f58856d7587b224f6cc3907155883b2b09`, `cd2f4b111e9568b2712f3ed9f4375a9ac4b57dba`  
**Test runner:** `4bc144bf8f92435da6e02fa154957b6a2eaf0289`  
**Contract:** `56aeb13db569260ab6974dd9b96ef6c71b7b2bda`

- Added `arenaResolvePreparedHitBatch(preparedHits, snapshotsById)`: builds requests from prepared Arena hit contexts, validates common per-target Armor snapshots, invokes `damageCoreProcessBatch()`, and maps the results back to the legacy hit result shape. It returns a commit plan and per-hit results; it does not mutate units, dispatch effects, or run from `update(dt)` yet.
- Found and fixed a rounding-conservation issue: two requests each allocated 12.5 post-Armor Damage could previously be rounded independently to 13 + 13 = 26, although the shared post-Armor total was 25.
- `damageCoreProcessBatch()` now rounds the aggregate post-Armor total once and allocates integer per-hit final Damage using largest remainder; ties preserve request order. The contract documents this rule.
- Added a fractional shared-Armor regression test. The test confirms pre-Armor total 40, Armor absorption 15, post-Armor aggregate 25, per-hit final Damage 13 + 12, and committed HP loss 25.
- Damage Core self-test now reports **54/54 PASS** for both canonical source and browser include. Browser include is byte-for-byte synchronized. Full `js_battle.html` syntax **PASS**. Isolated Arena batch adapter test: **PASS**; Armor handler invoked once for one target; runtime units remain unchanged by the adapter.
- **Not integrated:** no batch collection in `update(dt)`; no runtime HP/Armor commit from batch; no Damage Event dispatch or nested FIFO processing. Arena gameplay remains **NOT RUN**.
- Critical ordering constraint remains: per-unit `tick()` runs inside sequential AI loops and can apply DOT damage before later units act. A simple end-of-update queue would change status/KO ordering. Do not enable runtime collection until this is handled.

Current source locations: `function calcDamageRequest(a,d,power,type,isTackle,critB,cat,tags,fx,weatherPowPct,actionMul,targetMul,dbyPct,fixedAmount){` line 364, `function calcDamage(a,d,power,type,isTackle,critB,cat,tags,fx,weatherPowPct,actionMul,targetMul,dbyPct,fixedAmount){` line 407, `function calcDamagePreparedRequest(prepared,d){` line 412, `function hit(a,d,power,type,fx,isTackle,acc,mv,fl){` line 521, `function hitPrepare(a,d,power,type,fx,isTackle,acc,mv,fl){` line 528, `function hitApplyOutcome(ctx,resolvedResult){` line 581, `function hitBuildDamageRequest(ctx){` line 587, `function hitResolveDamage(ctx){` line 594, `function arenaResolvePreparedHitBatch(preparedHits,snapshotsById){` line 599, `function hitCommitOutcome(ctx,r){` line 661, `function tick(u,dt){` line 763, `function update(dt){` line 951.


## 26. Single-target batch commit seam (2026-12-16)

**Branch:** `migration/damage-system-core`  
**Commit:** `e984b7351a9263011e4e22fb9f1500e0f624721e`

- Added `arenaCommitPreparedHitBatchState(batch, unitsById)`. It validates all target commit plans before mutation, then commits HP once per target and commits the shared Armor next state once per target.
- `hitCommitOutcome(ctx, result, options)` now supports `options.skipStateCommit`; `hitApplyOutcome()` forwards the optional settings. This allows per-hit effects/presentation to run after the aggregate target state has already been committed, without re-applying HP/Armor for every request.
- Isolated mock test: one target with two hits committed HP 100 → 75 and Armor 15 → 0 with exactly one Armor-state commit. Invalid target preflight returned INVALID before mutation. The `skipStateCommit` path left HP/Armor unchanged in its isolated test.
- This helper is not yet called by `update(dt)` and does not dispatch outcomes or nested requests. Runtime batching remains **NOT IMPLEMENTED**.

Current source locations: `function hitApplyOutcome(ctx,resolvedResult,options){` line 581, `function arenaCommitPreparedHitBatchState(batch,unitsById){` line 662, `function hitCommitOutcome(ctx,r,options){` line 686.


## 27. Arena batch KO attribution (2026-12-16)

**Branch:** `migration/damage-system-core`  
**Commit:** `863a5bcaceb7efbe773b5011d2390b8ab28248e6`  
**Contract update:** `6e572e783e4f1e53fe2994dd8d3e1e9010d61f14`

- `arenaResolvePreparedHitBatch()` now exposes `batchFainted` on each mapped per-hit result, sourced from the Core's per-request batch attribution.
- `abHit_()` now uses `r.batchFainted` when supplied. Only the request that actually crosses aggregate HP to zero triggers Arena ON_KO; a non-crossing hit no longer triggers ON_KO merely because the target's final batch HP is zero. The legacy immediate path (no `batchFainted` field) retains its previous `d.hp<=0` behavior.
- Isolated test: batchFainted=false → 0 ON_KO; batchFainted=true → 1 ON_KO; legacy result without batchFainted still triggers ON_KO under the old HP condition.
- This is attribution plumbing only; the batch adapter is still not connected to the live update loop.

Current source locations: `function abHit_(a,d,r,mv,isTackle){` line 336, `function arenaResolvePreparedHitBatch(preparedHits,snapshotsById){` line 599, `function arenaCommitPreparedHitBatchState(batch,unitsById){` line 663, `function hitCommitOutcome(ctx,r,options){` line 687.


## 28. Parent outcomes and FIFO reaction Damage adapter (2026-12-16)

**Branch:** `migration/damage-system-core`  
**Commits:** `a691aa5773a819fde29cb15b35cfcb3558fac8a1`, `a589719555b8629467c46bbc3dcece7721c36226`

- Added a scoped capture path in `arenaApplyFixedDamage()`: while batch parent outcomes are being applied, typed `REFLECT`, `THORN`, and `RECOIL` requests are appended to `B._damageBatchNestedQueue` instead of being resolved inline. Calls outside that scope remain unchanged.
- Added `arenaApplyPreparedHitBatch(batch, unitsById)`: validates batch state, commits HP/Armor once per target, applies parent outcomes in request order with `skipStateCommit`, then resolves captured reaction Damage in FIFO order.
- The outcome helper resets the capture flag in `finally`, drains the queue after all parent outcomes, and reports `PARTIAL` if individual outcome/nested operations throw. It rejects stale nested queues and re-entry before commit.
- Isolated test confirmed order: aggregate state commit → parent 1 → parent 2 → nested REFLECT → nested RECOIL → nested THORN. Queue is cleared and capture flag reset. Actual `arenaApplyFixedDamage()` interception test confirmed a typed REFLECT request is captured without immediate Damage resolution.
- **Not integrated:** `update(dt)` does not collect or invoke this adapter. No browser gameplay or cross-mode test has been run.
- **Still pending:** generic Damage Event dispatch/consumer and the tick/status ordering decision documented in section 25. Do not connect this adapter to the live update loop yet.

Current source locations: `function arenaApplyFixedDamage(owner,target,amount,source,opts){` line 465, `function arenaCommitPreparedHitBatchState(batch,unitsById){` line 671, `function arenaApplyPreparedHitBatch(batch,unitsById){` line 696, `function hitCommitOutcome(ctx,r,options){` line 739.


## 29. Explicit phase snapshot bundle (2026-12-16)

**Branch:** `migration/damage-system-core`  
**Commit:** `12fb1e6a48624a3cfe267d13cd1049dce58b9fb8`

- Added `arenaCaptureDamageSnapshots(units)` to capture HP, Armor, and unit lookup maps under one explicit phase boundary. Duplicate unit IDs and invalid HP are rejected before resolution.
- Added `arenaCaptureBattleDamageSnapshots()` for the Arena runtime; it rejects Action mode and snapshots `B.units + B.creeps`.
- `arenaResolvePreparedHitBatch()` now requires the explicit snapshot bundle and uses its HP and Armor values. It no longer silently substitutes Armor captured at individual hit-preparation time.
- Isolated resolver test: snapshot captured target HP 100 / Armor 15; two prepared hits produced pre-Armor 40, shared post-Armor 25, per-hit final 13 + 12, HP commit plan 100 → 75, and exactly one Armor handler call. No unit mutation occurred during capture/resolve.
- Full `js_battle.html` syntax **PASS**; Core and browser include remain synchronized.
- The helper allows the caller to choose a phase boundary, but no live update-loop boundary has been selected or activated.

Current source locations: `function arenaCaptureDamageSnapshots(units){` line 608, `function arenaCaptureBattleDamageSnapshots(){` line 624, `function arenaResolvePreparedHitBatch(preparedHits,snapshotBundle){` line 630.


## 30. Explicit Arena batch coordinator (2026-12-16)

**Branch:** `migration/damage-system-core`  
**Commit:** `7eefc76be3bd290fd040533de6aae9951cf99db0`

- `hit()` now collects prepared contexts only while `B._damageBatchActive` is explicitly set; otherwise it continues the immediate legacy path. This keeps Action/Simulation behavior unchanged unless a caller explicitly starts an Arena batch.
- Added `arenaDamageBatchBegin()` and `arenaDamageBatchFlush()`. Begin rejects Action/Simulation and re-entry. Flush resolves the collected contexts using an explicit snapshot bundle, then applies the aggregate commit and FIFO reaction adapter synchronously.
- Flush leaves the batch open if Core resolution returns INVALID, so prepared contexts are not silently discarded. After successful resolution it closes the collection phase and applies the results.
- Isolated coordinator test: one hit was collected without applying an outcome; flush called the resolver once, applied one parent, and closed the active batch. Action mode begin was rejected.
- **Not connected to `update(dt)`.** Runtime phase boundaries remain undecided; no gameplay behavior has changed by default.

Current source locations: `function hit(a,d,power,type,fx,isTackle,acc,mv,fl){` line 529, `function arenaCaptureBattleDamageSnapshots(){` line 628, `function arenaDamageBatchBegin(){` line 634, `function arenaDamageBatchFlush(){` line 646, `function arenaResolvePreparedHitBatch(preparedHits,snapshotBundle){` line 661.


## 31. Snapshot timing for explicit batch coordinator (2026-12-16)

**Branch:** `migration/damage-system-core`  
**Commit:** `523fca125f83077a6205964a96a67bb52173e78b`

- Changed `arenaDamageBatchBegin()` to open a collection queue without capturing HP/Armor yet.
- `arenaDamageBatchFlush()` now captures the HP/Armor snapshot immediately before Core resolution. This is necessary because `hitPrepare()` can synchronously apply pre-effects or Confusion self-damage while requests are being collected; a snapshot taken at Begin would otherwise overwrite those changes at commit.
- Isolated coordinator test changed target HP 100 → 90 and Armor 10 → 5 during hit preparation; Flush captured 90/5 and completed the resolver path using that snapshot.
- This defines the snapshot boundary as the start of the resolve phase, after hit preparation. It still does not select or activate a live `update(dt)` phase boundary.


## 32. Owner-approved Arena runtime phase integration (2026-12-16)

**Owner approval:** 2026-12-16, approved four-phase update order.  
**Branch:** `migration/damage-system-core`  
**Branch head at documentation:** `unavailable`  
**Branch relation:** 233 commits ahead of `main`, 0 behind.

### Implemented runtime order

1. **Pre-Tick:** `arenaPreTickUnits(dt, frameUnits)` runs `tick()` for the frame-start participant snapshot (`B.units` followed by `B.creeps`). This executes timers, Status/DOT and Ability Tick before either side's AI. Dead units receive one `stateT` increment. Units created during Pre-Tick/AI join on the next frame.
2. **AI Batch:** Player and Creep AI run from the same frame-start participant lists inside one `arenaRunDamagePhase()`. `hit()` collects prepared MOVE contexts; the batch resolves and commits after both AI loops, enabling simultaneous/mutual KO for attacks launched in this phase.
3. **Projectile Batch:** projectile impacts are collected and resolved after the AI batch.
4. **Delayed/Timeline Batch:** Flow, Timeline, weather updates and due `B.later` callbacks are processed in a separate synchronous batch after projectile impacts.

- Removed `tick()` from `playerAI()`, `cloneAI()`, `creepAI()` and Global Champion `gcFoeAI()`; the Action mode's `tick()` call is unchanged. Simulation path remains outside this Arena batch coordinator.
- Added `arenaRunDamagePhase()` to flush in a guarded path even when phase work throws. `arenaDamageBatchFlush()` falls back to immediate per-hit application if snapshot/Core/commit preflight is invalid; it does not silently drop collected MOVE hits.
- During parent outcome application, all typed Fixed Damage created by outcomes is captured as FIFO child work. The queue drains iteratively; children that create further typed Fixed Damage append to the same queue (e.g. Clone Explosion chains), avoiding recursive nested execution.
- Pre-Tick Status/DOT/Weather Fixed Damage still uses the existing synchronous typed Fixed Damage adapter; it is applied before AI and is not yet aggregated with MOVE requests in the AI batch.
- Batch boundaries are phase-scoped: AI, Projectile and Delayed/Timeline requests do not merge across phase flushes. This is the Owner-approved runtime interpretation of the previously approved simultaneous batch rule; see ORD-07B in the contract and decisions.

### Validation

- Canonical Damage Core self-test: **54/54 PASS**.
- Browser include self-test: **54/54 PASS**; canonical/browser include byte-for-byte synchronized.
- Full JavaScript syntax: `js_battle.html` **PASS**, `js_gc.html` **PASS**.
- Isolated update-order test: Pre-Tick → AI begin → Player AI hit → Creep AI hit → AI flush → Projectile begin/hit/flush → Flow/Timeline/weather/delayed begin/callback/hit/flush → separate. **PASS**.
- Isolated phase-runner exception test: phase flush runs in error path, then original error is rethrown. **PASS**.
- Isolated nested FIFO test: parent 1 → parent 2 → REFLECT child → CLONE child → CLONE explosion descendant; queue cleared and capture flag reset. **PASS**.
- Action mode still contains its original `tick(u,dt)` path. Browser gameplay, cross-mode regression, build and deployment remain **NOT RUN**.

Current source locations: `function hit(a,d,power,type,fx,isTackle,acc,mv,fl){` line 529, `function hitPrepare(a,d,power,type,fx,isTackle,acc,mv,fl){` line 540, `function arenaDamageBatchBegin(){` line 634, `function arenaRunDamagePhase(run){` line 644, `function arenaDamageBatchFlush(){` line 661, `function arenaResolvePreparedHitBatch(preparedHits,snapshotBundle){` line 688, `function arenaApplyPreparedHitBatch(batch,unitsById){` line 776, `function arenaPreTickUnits(dt,frameUnits){` line 979, `function playerAI(u,dt){` line 989, `function cloneAI(u,dt){` line 1018, `function creepAI(c,dt){` line 1045, `function update(dt){` line 1122; Global Champion `function gcFoeAI(c,dt){` line 159.


## 33. Runtime phase hardening and nested FIFO completion (2026-12-16)

**Branch:** `migration/damage-system-core`  
**Source commits:** `b51468073245765ab0413287f422e645985f5977`, `ad5f04b86a57f3dd1d77d67a54a5e51b3a1a1993`, `3303650585cb7928ad19990330d47e9a560554ce`, `9ce5debbd26aa0283a70b0497a221b6716c79741`, `3eea1740f8cb839aff5ca7f41c13c1f5c41ae920`, `75c221bfe93c224ce4b1d954a29060927acc52a9`, `3c6963fe659550310720867ff4d45dd6bca238f7`.

- Added `arenaRunDamagePhase(run)`: begins a phase, executes synchronously, and flushes in the error path before rethrowing the original phase error. A failed batch preflight falls back to applying collected MOVE outcomes immediately in request order; test confirms the queue closes and both prepared hits are applied.
- Captured frame-start `B.units` and `B.creeps` lists before Pre-Tick. Units created during Pre-Tick/AI do not unexpectedly join the current frame's AI loop; they participate from the next frame.
- Moved Global Champion `gcFoeAI()` timer/Status work into the common Pre-Tick; `js_action.html` retains its existing independent tick path.
- Extended the parent-outcome FIFO capture to all typed Fixed Damage generated during parent outcomes, not only Reflect/Thorn/Recoil. FIFO draining remains active while children execute; descendants (including Clone Explosion chains) append to the same queue and are processed iteratively. Isolated chain test processed REFLECT → CLONE → descendant CLONE after both parent outcomes, with queue/capture state cleared.
- Repeated validation: Core 54/54 PASS; browser include 54/54 PASS and synchronized; `js_battle.html` and `js_gc.html` syntax PASS; phase-order and exception-flush tests PASS. Browser gameplay/build/deployment remain NOT RUN.

Current source locations: `function hit(a,d,power,type,fx,isTackle,acc,mv,fl){` line 529, `function hitPrepare(a,d,power,type,fx,isTackle,acc,mv,fl){` line 540, `function arenaDamageBatchBegin(){` line 634, `function arenaRunDamagePhase(run){` line 644, `function arenaDamageBatchFlush(){` line 661, `function arenaResolvePreparedHitBatch(preparedHits,snapshotBundle){` line 688, `function arenaApplyPreparedHitBatch(batch,unitsById){` line 776, `function arenaPreTickUnits(dt,frameUnits){` line 979, `function playerAI(u,dt){` line 989, `function cloneAI(u,dt){` line 1018, `function creepAI(c,dt){` line 1045, `function update(dt){` line 1122; `function gcFoeAI(c,dt)` line 159.


## 34. Pre-Tick DOT/Weather shared-Armor batch (2026-12-16)

**Branch:** `migration/damage-system-core`  
**Commits:** `4fb0c8e4a724e4495767d90f8a5a9a1295d6e048`, `db84454b4de1bbd8b9177f5f0f14d8b9e939853d`, `b4f99f9de2c731628ba48346ccfcd6c6118992ce`, `7e0843b177238feca2ad22aadd92152243541a81`, `d9cfff88c98d679b854d42e9a9e24900693407cc`, `26e57c4f9449df8fddc369c574426dd6f1818747`.

- Refactored `statusTick(u,dt,onBeforeDot)` to expose a snapshot seam after `wxUnitTick` and timer/stage-duration updates, immediately before Burn/Blind/Poison processing.
- `tick()` now routes Arena Pre-Tick status work through `arenaRunPreTickFixedDamage()`. Typed `BURN`, `BLIND`, `POISON`, and `WEATHER` Fixed Damage requests emitted by one unit's status tick are collected together. Snapshot is captured after weather healing/timer changes and before queued DOT is committed.
- `arenaFlushPreTickFixedBatch()` resolves the fixed requests through `damageCoreProcessBatch()`: shared Armor handler once for that unit's same-tick status requests, aggregate HP cap, one HP/Armor commit, per-request stats/floater and batch KO attribution. Requests are per-unit because these status/weather sources target the ticking unit itself; each unit's batch completes before the next unit's Pre-Tick.
- Shield blocks retain their feedback; invalid snapshot/Core/commit preflight falls back to immediate per-request Fixed Damage. Invalid per-request results are checked before commit to prevent fallback double-application.
- Clone Explosion or other typed Fixed Damage created by a Pre-Tick KO is queued and drained iteratively FIFO, including descendants. Action and Simulation paths bypass this Arena-only wrapper and keep their existing immediate behavior.
- Isolated test: two 20-point TRUE Fixed Damage requests against HP 30 / Armor 15 resolve to HP 5 / Armor 0 with one Armor handler execution. KO test: same batch against HP 20 kills the clone; its Clone child kills a second clone through FIFO; both queues/flags clear. Shield test: HP/Armor unchanged and Shield feedback called for both blocked requests. **PASS**.
- Core remains 54/54 PASS; browser include remains 54/54 PASS and synchronized; js_battle.html and js_status.html syntax PASS. Browser gameplay remains NOT RUN.

Current source locations: `function arenaApplyFixedDamage(owner,target,amount,source,opts){` line 465, `function arenaFlushPreTickFixedBatch(capture){` line 642, `function arenaRunPreTickFixedDamage(u,dt){` line 714, `function arenaRunDamagePhase(run){` line 743, `function tick(u,dt){` line 1025, `function arenaPreTickUnits(dt,frameUnits){` line 1079, `function update(dt){` line 1222; `statusTick(u,dt,onBeforeDot)` line 714.


## 35. Independent review fixes — Arena Runtime (2026-12-16)

**Branch:** `migration/damage-system-core`

- Fixed Recoil's missing Move context: `applyOne(a,t,f,dmg,mv)` now receives the current Move from `applyFx()`, preserving Physical/Special classification when creating the typed RECOIL Fixed Damage request.
- Prevented healing from reviving a unit whose HP was already committed to zero by a simultaneous batch. `healUnit()` now ignores non-alive units; explicit Simulation revive remains a dedicated direct-HP path.
- Corrected simultaneous KO attribution: `hitCommitOutcome()` only calls `killUnit(target, attacker)` for the request whose Core result has `batchFainted !== false`. Earlier non-fainting requests cannot steal kill credit merely because aggregate HP was committed to zero before outcomes run.
- Added direct-effect KO detection around `applyFxT()`. An `hp-`, `hpo-` or `ko` effect that actually takes a still-alive target to zero can trigger ON_KO Ability even when the underlying normal hit did not own the batch faint.
- Simulation mode now advances projectiles and the Delayed/Timeline phase (Flow, Timeline, Weather and due `B.later` callbacks) on its immediate compatibility path; it does not enter Arena Damage batches. Simulation Clone units now receive `tick()` before Clone AI in Auto and manual simulation modes.
- Hardened Arena batch flush: snapshot/Core exceptions fall back before commit; once a batch has resolved and apply/commit may have begun, requests are never replayed through immediate fallback. Safe pre-commit INVALID commit plans retain the immediate fallback path.
- Partial parent/nested outcome failures are returned and logged with request/source context instead of being silently lost.
- Shield gate for direct HP effects now blocks only negative `hp-` and `hpo-` on another unit. Positive `hp+` is recovery, not Damage, and is not blocked by Shield.

**Validation:** Core self-test 54/54 PASS; canonical Core and browser include synchronized; full script syntax parse PASS for `js_status.html`, `js_battle.html`, `js_simfx.html`; isolated behavioral checks PASS for Recoil Special classification, dead-unit heal rejection, live-unit healing, and direct-effect ON_KO trigger. Static regression checks PASS for Simulation Projectile/Timeline, Simulation Clone tick, batch faint attribution, Shield/HP recovery and error reporting. Browser gameplay, cross-mode gameplay, GAS, Vercel build/deploy remain NOT RUN.


## RPG / Chiến thuật / Tháp thủ – tích hợp Base Damage
- RPG gọi `damageCoreCalculateBaseDamage()` qua `rpgBaseDamage_()`; browser engine đồng bộ với server engine.
- Giữ các hệ số hiện hữu: Type effectiveness, Critical, random 0.85–1, RpgDmgMul, rpgModMul, Weather, held-item damage, STAB, dby và Ability modifiers.
- Thay hệ số level cũ `0.8 + L × 0.05` bằng hai Config key `DamageFormulaDivisor` (mặc định 3) và `DamageLevelCoefficient` (mặc định 2).
- Summon bonus dùng cùng Base Damage, vẫn giữ Type, STAB, RpgDmgMul và tỷ lệ Summon.
- TS kế thừa hai key từ RPG; TD kế thừa config từ TS rồi giữ nguyên các key TD riêng. Hệ số không có dữ liệu riêng mặc định x1.
- Fixed Damage / HP effects / DOT / Shield / Armor và tương tác riêng vẫn do engine hiện tại xử lý; chưa tuyên bố chuyển toàn bộ sang DamageCore pipeline.
