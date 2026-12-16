# DAMAGE SYSTEM — OWNER DECISIONS

Cập nhật: 2026-12-15  
Branch: `migration/damage-system-core`  
Trạng thái: Tài liệu quyết định thiết kế; chưa phải xác nhận đã triển khai vào runtime.

## DMG-02 — Base Damage theo Pokémon Generation V

**Trạng thái: APPROVED**

Owner đã quyết định sử dụng công thức sát thương Base Damage theo Pokémon Gen V:

[
BaseDamage =
left(
rac{
(2L/5+2)	imes Power	imes A/D
}{50}
ight)+2
]

### Các thành phần

- `L`: Level của bên tấn công.
- `Power`: Power của Move.
- `A`: chỉ số tấn công được chọn; mặc định Physical dùng ATK, Special dùng SATK.
- `D`: chỉ số phòng thủ được chọn; mặc định Physical dùng DEF, Special dùng SDEF.

### Quy tắc bắt buộc

1. Level tham gia trực tiếp thông qua hệ số `(2L/5 + 2)`, đúng theo công thức Pokémon Gen V.
2. Physical mặc định dùng ATK/DEF.
3. Special mặc định dùng SATK/SDEF.
4. Move có thể override A và/hoặc D; các chỉ số được chọn có thể lấy từ attacker hoặc target theo cấu hình Move đã duyệt.
5. Override A/D không tự động làm thay đổi Damage Type.
6. Giữ số thập phân trong toàn bộ quá trình tính toán; chỉ làm tròn Damage cuối cùng ngay trước khi trừ HP.
7. Power đã được tính trong Base Damage; không nhân Power lần thứ hai ở Move Modifier.
8. Không thay công thức này bằng `Power × A/D`; không bỏ hệ số Level hoặc hằng số `+2`.
9. True Damage tiếp tục sử dụng nhánh tính riêng theo quy tắc DMG-02 đã thống nhất; không mặc định áp dụng toàn bộ công thức Normal Damage cho nhánh True.

### Thay thế quyết định trước

Quyết định mới này **thay thế hoàn toàn** quyết định trước đó về việc loại bỏ Level khỏi Base Damage. Thành phần `(2L/5 + 2)` được sử dụng trở lại theo công thức Pokémon Gen V.

### Phạm vi chưa được quyết định bởi DMG-02

- Công thức Base Damage nêu trên đã được Owner phê duyệt về mặt thiết kế, nhưng chưa được triển khai vào runtime.
- Cách xử lý trường hợp `D ≤ 0` cần được xác định rõ trong phần triển khai để tránh chia cho 0; không tự coi đây là thay đổi công thức đã được phê duyệt.
- Quy tắc làm tròn được chốt là giữ số thập phân trong các bước tính và chỉ làm tròn kết quả Damage cuối cùng trước khi trừ HP.

### Ảnh hưởng đến các quyết định Damage khác

Quyết định này thay đổi công thức Base Damage và việc Level tham gia trực tiếp. Không tự thay đổi các quy tắc đã duyệt về:

- Damage Type: Physical, Special, True.
- Damage Source độc lập với Damage Type.
- Effect Order (Effect 1–8, cộng Normal/True, sau đó Effect 9).
- Fixed Damage độc lập với Base Damage thông thường.
- Type Effectiveness, STAB, Critical, Random, Weather, Ability, Item, Move Modifier.
- Defensive Mechanics, HP Loss, Damage Events, Attribution, Multi-hit, Multi-target và Processing Order.

Các quy tắc trên tiếp tục có hiệu lực như đã được Owner duyệt; tài liệu chi tiết tương ứng cần được duy trì đồng bộ.

## Ghi chú triển khai

- Đây là quyết định thiết kế đã được duyệt, không phải xác nhận code đã thay đổi.
- Không sửa trực tiếp các công thức legacy ở RPG, Tactical, TD, Arena, 1vs1 hoặc Dungeon chỉ vì quyết định này.
- Khi triển khai Damage Core/Adapter, phải sử dụng công thức Pokémon Gen V đã chốt và bảo toàn quy tắc làm tròn.
- Chuyển đổi runtime tiếp tục theo từng Phase và có thể giữ Legacy path để rollback.


## DMG-21 — Quy tắc đầu vào và True Damage stacking

**Trạng thái: APPROVED — 2026-12-15**

### DMG-21A — DEF/SDEF tối thiểu bằng 1

- Giá trị DEF/SDEF được chọn làm mẫu số `D` trong công thức Base Damage có giá trị tối thiểu là `1`.
- Nếu giá trị được chọn nhỏ hơn `1`, bao gồm 0 hoặc số âm, Core sử dụng `D = 1` khi tính toán.
- Chỉ chuẩn hóa giá trị dùng trong phép tính; không tự sửa stat gốc của actor/target trong snapshot.

### DMG-21B — Một Damage Request cho một mục tiêu

- Mỗi Damage Request chỉ chứa đúng một target.
- Khi một đòn đánh tác động nhiều mục tiêu, Adapter tạo một request riêng cho từng mục tiêu.
- Mỗi mục tiêu được tính độc lập theo stat, hiệu quả hệ, Ability, phòng thủ và trạng thái riêng.

### DMG-21C — Cộng tỷ lệ True Damage từ Move và Ability

- Tỷ lệ `true[x]` từ Move và Ability được cộng trực tiếp.
- Ví dụ: Move `true[30]` và Ability `true[20]` tạo tổng `trueRatio = 50%`.
- Tổng tỷ lệ sau khi cộng được giới hạn tối đa 100%.
- Phần trăm còn lại là Normal Damage.
- Adapter/tầng Move-Ability phải resolve tỷ lệ cuối cùng và truyền vào Damage Core trong khoảng 0–100.

### Phạm vi chưa được quyết định

Các quyết định trên không tự giải quyết:
- Validation cho các stat khác ngoài mẫu số DEF/SDEF.
- Giới hạn multiplier âm hoặc quá lớn.
- Chi tiết state transition của từng Defense handler và các quy tắc ORD chưa được duyệt riêng tại thời điểm ghi DMG-21; ORD-04..ORD-07 đã được duyệt ngày 2026-12-16.


## DMG-22 — Validation stat và multiplier

**Trạng thái: APPROVED — 2026-12-15**

1. **Stat âm:** Không chấp nhận stat đầu vào âm; Damage Core trả lỗi validation, không tự đổi thành 0 hoặc số dương.
2. **Ngoại lệ DEF/SDEF:** Nếu DEF/SDEF được chọn làm mẫu số `D`, áp dụng quyết định DMG-21A trước: giá trị dùng trong phép tính có mức tối thiểu là 1. Không sửa stat gốc trong snapshot.
3. **Multiplier âm:** Không chấp nhận; trả lỗi validation.
4. **Multiplier lớn:** Không đặt hard cap chung trong Damage Core. Nếu một hiệu ứng cần giới hạn multiplier, giới hạn phải được khai báo trong cấu hình/validation riêng của hiệu ứng đó.
5. Giá trị không hữu hạn (NaN/Infinity) vẫn không hợp lệ và phải bị từ chối.

Quyết định này là quy tắc validation đầu vào; không thay đổi công thức Base Damage, Effect Order hoặc thứ tự xử lý Damage.


## DMG-23 — Shield toàn phần và quy tắc Reflect

**Trạng thái: APPROVED — 2026-12-15**

### DMG-23A — Shield là trạng thái chặn toàn bộ sát thương có thời hạn

- Cú pháp thời hạn như `Shield&5` biểu thị Shield có hiệu lực trong 5 giây.
- Trong thời gian hiệu lực, Shield chặn toàn bộ sát thương nhận vào; Damage bị chặn hoàn toàn, không có phần sát thương tràn qua.
- Shield không có Shield HP, không phải lớp hấp thụ sát thương và không bị phá bởi sát thương.
- Shield không tiêu hao sau mỗi lần chặn; chỉ kết thúc khi hết thời hạn hoặc theo cơ chế kết thúc trạng thái riêng đã được định nghĩa.
- Shield đứng trước Armor trong Defense Order. Khi Shield đang hoạt động, Damage không đi tiếp đến Armor, Damage Reduction hoặc các bước xử lý sát thương phía sau.
- Shield áp dụng với mọi nguồn sát thương, bao gồm Move Attack, Fixed Damage, True Damage, DoT, Weather, Reflect, Thorn, Recoil, Confusion tự đánh và sát thương môi trường.
- Quy tắc này cũng áp dụng với sát thương tự gây lên bản thân.
- Khi Shield chặn Damage, không áp dụng các hiệu ứng phụ phụ thuộc vào sát thương thực tế/HP Lost; không phát sinh Reflect hoặc Thorn từ Damage đã bị chặn.
- Không sử dụng `SHIELD_BROKEN` cho Shield hết thời hạn. Các sự kiện trạng thái phù hợp là `SHIELD_ACTIVATED`, `SHIELD_BLOCKED_DAMAGE` và `SHIELD_EXPIRED`.

### DMG-23B — Reflect là Fixed Damage, không thể Reflect tiếp

- Reflect tạo một Damage Request mới theo nhánh `FIXED`; Reflect không phải True Damage.
- Reflect Basis được chốt tại mốc **sau Shield và trước Armor**.
- Khi Shield đang hoạt động và chặn đòn gốc, Reflect Basis bằng 0 và không phát sinh Reflect.
- Khi Shield không hoạt động, Reflect Basis là lượng Damage đi vào Armor, trước khi Armor xử lý.
- Sát thương Reflect được tính theo tỷ lệ cấu hình trên Reflect Basis.
- Damage Request có Source = `REFLECT` là Fixed Damage; không gọi Base Damage Function.
- Fixed Damage từ Reflect không được kích hoạt Reflect lần nữa. Không tạo chuỗi Reflect lặp vô hạn.
- Request Reflect vẫn đi qua Defense của mục tiêu nhận Reflect, bao gồm Shield; nếu mục tiêu đang có Shield thì sát thương Reflect bị chặn.

### Phạm vi chưa được quyết định

- Event sequence và nested/simultaneous processing đã được Owner duyệt tại ORD-04..ORD-07 (2026-12-16); các handler phản ứng cụ thể vẫn phải tuân thủ contract.
- Cách biểu diễn/đếm thời gian Shield trong từng Mode (giây thực, tick hoặc clock của Mode) cần được Adapter quy đổi đúng với thời hạn tính bằng giây; không được tự đổi `&5` thành 5 lượt.


## ORD-04 — Damage Event Order

**Trạng thái: APPROVED — 2026-12-16**

1. Adapter hoàn tất xử lý Defense State và commit HP trước khi dispatch các Damage Event.
2. Với Damage Request gây sát thương thông thường, thứ tự event:
   `CRITICAL_HIT → DAMAGE_DEALT → DAMAGE_RECEIVED → HP_LOST → FAINT`.
3. `CRITICAL_HIT` chỉ phát khi hit thực sự Critical.
4. `DAMAGE_DEALT` và `DAMAGE_RECEIVED` mô tả Damage đã được áp dụng; `HP_LOST` chỉ phát khi HP thực tế giảm.
5. `FAINT` phát sau commit khi HP chuyển từ lớn hơn 0 về 0.
6. Nếu Shield chặn request, dùng nhánh riêng `SHIELD_BLOCKED_DAMAGE`; không phát các event Damage/HP Lost/FAINT cho hit bị chặn.
7. Các event khác như `ARMOR_BROKEN` hoặc `SURVIVE_LETHAL` chỉ phát khi Adapter có kết quả tương ứng; không tự chèn vào chuỗi mặc định.

## ORD-05 — Nested Damage Queue

**Trạng thái: APPROVED — 2026-12-16**

- Hoàn tất request cha, commit trạng thái liên quan và dispatch event của request cha trước.
- Nested Damage Request được đưa vào hàng đợi FIFO; không thực thi lồng trực tiếp trong call stack của request cha.
- Mỗi request con phải có `requestId` riêng và giữ attribution/quan hệ cha-con.
- Với các request cùng batch, hoàn tất commit batch và event của các request cha theo thứ tự batch trước khi xử lý queue request con.

## ORD-06 — Recursion Prevention

**Trạng thái: APPROVED — 2026-12-16**

- Dùng queue, không dùng gọi hàm đệ quy để xử lý nested damage.
- Fixed Damage không được kích hoạt Reflect hoặc Thorn; Fixed Damage từ Reflect/Thorn không tạo thêm chuỗi phản sát thương.
- Không đặt giới hạn depth tùy ý trong Damage Core.
- Mỗi loại nested source mới ngoài quy tắc Fixed Damage phải khai báo anti-loop rule riêng trước khi được đưa vào pipeline.
- Damage Core/Adapter phải phát hiện request ID trùng trong cùng queue/batch để tránh enqueue lặp cùng một request.

## ORD-07 — Simultaneous Damage

**Trạng thái: APPROVED — 2026-12-16**

- Các Damage Request được phát động trong cùng tick tạo thành một batch.
- Tất cả request trong batch được tính từ snapshot đầu tick; không dùng HP đã bị giảm bởi request khác trong cùng batch.
- Sau khi tính xong toàn bộ request, cộng HP loss theo từng target và commit HP một lần cho mỗi target; tổng HP loss không vượt quá HP snapshot.
- Phần HP loss thực tế được commit được phân bổ tỷ lệ theo HP loss mà từng request đóng góp; request cuối nhận phần dư số học để tổng phân bổ khớp chính xác với HP commit. Adapter dùng `committedHpLost` cho HP_LOST attribution, không dùng tổng HP loss yêu cầu chưa cap.
- Một attack đã được phát động trong batch vẫn được resolve dù attacker bị KO bởi request khác trong chính batch đó.
- Mutual KO được phép.
- Nested requests phát sinh trong batch được đưa vào FIFO queue sau khi batch cha đã commit và hoàn tất event theo ORD-04/ORD-05.



## DMG-24 — Implementation convention for True Damage ratio syntax

**Status:** Ratio addition and 100% cap implement the previously approved rule. The literal token forms below are the current branch implementation convention, not a separate Owner-confirmed syntax decision; they can be revised if another notation was intended.

- Move Effect: `true30` or `true[30]` adds 30 percentage points to the current hit's True ratio.
- Ability Effect: `true: +30` adds 30 percentage points to outgoing hit's True ratio.
- Move and Ability values add, with combined ratio capped at 100%.
- The True component uses D = 1, skips Effect 1–8, and still receives Effect 9. The ratio is per-hit metadata, not a persistent status.
- Arena parser/adapter source is wired; gameplay validation is pending.


## DMG-25 — Arena Fixed Damage source classification

- Burn, Blind, Poison DoT, Weather Damage and Clone Explosion: `Damage Mode = FIXED`, `DamageType = TRUE`.
- This is Fixed Damage with a TRUE classification, not `TRUE_ONLY`, not Base Damage, and not a Normal/True split. It still applies Fixed Damage Effect Order 1–9 and Defense Order.
- Reflect/Thorn: separate Fixed Damage Request inheriting PHY/SPE from the original hit. If the original hit is TRUE, keep the legacy adapter pending a separately approved mapping; do not infer a TRUE Reflect.

### ORD-07A — Armor trong Simultaneous Batch

**Trạng thái: APPROVED — 2026-12-16 (Owner chọn phương án A)**

- Với nhiều Damage Request cùng tick nhắm vào một target, cộng toàn bộ lượng Damage đầu vào Armor sau Shield và các modifier trước Armor.
- Chạy Armor handler **một lần duy nhất cho mỗi target trong batch** trên tổng Damage đó.
- Armor state chỉ commit một lần cho target sau khi batch resolve.
- Lượng Damage còn lại sau Armor tiếp tục được phân bổ về các request gốc để giữ attribution, Damage Event và số sát thương hiển thị riêng từng hit.
- Không được để mỗi request cùng đọc Armor snapshot đầu tick rồi cùng hấp thụ lặp lại một pool Armor.

### PERF-01 — Combat Feedback Latency

**Trạng thái: APPROVED REQUIREMENT — 2026-12-16**

- Damage calculation, Defense resolution và HP/Armor commit phải chạy local, đồng bộ trong combat tick; không chờ network, GAS, Sheets, Vercel API hoặc tác vụ async.
- Sau commit, UI feedback của hit (HP bar, Armor bar, damage number, hit reaction, KO) phải được đưa vào presentation queue ngay trong cùng frame/update cycle; animation có thể tiếp tục ở các frame sau nhưng không được trì hoãn kết quả gameplay.
- Batch resolution không được tạo một lượt render/refresh riêng cho từng request. Commit state theo target/batch, sau đó render một lần theo frame loop hiện có.
- Không được trì hoãn hit để gom batch qua một khoảng chờ hiển thị. Batch boundary phải là tick/frame gameplay hiện hữu; nếu cần refactor tick phases, phải giữ cảm giác phản hồi tức thời.
- Tiêu chí xác nhận cuối cùng: kiểm thử browser thực tế với nhiều đòn cùng tick, xác nhận HP/Armor và damage numbers xuất hiện ngay trong frame kế tiếp sau resolve, không có spinner/loading hoặc độ trễ do backend.


## ORD-07B — Arena Runtime Damage Phase Boundaries

**Trạng thái: APPROVED — 2026-12-16 (Owner đồng ý)**

Owner approved the Arena update order:

1. Pre-Tick all frame-start units (Player units, then Creeps): cooldowns/timers, Status/DOT/Weather unit tick and Ability Tick finish before AI starts.
2. One AI Damage Batch: Player AI and Creep AI both run before the batch resolves; launched attacks can mutually KO.
3. One Projectile Damage Batch after AI.
4. One Delayed/Timeline Damage Batch after projectiles, covering Flow, Timeline, weather updates and due `B.later` callbacks.

The simultaneous-batch contract is phase-scoped in Arena: requests within one phase share that phase's snapshot and Armor aggregation; different phases in the same `update(dt)` do not merge across flushes. This is an explicit Owner-approved runtime interpretation of ORD-07.

Pre-Tick typed Fixed Damage from DOT/Weather remains synchronous and occurs before AI; it is not yet aggregated with MOVE requests. Action mode retains its own `tick()` path; Simulation mode is not connected to this coordinator.

Evidence: `minimongame/js_battle.html` (`arenaPreTickUnits`, `arenaRunDamagePhase`, `update`); `minimongame/js_gc.html` (`gcFoeAI`). Source syntax, isolated phase order, phase exception flush and nested FIFO checks PASS. Browser gameplay/build/deploy NOT RUN.


## ORD-07C — Pre-Tick Status/DOT Fixed Damage aggregation

**Trạng thái: IMPLEMENTED ON MIGRATION BRANCH — 2026-12-16**

- Arena `statusTick()` now exposes a snapshot seam after weather and timer updates but before Burn/Blind/Poison Damage.
- `WEATHER`, `BURN`, `BLIND`, and `POISON` Fixed Damage from one unit's Status/DOT tick are processed as one per-unit batch. Shared Armor runs once; aggregate HP loss is capped and attributed; HP/Armor commit once before the next unit ticks.
- Weather healing and timer changes are included before the snapshot. Shield block feedback is retained.
- Clone Explosion and other typed Fixed Damage generated by a Pre-Tick KO use iterative FIFO child processing.
- Invalid batch preflight falls back before commit; no request may be replayed after commit.
- Scope is limited to the four listed Status/DOT sources. Other Fixed Damage and Action/Simulation paths remain unchanged.

Evidence: Code Map section 34; isolated shared-Armor (HP 30 / Armor 15 / two 20 Damage requests → HP 5), KO/Clone FIFO and Shield-block tests PASS. Browser gameplay NOT RUN.


## DMG-26 — Shield không chặn HP recovery

- Shield chặn Damage Request và các hiệu ứng trực tiếp gây mất HP theo quy tắc đã duyệt.
- `hp-` và `hpo-` áp lên đơn vị khác vẫn bị Shield chặn; tự áp dụng lên bản thân tiếp tục theo quy tắc xuyên Shield đã duyệt.
- `hp+` là hồi phục HP, không phải Damage. Shield không được chặn hiệu ứng hồi phục này.
- Đây là phần làm rõ phạm vi của quyết định Shield đã duyệt, không thay đổi quy tắc Shield chặn Burn/Poison/Weather/Reflect/Thorn/Recoil hoặc sát thương tự gây.
