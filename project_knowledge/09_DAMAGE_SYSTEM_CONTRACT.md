# Damage System — Canonical Contract and Decisions

# DAMAGE SYSTEM — CORE CONTRACT

Cập nhật: 2026-12-16  
Branch tích hợp: `main` (PR #45; merge commit `3cefd5078208d95264ed70885b7b6f4e14bb9fc8`)  
Trạng thái: **Damage System task được Owner khép lại ở cấp nền tảng và tích hợp source; gameplay acceptance vẫn theo từng mode.**

## 1. Mục tiêu và nguyên tắc

Damage Core là lõi xử lý sát thương dùng chung. Các Mode (RPG, Tactical, TD, Arena, 1vs1, Dungeon) giao tiếp với Core thông qua Adapter, không gọi chéo công thức nội bộ của Mode khác.

Core cần:
- Nhận một Damage Request có cấu trúc rõ ràng.
- Phân biệt Damage Type với Damage Source.
- Tính Normal Damage, True Damage hoặc Fixed Damage theo nhánh tương ứng.
- Áp dụng Effect Order và Defense Order đã được Owner duyệt.
- Trả về kết quả tính toán, HP loss dự kiến và danh sách Damage Event.
- Giữ attribution để xác định bên gây sát thương và bên chịu sát thương.

Nguyên tắc triển khai:
- Core không tự đọc dữ liệu Google Sheets, Apps Script, Vercel, DOM hoặc state riêng của Mode.
- Core không tự sửa dữ liệu trận đấu. Adapter chịu trách nhiệm commit HP/state và phát event vào hệ thống Mode.
- Không tự suy diễn một Damage Source là True Damage.
- Không đồng nhất Fixed Damage với True Damage.
- Mọi phép tính giữ số thập phân; chỉ làm tròn Damage cuối cùng ngay trước khi trừ HP.

## 2. Các kiểu dữ liệu khái niệm

### 2.1 DamageType

| Giá trị | Ý nghĩa |
|---|---|
| `PHY` | Physical |
| `SPE` | Special |
| `TRUE` | True Damage |

Damage Type mô tả cách sát thương tương tác với công thức và các Effect. Nó độc lập với Damage Source.

### 2.2 DamageSource

Các nguồn đã xác định trong thiết kế:
- `MOVE`
- `DOT`
- `REFLECT`
- `THORN`
- `RECOIL`
- `WEATHER`
- `GAME_MECHANIC`
- `MODE_RULE`
- `ADDITIONAL_DAMAGE`

Adapter có thể chuyển mã nguồn legacy sang các giá trị chuẩn này. `MODE_RULE` được dùng cho sát thương riêng của luật Mode như vùng bão thu hẹp ở Arena.

### 2.3 DamageMode

- `NORMAL`: sát thương thường, có thể được tách thành Normal/True component nếu có tỷ lệ True.
- `FIXED`: Fixed Damage độc lập với Base Damage Function.
- `TRUE_ONLY`: nguồn sát thương được xác định rõ là True Damage.

Không được suy ra `FIXED` hoặc `TRUE_ONLY` chỉ từ DamageSource.

## 3. Damage Request — đầu vào

Contract logic (minh họa kiểu dữ liệu, chưa phải mã runtime bắt buộc):

```ts
type DamageRequest = {
  requestId: string;
  source: DamageSource;
  mode: "NORMAL" | "FIXED" | "TRUE_ONLY";
  damageType: "PHY" | "SPE" | "TRUE";

  attacker: CombatantSnapshot;
  target: CombatantSnapshot; // đúng một mục tiêu cho mỗi request

  move?: MoveDamageContext;
  base?: BaseDamageInput;
  fixed?: FixedDamageInput;
  trueRatio?: number;

  modifiers?: ModifierContext;
  defense?: DefenseSnapshot;
  attribution: DamageAttribution;

  context?: {
    battleId?: string;
    modeId?: string;
    turn?: number;
    hitIndex?: number;
    targetIndex?: number;
    tags?: string[];
  };
};
```

### CombatantSnapshot

Snapshot chỉ chứa dữ liệu cần cho phép tính, không truyền nguyên object runtime của Mode:

```ts
type CombatantSnapshot = {
  id: string;
  level: number;
  hp: number;
  maxHp: number;

  atk: number;
  satk: number;
  def: number;
  sdef: number;

  types?: string[];
  stages?: Record<string, number>;
  conditions?: string[];
};
```

Adapter chỉ cung cấp các trường thực sự có trong Mode. Không giả định mọi Mode đều có cùng cấu trúc stat, type hoặc condition.

### MoveDamageContext

```ts
type MoveDamageContext = {
  moveId: string;
  power: number;
  category?: "PHY" | "SPE";
  selectedAttackStat?: "ATK" | "SATK";
  selectedDefenseStat?: "DEF" | "SDEF";
  attackStatOwner?: "ATTACKER" | "TARGET";
  defenseStatOwner?: "ATTACKER" | "TARGET";
  // Một Damage Request chỉ có một target; đánh nhiều mục tiêu tạo nhiều request riêng.
  hitIndex?: number;
};
```

- Physical mặc định chọn ATK/DEF.
- Special mặc định chọn SATK/SDEF.
- Move có thể override A và/hoặc D theo cấu hình đã duyệt.
- Override chỉ số không tự đổi Damage Type.
- Quy tắc cụ thể về nguồn stat (attacker/target) phải được Adapter giải quyết theo Move config và truyền snapshot/giá trị đã chọn vào Core.

### BaseDamageInput

```ts
type BaseDamageInput = {
  level: number;
  power: number;
  attack: number;
  defense: number;
  formulaConfig?: { divisor: number; levelCoefficient: number };
};
```

Core dùng công thức Base Damage theo cấu trúc Pokémon Gen V; hai tham số được đọc từ Google Sheet Config:

- `DamageFormulaDivisor` (mặc định 3) là hệ số chia.
- `DamageLevelCoefficient` (mặc định 2) là hệ số nhân Level trong biểu thức `coefficient × L / 5`.
- Giá trị thiếu/không hợp lệ dùng mặc định; divisor phải lớn hơn 0, level coefficient không âm.

[
BaseDamage =
\left(
\frac{(DamageLevelCoefficient\times L/5+2)\times Power\times A/D}{DamageFormulaDivisor}
\right)+2
]

- `L`: Level của attacker.
- `Power`: Power của Move.
- `A`: chỉ số tấn công được chọn.
- `D`: chỉ số phòng thủ được chọn.
- Không nhân Power lần thứ hai trong Move Modifier.
- Giữ số thập phân xuyên suốt; chỉ làm tròn Damage cuối cùng ngay trước khi trừ HP.

**Quy tắc đã được Owner duyệt:** `D` có giá trị tối thiểu là `1`. Nếu DEF/SDEF được chọn nhỏ hơn `1` (bao gồm 0 hoặc số âm), Core sử dụng `D = 1` trong phép tính Base Damage. Không thay đổi stat gốc trong snapshot; chỉ chuẩn hóa giá trị dùng làm mẫu số.

### FixedDamageInput

```ts
type FixedDamageInput = {
  amount: number;
  multiplier?: number; // mặc định 1
};
```

Fixed Damage:
- Không gọi Base Damage Function.
- Không phải True Damage.
- Mặc định multiplier bằng 1.
- Áp dụng Effect 1–9 theo quyết định đã duyệt.
- Các cú pháp Move như `fix[x]`, `hp`, `hpo` cần được parse/chuẩn hóa ở Move Effect layer; không tự gộp ý nghĩa của chúng vào Core contract này.

### ModifierContext

```ts
type ModifierContext = {
  typeEffectiveness?: number;
  stab?: number;
  criticalMultiplier?: number;
  randomMultiplier?: number;
  weatherMultiplier?: number;
  abilityMultiplier?: number;
  itemMultiplier?: number;
  moveMultiplier?: number;
  gameMechanicMultiplier?: number;
  flags?: string[];
};
```

Các multiplier vắng mặt mặc định bằng 1. Việc xác định multiplier nào được áp dụng, miễn trừ hoặc override thuộc các module Effect tương ứng. Contract không tự tính Ability/Item/Weather từ dữ liệu thô.

### DamageAttribution

```ts
type DamageAttribution = {
  originalAttackerId?: string;
  damageOwnerId?: string;
  reflectedDamageOwnerId?: string;
  sharedFromIds?: string[];
  environmentId?: string;
  causeId?: string;
};
```

Attribution phải được giữ qua các bước reflect, sharing và environmental damage. Không được mặc định người gây Damage ban đầu luôn là Damage Owner cuối cùng.

## 4. Processing Pipeline

Core xử lý theo pipeline chung, với nhánh theo Damage Mode/Source:

1. Validate Request và chuẩn hóa input.
2. Xác định nhánh Normal, True hoặc Fixed.
3. Tính Base Damage nếu là Normal/True Move Attack; Fixed đi nhánh riêng.
4. Áp dụng Effect 1–8 cho Normal Damage.
5. Tính True component riêng; True Damage bỏ qua Effect 1–8.
6. Cộng Normal và True component.
7. Áp dụng Effect 9 lên tổng Normal + True.
8. Áp dụng Defense Order.
9. Xác định Damage sau phòng thủ, HP Lost và Overkill.
10. Tạo Damage Events theo Event Order; Adapter commit HP/state rồi phát các event tương ứng.

**Shield preflight:** Sau khi request đã được chuẩn hóa và đã xác định đúng một target (bao gồm xử lý target-sharing theo Defense Order), Adapter/Core phải gọi Shield gate cho target đó trước khi tính Damage hoặc áp dụng Effect. Nếu Shield active, dừng request ngay: không tính Damage, không đi tiếp Armor, không trừ HP và không chạy trigger phụ thuộc HP Lost. Request bị chặn chỉ ghi nhận Shield Blocked theo event contract.

### 4.1 Effect Order

| Thứ tự | Effect |
|---:|---|
| 1 | Type Effectiveness |
| 2 | STAB |
| 3 | Critical |
| 4 | Random Factor |
| 5 | Weather |
| 6 | Ability Modifier |
| 7 | Item Modifier |
| 8 | Move Modifier |
| 9 | Game Mechanic Effect |

- Normal Damage áp dụng Effect 1–8.
- True Damage bỏ qua Effect 1–8.
- Cộng Normal và True component, sau đó áp dụng Effect 9 lên tổng.
- Fixed Damage áp dụng Effect 1–9.
- Modifier mặc định bằng 1 nếu không có tác động.
- Không áp dụng Power hai lần nếu Power đã nằm trong Base Damage.

### 4.2 Tách Normal/True component

Khi Move/Ability đã cung cấp một `trueRatio` hợp lệ `x` (0–100):
- Normal component: Base Damage thường nhân `(1 - x/100)`, sau đó đi qua Effect 1–8.
- True component: tính theo nhánh True với `D = 1`, nhân `x/100`, bỏ qua Effect 1–8.
- Cộng hai component rồi mới áp dụng Effect 9.

Quy tắc stacking đã được Owner duyệt: tỷ lệ `true[x]` từ Move và Ability được cộng trực tiếp. Ví dụ Move `true[30]` + Ability `true[20]` cho `trueRatio = 50`. Tổng tỷ lệ sau khi cộng bị giới hạn tối đa 100%; phần còn lại là Normal Damage. Tầng Move/Ability phải resolve và truyền `trueRatio` cuối cùng trong khoảng 0–100 cho Core.

## 5. Defense Order

Thứ tự mặc định đã được Owner duyệt:

1. Immunity / Negation
2. Sharing
3. Shield
4. Armor
5. Damage Reduction
6. Damage Cap
7. Endure / Survival
8. Conversion
9. Reflection

Shield và Armor là hai cơ chế độc lập. Không đổi thứ tự mặc định hoặc gộp chúng thành một lớp.

Adapter phải cung cấp Defense Snapshot và các handler phù hợp với Mode. Core cần trả lại kết quả từng bước để Adapter thực hiện state transition chính xác. Những khác biệt legacy giữa các Mode (đặc biệt Thorn/Reflect trước hay sau Armor) phải được thể hiện bằng Adapter/handler được Owner duyệt, không tự đồng nhất trong quá trình migration.

## 6. Damage Result — đầu ra

```ts
type DamageResult = {
  requestId: string;
  status: "APPLIED" | "BLOCKED" | "NO_DAMAGE" | "INVALID";

  baseDamage?: number;
  normalDamage?: number;
  trueDamage?: number;
  fixedDamage?: number;
  combinedDamage: number;
  damageBeforeArmor?: number; // giá trị sau Effect Order/Shield, ngay trước Armor; dùng làm Reflect Basis
  shieldBlocked?: boolean;

  postDefenseDamage: number;
  finalDamage: number;
  hpBefore: number;
  hpAfter: number;
  hpLost: number;
  overkill: number;

  defenseResults: DefenseStepResult[];
  attribution: DamageAttribution;
  events: DamageEvent[];
  errors?: DamageError[];
};
```

Ý nghĩa:
- `combinedDamage`: Damage sau Effect Order, trước Defense.
- `damageBeforeArmor`: Damage thực sự đi vào Armor sau khi Shield đã cho qua; đây là Reflect Basis đã được Owner chốt. Nếu Shield chặn, trường này bằng 0 và không có Reflect.
- `postDefenseDamage`: lượng Damage còn lại sau các bước phòng thủ, trước HP subtraction.
- `finalDamage`: lượng Damage đã làm tròn và dùng để trừ HP.
- `hpLost`: HP thực tế bị mất.
- `overkill`: phần Damage vượt quá HP hiện tại; không làm HP xuống dưới 0.
- `BLOCKED`/ `NO_DAMAGE` vẫn có thể tạo event phù hợp nếu quy tắc event yêu cầu.

Không được dùng một trường `damage` duy nhất để đại diện đồng thời cho Calculated Damage, Post-Defense Damage và HP Lost.

## 7. DefenseStepResult

```ts
type DefenseStepResult = {
  step:
    | "IMMUNITY_NEGATION"
    | "SHARING"
    | "SHIELD"
    | "ARMOR"
    | "DAMAGE_REDUCTION"
    | "DAMAGE_CAP"
    | "ENDURE_SURVIVAL"
    | "CONVERSION"
    | "REFLECTION";
  inputDamage: number;
  outputDamage: number;
  absorbedDamage?: number;
  convertedDamage?: number;
  blocked?: boolean;
  metadata?: Record<string, unknown>;
};
```

Mỗi step ghi nhận input/output và lượng hấp thụ/chuyển đổi nếu có. Metadata không được dùng để thay thế các trường kết quả chuẩn.

## 8. Damage Events

Các event type đã được xác định:
- `DAMAGE_DEALT`
- `DAMAGE_RECEIVED`
- `HP_LOST`
- `CRITICAL_HIT`
- `SHIELD_ACTIVATED`
- `SHIELD_BLOCKED_DAMAGE`
- `SHIELD_EXPIRED`
- `ARMOR_BROKEN`
- `FAINT`
- `SURVIVE_LETHAL`
- `DAMAGE_REFLECTED`

Event payload tối thiểu:

```ts
type DamageEvent = {
  eventId: string;
  requestId: string;
  type: string;
  source: DamageSource;
  damageType: DamageType;
  attackerId?: string;
  targetId: string;
  amount?: number;
  hpBefore?: number;
  hpAfter?: number;
  attribution: DamageAttribution;
  sequence: number;
  metadata?: Record<string, unknown>;
};
```

Event Order, nested damage và recursion prevention phải tuân theo các quyết định ORD-01..ORD-07. Damage phát sinh từ Reflect/Thorn là request mới có Source tương ứng và attribution mới; không được gọi đệ quy vô hạn. Core/Adapter phải có cơ chế trace/guard để ngăn lặp.

## 9. Phân chia trách nhiệm Core và Adapter

### Damage Core chịu trách nhiệm
- Validate cấu trúc request.
- Tính Base Damage theo công thức đã duyệt.
- Áp dụng các Effect đã được truyền/resolve.
- Điều phối pipeline Normal/True/Fixed.
- Tính Defense result theo contract handler.
- Tính finalDamage, hpLost, overkill.
- Tạo kết quả và event payload chuẩn.
- Giữ requestId và attribution xuyên suốt.

### Mode Adapter chịu trách nhiệm
- Đọc dữ liệu actor/target từ engine của Mode.
- Chuyển stat, Move, Ability, Item, Weather, Mode rule thành snapshot/context.
- Chọn attacker/target stat theo Move config.
- Cung cấp handler cho Shield, Armor và các defensive mechanic có state.
- Commit HP/state sau khi nhận kết quả.
- Phát event vào hệ thống Mode và gọi các handler gameplay.
- Map Damage Source/legacy flags sang contract chuẩn.
- Bảo toàn khác biệt gameplay hiện tại cho đến khi Owner duyệt thay đổi.

## 10. Error và validation tối thiểu

Core phải trả lỗi có cấu trúc, không để dữ liệu sai âm thầm tạo Damage:

- Thiếu `requestId`, source, mode, target hoặc attribution cần thiết.
- Giá trị không hữu hạn (NaN/Infinity) ở Power, stat, multiplier, fixed amount hoặc trueRatio.
- Level, Power, chỉ số tấn công được chọn và các stat đầu vào khác không được âm; nếu âm thì trả lỗi validation. Ngoại lệ: DEF/SDEF được chọn làm mẫu số D phải áp dụng quy tắc clamp tối thiểu 1 đã duyệt tại mục BaseDamageInput trước khi tính.
- Multiplier âm không hợp lệ và phải trả lỗi validation.
- Không đặt một hard cap chung cho multiplier trong Damage Core. Nếu một hiệu ứng cần giới hạn multiplier, giới hạn đó phải được khai báo trong cấu hình/validation riêng của hiệu ứng tương ứng.
- Các giá trị multiplier không hữu hạn (NaN/Infinity) vẫn bị từ chối.
- `trueRatio` nằm ngoài 0–100.
- Fixed Damage request thiếu amount.
- Normal Move Attack thiếu BaseDamageInput.
- Defense handler thiếu hoặc trả kết quả không hợp lệ.

Quy tắc đã chốt: D tối thiểu là 1; các stat đầu vào âm (ngoại trừ DEF/SDEF được chuẩn hóa thành D = 1 theo quy tắc riêng) và multiplier âm bị từ chối; multiplier lớn không có hard cap chung, giới hạn riêng nếu cần do cấu hình hiệu ứng quy định.

## 11. Những điểm cần Owner quyết định trước runtime

1. Chi tiết state transition cho từng Defense handler và event sequence cụ thể theo ORD-01..ORD-07.
2. Mapping DamageType hợp lệ cho Reflect Fixed Damage Request trong trường hợp đòn gốc là True Damage; Damage Mode của Reflect đã chốt là FIXED, nhưng không tự gán Reflect thành TRUE.

Không tự giải quyết các điểm còn mở bằng cách thêm quy tắc ngầm trong code.

## 12. Trạng thái

- Owner đã chốt: D dùng trong công thức có giá trị tối thiểu 1; mỗi Damage Request chỉ có một target; tỷ lệ true[x] từ Move và Ability cộng trực tiếp, tổng tối đa 100%; stat âm (trừ DEF/SDEF được clamp làm D) và multiplier âm bị từ chối; multiplier lớn không có hard cap chung, giới hạn riêng thuộc cấu hình hiệu ứng.
- Contract đã có foundation code tại `minimongame/DamageCore.js` (v0.1.0): Shield gate, Reflect Basis, Fixed/Reflect recursion guard và Reflect intent.
- Foundation hiện chưa được nối vào engine RPG, Tactical, TD, Arena, 1vs1 hoặc Dungeon; các luồng HP loss legacy chưa thay đổi.
- Chưa tạo browser copy hoặc Vercel generated build.
- Chưa chạy runtime test (theo phạm vi đã thống nhất).
- Giai đoạn tiếp theo: Owner review contract; sau khi duyệt mới tạo Damage Core độc lập và unit-level checks cho các phép tính thuần, không chạy baseline runtime test.


## 13. Owner-approved Defense rules — Shield và Reflect

### 13.1 Shield — timed full block

- Shield là trạng thái phòng thủ có thời hạn, không có Shield HP.
- Ví dụ `Shield&5` có nghĩa Shield hoạt động trong 5 giây.
- Khi Shield đang hoạt động, toàn bộ Damage Request bị chặn; không có Damage overflow sang Armor hoặc HP.
- Shield áp dụng cho mọi Damage Source và cả sát thương tự gây lên bản thân: Move, Fixed, True, DoT, Weather, Reflect, Thorn, Recoil, Confusion và môi trường.
- Shield không tiêu hao khi chặn một đòn và không bị phá bởi sát thương.
- Khi Shield chặn Request: kết quả Damage là blocked/0 HP Lost; không chạy các bước Defense phía sau Shield và không kích hoạt hiệu ứng phụ yêu cầu Damage thực tế/HP Lost. Không phát sinh Reflect/Thorn từ Request bị chặn.
- Shield hết thời hạn phát `SHIELD_EXPIRED`; kích hoạt phát `SHIELD_ACTIVATED`; lần chặn phát `SHIELD_BLOCKED_DAMAGE`. Không dùng `SHIELD_BROKEN` cho Shield hết hạn.

### 13.2 Reflect — Fixed Damage, basis before Armor

- Reflect tạo một Damage Request riêng với `mode = FIXED` và `source = REFLECT`; không phải `TRUE_ONLY`.
- Reflect Basis được chụp sau bước Shield và trước bước Armor.
- Nếu Shield đang hoạt động và chặn Request gốc, Reflect Basis = 0 và không tạo Reflect Request.
- Nếu Shield không hoạt động, Reflect Basis là lượng Damage đầu vào Armor.
- Reflect Damage = Reflect Basis × Reflect ratio đã resolve.
- Reflect Request không gọi Base Damage Function.
- Damage Request có Source = `REFLECT` không được kích hoạt Reflect tiếp; áp dụng recursion guard để ngăn chuỗi phản sát thương vô hạn.
- Reflect Request vẫn phải đi qua Defense của mục tiêu nhận; Shield đang hoạt động ở mục tiêu nhận sẽ chặn Reflect Damage.

### 13.3 Phân biệt Shield với Armor

Shield là trạng thái chặn toàn phần theo thời gian; Armor là lớp phòng thủ riêng được xử lý sau Shield. Không mô hình hóa Shield như một pool HP hoặc một dạng Armor absorption.

### 13.4 Event sequencing — chưa chốt toàn bộ

Các Event trạng thái Shield ở mục 13.1 thay thế cách hiểu Shield Broken. Thứ tự dispatch chi tiết giữa Shield Blocked, Damage Received, HP Lost, KO/Faint, Reflect và các handler gameplay vẫn phải tuân theo quyết định ORD-01..ORD-07 được Owner duyệt; không suy ra event sequence mới chỉ từ contract này.


## 13.5. Foundation implementation 0.8.0

Source: `minimongame/DamageCore.js`.

- `damageCoreShieldGate(request, defense)`: trả PASS hoặc BLOCKED; khi Shield active trả HP Lost = 0, skip Armor và suppress damage triggers.
- `damageCoreGetReflectBasis(result)`: lấy `damageBeforeArmor`; Shield-blocked result trả 0.
- `damageCoreCanReflect(request)`: chặn Reflect với mọi Fixed Damage, Source REFLECT và self-target request.
- `damageCoreBuildReflectIntent(request, result, ratio)`: tạo intent riêng mode FIXED/source REFLECT; không trừ HP trực tiếp. Adapter phải hoàn thiện DamageType mapping và gửi intent qua Defense của mục tiêu nhận.
- `damageCoreCalculateBaseDamage(input)`: tính Base Damage theo công thức Pokémon Gen V; kiểm tra số hữu hạn/stat âm, riêng DEF/SDEF được chuẩn hóa mẫu số tối thiểu bằng 1; giữ số thập phân.
- `damageCoreBuildBaseComponents(input, trueRatio)`: tách Normal/True component; True component tính riêng với D = 1.
- `damageCoreApplyEffectOrder(input)`: áp Effect 1–8 cho Normal; True component bỏ qua 1–8; cộng hai phần rồi áp Effect 9; Fixed áp dụng đủ 1–9.
- `damageCoreFinalizeDamage(amount, hpBefore)`: làm tròn đúng một lần trước HP subtraction và trả finalDamage/HP Lost/HP After/Overkill; không mutate runtime.
- `damageCoreValidateRequest(request)`: kiểm tra cấu trúc, source/mode/type, actor/target, attribution và đầu vào Normal/Fixed trước khi xử lý.
- `damageCoreCalculateRequest(request, defense)`: entrypoint tính Damage Request; Adapter phải resolve Immunity/Sharing và đúng một target trước khi gọi. Core validate request, chạy Shield preflight, sau đó tính Base/Fixed và Effect Order. Kết quả PASS có status trung gian `CALCULATED`; chưa áp Defense sau Shield hoặc commit HP.
- `damageCoreApplyDefenseOrder(calculation, handlers, state)`: chạy các handler sau Shield theo thứ tự Armor → Damage Reduction → Damage Cap → Endure/Survival → Conversion → Reflection. Handler là callback thuần do Adapter cung cấp; Core kiểm tra output, giữ state trả về và gom nested request, không dispatch hoặc đệ quy.
- `damageCoreBuildEvent(request, type, sequence, details)`: tạo payload Damage Event theo contract; sequence phải do Adapter cung cấp, helper không tự quyết định Event Order.
- `damageCoreProcessRequest(request, defense, handlers, state)`: điều phối validate → Shield preflight → Base/Fixed → Effect Order → post-Shield Defense handlers → final rounding/HP accounting. Không mutate runtime, commit HP hoặc dispatch events.
- `damageCoreSelfTest()`: bộ smoke checks gọi tường minh, không tự chạy khi load project. Bộ test trong source có **40 checks**; đã chạy trên cả `DamageCore.js` và `js_damagecore.html`: **40/40 PASS**. Đây là unit-level test, không phải gameplay/runtime test.

Đây là foundation độc lập phiên bản 0.3.0, đã có helper tính toán Base Damage, Effect Order và final damage nhưng chưa phải tích hợp gameplay. Không đánh dấu Mode nào là IMPLEMENTED theo contract mới cho đến khi Adapter gọi các helper này và hoàn tất các đường Damage tương ứng.


## 13.6. Damage Request calculation entrypoint 0.4.0

- Adapter phải resolve Immunity/Negation và Sharing trước, chọn đúng một target, tạo snapshot có target.hp hợp lệ rồi gọi damageCoreCalculateRequest().
- Core kiểm tra cấu trúc Damage Request trước; sau đó Shield preflight. Nếu Shield chặn, trả BLOCKED, Damage/HP Lost = 0 và không chạy Base Damage/Effect Order.
- Nếu Shield cho qua, Core tính Normal/True/Fixed và áp Effect Order. Kết quả trung gian có status CALCULATED hoặc NO_DAMAGE, kèm damageBeforeArmor; chưa có postDefenseDamage/finalDamage/HP Lost.
- Adapter/Defense pipeline tiếp theo phải chạy Armor, Damage Reduction, Cap, Endure/Survival, Conversion, Reflection theo thứ tự đã duyệt; sau đó mới gọi finalization và commit HP/events.
- Entry point chưa được gọi bởi bất kỳ Mode runtime nào. Không đánh dấu Arena hoặc Mode khác đã tích hợp.


## 13.7. Post-Shield Defense handler runner 0.5.0

- Adapter phải resolve Immunity/Negation và Sharing trước khi tạo/call Damage Request; Shield được xử lý bằng preflight trong damageCoreCalculateRequest().
- damageCoreApplyDefenseOrder() chỉ chạy các bước sau Shield: Armor → Damage Reduction → Damage Cap → Endure/Survival → Conversion → Reflection.
- Mỗi handler nhận Damage hiện tại, Reflect Basis gốc, calculation result và state snapshot; trả outputDamage cùng optional blocked/absorbedDamage/convertedDamage/nextState/metadata/nestedRequests.
- Handler không có thì step được ghi nhận là pass-through/skipped. Handler trả output không hợp lệ sẽ làm pipeline trả INVALID. Step blocked buộc output bằng 0 và dừng các step sau.
- Reflection handler chỉ trả nested request/intent; runner không tự thực thi nested request. Thứ tự dispatch và simultaneous/nested event handling tiếp tục tuân theo ORD-04..ORD-07; không suy diễn thêm.
- Runner không commit HP, không mutate Mode runtime và không dispatch Damage Event. Sau Defense, Adapter gọi finalization rồi commit HP/state/events theo contract.


## 13.8. Damage Event payload builder 0.6.0

- damageCoreBuildEvent() tạo một event payload theo schema đã có: eventId, requestId, type, source, damageType, attackerId, targetId, attribution, sequence và các trường amount/hpBefore/hpAfter/metadata tùy chọn.
- `damageCoreBuildEvent()` chỉ validate và tạo một payload; Adapter cấp sequence cho từng event.
- `damageCoreBuildRequestEvents()` áp thứ tự event đã được duyệt theo ORD-04 và tăng sequence từ `sequenceStart` do Adapter cấp.
- Event payload phải được tạo/dispatch sau khi Adapter đã commit HP và Defense State. Helper không tự dispatch vào runtime.


## 13.9. End-to-end pure Damage Request orchestrator 0.7.0

- damageCoreProcessRequest() gọi lần lượt structural validation/Shield preflight, calculation, post-Shield Defense handlers và finalization.
- Khi Shield chặn, trả BLOCKED và HP Lost = 0; không chạy Defense handlers.
- Khi Defense handler chặn, trả BLOCKED kèm blockedAt; HP Lost = 0.
- Khi được áp dụng, trả đầy đủ combinedDamage, damageBeforeArmor, postDefenseDamage, finalDamage, hpBefore/hpAfter, hpLost, overkill và defenseResults.
- Không ghi HP vào actor runtime, không dispatch Damage Events, không thực thi nestedRequests. Adapter vẫn chịu trách nhiệm commit và event order.


### 11.1. ORD-04..ORD-07 — implementation gate (SUPERSEDED)

Nội dung gate cũ này được thay thế bởi quyết định đã duyệt và helper API tại mục 14. Không còn áp dụng nhận định rằng chi tiết ORD-04..ORD-07 đang chờ Owner chốt.


## 13.10. Browser source availability

- Canonical pure source: `minimongame/DamageCore.js`.
- Browser/Apps Script include: `minimongame/js_damagecore.html`, embedded from the canonical source.
- `minimongame/Index.html` loads `js_damagecore` before `js_status` and `js_battle`.
- The include makes Damage Core available to browser code. Arena `js_battle.html`, `js_status.html` and `js_action.html` now call it through the Arena Adapter; other Modes are not yet wired. Source integration is not browser gameplay validation.
- Node self-test harness checks that the browser include matches the canonical source and executes the self-test against both copies. The embedded self-test has been executed directly against both copies; the Node harness itself has not been invoked as a Node process.


### 13.11. Immunity/Negation preflight before Shield

- damageCoreCalculateRequest() kiểm tra structural request trước, sau đó xử lý Immunity/Negation nếu Adapter truyền immunityActive=true; nếu bị chặn thì trả BLOCKED/blockedBy=IMMUNITY_NEGATION và không chạy Shield/Effect Order.
- Nếu không bị Immunity/Negation chặn, Core mới chạy Shield preflight. Shield block trả blockedBy=SHIELD.
- Type Effectiveness vẫn là Effect 1: True component bỏ qua Type Effectiveness theo Effect Order. Ability Absorb là Defense Immunity/Negation riêng, do Adapter xác định và truyền vào preflight; không đồng nhất hai trường hợp.


## 13.12. Arena calculation adapter — initial integration

- `js_battle.html` now routes Arena normal Move hits and Move `fix[x]` through `damageCoreProcessRequest()`.
- Arena maps Type Effectiveness, STAB, Critical, Random, Weather, Ability, Item, Move Modifier and Game Mechanic modifiers to Effect 1–9.
- `wxMoveFx.pow` is mapped into the Weather multiplier (Effect 5), while Action/AoE/Double multipliers are mapped into Game Mechanic Effect 9; they are no longer multiplied into Move Power before Base Damage.
- `dbyPct` and Dame/Hurt status multipliers map to Move Modifier Effect 8.
- Arena Armor for these main Move requests is handled through a pure Damage Core handler; HP and Armor state are committed by the Arena adapter after the pure result.
- Move `true30` / `true[30]` and Ability `true: +30` add together, cap at 100%, and are passed as trueRatio.
- Ability Absorb is supplied as Immunity/Negation preflight before Shield. Type Effectiveness remains Effect 1 and is bypassed by the True component as specified.
- Arena typed Fixed Damage sources (Confusion, Recoil, Reflect/Thorn for PHY/SPE, DoT, Weather, Clone Explosion and storm-ring Environment) now use the Damage Core adapter. Reflect/Thorn from an original TRUE hit remain legacy pending a separate DamageType decision. HP direct effects `hp-`/`hpo-` remain separate by design.
- Source changes are not gameplay-tested. Do not mark Arena complete until browser tests cover Normal, True split, Fixed Move, Armor, Shield, Ability Absorb, Critical, Weather, Item, Move modifiers, AoE/Double and HP/KO accounting.


### 13.13. Arena secondary Fixed Damage integration status

- `arenaApplyFixedDamage()` now routes typed Fixed Damage through Damage Core when the Adapter supplies a valid DamageType.
- Arena Confusion self-hit and Recoil supply the original Move category (PHY/SPE), use FIXED mode, run Shield/Armor, and finalize once after Defense. Recoil's `preventLethal` uses the Endure/Survival handler after Armor.
- Reflect/Thorn remain on the legacy Fixed Damage adapter pending Owner's DamageType mapping decision. Do not infer a Reflect DamageType or label Reflect as TRUE.
- Burn/Blind/Poison DoT, Weather and Clone explosion remain on the legacy Fixed Damage adapter pending source/Type mapping and complete modifier mapping.
- `hp-`/`hpo-` remain direct HP effects and do not become Damage Requests.


## 13.14. Source-level validation results

- `damageCoreSelfTest()`: 57 checks are defined in the current canonical source and browser include. The repository harness enforces 57 checks and exact source synchronization; execution evidence must be recorded separately.
- Canonical JS and browser include match exactly after removing the wrapper script tags.
- JavaScript syntax parse: `js_battle.html`, `js_status.html`, `js_core.html`, `js_damagecore.html` all PASS.
- Parser checks: Move `true30`, bracket alias `true[30]?rain`, and Ability `true: +30` all parse to the expected 30% value; weather condition `rain` is retained.
- These are source/unit/parser checks only. No browser gameplay or full Arena runtime test has been run.


### 13.15. Arena secondary Fixed Damage — updated after Owner approval

- Approved classification: Burn/Blind/Poison DoT, Weather Damage and Clone Explosion use `mode = FIXED`, `damageType = TRUE`. This does not mean `TRUE_ONLY` and does not create a Base Damage split; the fixed amount remains the calculation input.
- The above sources are now passed to `damageCoreProcessRequest()`, then Arena commits Armor/HP state from the returned result.
- Reflect/Thorn inherit the original request's DamageType when it is PHY or SPE and are routed through Damage Core as FIXED. Fixed requests cannot Reflect again.
- If the original hit's DamageType is TRUE, Reflect/Thorn deliberately stay on legacy fallback pending a separate mapping rule. This is not a statement that Reflect itself is TRUE.
- Confusion and Recoil continue to inherit the originating Move category PHY/SPE.
- `hp-`/`hpo-` remain direct HP effects, not Damage Requests.

- Arena shrinking-storm hazard is additionally routed as `mode = FIXED`, `damageType = TRUE`, `source = MODE_RULE`; this prevents a direct HP subtraction path from bypassing Shield/Armor.

## 14. Processing Order — ORD-04 đến ORD-07 (APPROVED)

### ORD-04 — Commit và Event Order

- Adapter hoàn tất Defense State và HP commit trước khi dispatch Damage Events.
- Chuỗi event mặc định của hit được áp dụng: `CRITICAL_HIT → DAMAGE_DEALT → DAMAGE_RECEIVED → HP_LOST → FAINT`.
- Bỏ `CRITICAL_HIT` nếu hit không Critical; bỏ `HP_LOST` nếu HP thực tế không giảm; `FAINT` chỉ phát khi HP chuyển từ lớn hơn 0 về 0.
- Shield block là nhánh riêng: chỉ phát `SHIELD_BLOCKED_DAMAGE`; không phát Damage/HP Lost/Faint cho request bị Shield chặn.
- `ARMOR_BROKEN` và `SURVIVE_LETHAL` là event theo kết quả handler tương ứng, không nằm trong chuỗi mặc định.

### ORD-05/06 — Nested FIFO Queue và Recursion Prevention

- Parent request phải hoàn tất resolve/commit và dispatch event trước khi child request bắt đầu.
- Child requests được append theo thứ tự tạo vào FIFO queue; mỗi child có `requestId` riêng, `parentRequestId` và attribution object riêng/được kế thừa rõ ràng từ Adapter.
- Queue từ chối child thiếu attribution hoặc trùng requestId.
- Không dùng recursive call để chạy child request.
- Fixed Damage không được tạo Reflect/Thorn tiếp. Không áp arbitrary depth cap; nested source mới phải khai báo anti-loop rule riêng.
- Queue phát hiện requestId trùng; đây là guard chống enqueue trùng cùng request, không thay thế anti-loop policy của từng source.

### ORD-07 — Simultaneous Batch

- Các request được phát động trong cùng tick được resolve bằng snapshot đầu tick.
- Mọi request trong batch đều được xử lý kể cả khi attacker bị KO trong batch đó.
- Cộng HP loss theo target và commit HP một lần sau khi tất cả request trong batch đã resolve; tổng HP loss được cap ở HP snapshot.
- `damageCoreResolveBatch()` phân bổ phần HP loss thực tế (`committedHpLost`) về từng request theo tỷ lệ đóng góp của request vào tổng HP loss yêu cầu; request cuối nhận phần dư để bảo toàn tổng. Kèm `batchHpBefore`, `batchHpAfter`, `batchFainted` để Adapter tạo event/feedback theo phần HP thực tế đã commit. `batchFainted` chỉ đúng ở request làm HP tổng hợp chạm 0 theo thứ tự request.
- `damageCoreResolveBatch()` hiện trả HP commit plan; không tự merge nhiều `nextState` Defense (ví dụ nhiều hit cùng làm giảm Armor). Adapter phải reconcile Defense State theo snapshot/handler semantics trước khi runtime integration được coi là hoàn tất.
- Mutual KO được phép.
- Trong Arena adapter, ON_KO Ability chỉ được kích hoạt cho request có `batchFainted=true`; không được kích hoạt lặp cho mọi hit chỉ vì HP cuối batch bằng 0.
- Sau batch commit, dispatch events theo request order; sau khi event của parent hoàn tất, nested requests được đưa vào FIFO queue.

### Damage Core 0.9.0 helper API

| Helper | Trách nhiệm |
|---|---|
| `damageCoreBuildRequestEvents(request, result, sequenceStart)` | Tạo event payload theo ORD-04; caller phải gọi sau khi commit. |
| `damageCoreRunQueue(initialRequests, processFn, eventFn)` | Chạy FIFO, hoàn tất event parent trước khi xử lý child; không recursive call. |
| `damageCoreResolveBatch(requests, snapshotsById, processFn)` | Resolve tất cả request từ tick-start snapshots và trả aggregate HP commits. |
| `damageCoreProcessBatch(requests, snapshotsById, defensesByRequestId, armorStatesByTarget, armorFn)` | Orchestrate Shield/Immunity preflight, tính từng request từ tick-start snapshots, áp dụng shared Armor một lần mỗi target, final hóa từng hit và cap aggregate HP commit. |

Các helper trên là pure orchestration primitives. `damageCoreProcessBatch()` trả `results`, `commits` và `armorTargets`; mỗi result giữ `request` đã chuẩn hóa và các trường HP (`hpLost`, `hpBefore`, `hpAfter`) đã được điều chỉnh theo phần HP loss thực tế được commit trong batch, để `damageCoreBuildRequestEvents()` có thể tạo HP_LOST/FAINT đúng attribution. Caller vẫn sở hữu runtime state, commit thật, event dispatch và batch/tick boundary. `armorFn` phải thuần, không mutate game unit. Helper hiện xử lý shared Armor cho pipeline batch; không tự dispatch events hoặc mutate Arena. Việc helper có trong source hoặc self-test PASS không tự chứng minh Arena gameplay đã tích hợp các semantics này.

### ORD-07A — Shared Armor Resolution (Owner-approved option A)

- Same-tick Damage Requests targeting the same unit are aggregated after Shield and pre-Armor modifiers.
- Run the target's Armor handler exactly once using the sum of all same-tick pre-Armor damage.
- Commit Armor state once per target after batch resolution.
- The pure helper `damageCoreApplyBatchArmor(entries, armorStatesByTarget, armorFn)` implements this shared-pool calculation and returns one next Armor state per target.
- `damageCoreProcessBatch(...)` now composes the approved same-tick calculation and commit plan: it uses tick-start HP snapshots, excludes Shield/Immunity-blocked requests from Armor aggregation, calls the shared Armor handler once per target, and returns capped HP commit plans plus per-hit proportional attribution.
- To preserve individual hit attribution and damage-number feedback, post-Armor damage is apportioned proportionally to each request's pre-Armor damage. The total fractional allocation equals the single shared Armor result.
- In a batch, round the aggregate post-Armor total once, then allocate integer per-hit final Damage by the largest-remainder method. Ties use original request order. This guarantees that the sum of displayed/stat per-hit Damage equals the rounded shared post-Armor total; do not round each fractional hit independently.
- The helper is a pure primitive. Arena runtime still needs to collect same-tick hits and use it before per-request final HP accounting.

### PERF-01 — Immediate Arena Feedback

- Combat calculations and state commits must remain local and synchronous; never await network/GAS/Sheets/Vercel for a hit.
- Commit HP/Armor first, then enqueue damage numbers, HP/Armor bar changes, hit reactions, and KO presentation in the same update/frame cycle.
- Do not create a separate render per request; the existing frame renderer paints the committed batch once.
- Do not add an artificial batching delay to wait for more hits. Use the existing gameplay tick/frame boundary.
- Browser validation must confirm that the visible result appears by the next render frame after resolution, without loading indicators or backend latency.


## ORD-07B — Arena Runtime Damage Phase Boundaries

**Trạng thái: APPROVED BY OWNER — 2026-12-16**

Owner approved the following synchronous phase order for Arena `update(dt)`:

1. **Pre-Tick:** snapshot the frame-start participant lists (`B.units` then `B.creeps`); run cooldown/timer, Status/DOT/Weather unit tick and Ability Tick for every participant before either side acts. Dead units receive their one per-frame `stateT` increment here. Units created during Pre-Tick or AI join the next frame's participant snapshot.
2. **AI Batch:** run Player AI and Creep AI from the same frame-start participant lists; collect prepared MOVE hits from both sides; resolve/commit once after both loops. An attack launched in this phase is not cancelled merely because its attacker is KO'd by another request in the same AI batch. Mutual KO is permitted.
3. **Projectile Batch:** collect and resolve projectile impacts after the AI batch.
4. **Delayed/Timeline Batch:** process Flow, Timeline, weather updates and due `B.later` callbacks after projectile impacts; resolve all MOVE hits collected in this phase together.

**Batch scope clarification:** ORD-07 aggregate processing applies within each explicitly defined damage phase. AI, Projectile and Delayed/Timeline batches are separate and are not merged across phase flushes. This is the Owner-approved runtime interpretation for Arena; it supersedes any assumption that every request in the entire `update(dt)` call must share one global HP/Armor snapshot.

**Pre-Tick Fixed Damage limitation:** Burn/Blind/Poison/Weather Fixed Damage generated by unit ticking is currently processed synchronously by the existing typed Fixed Damage adapter during Pre-Tick, before AI. It is not yet aggregated with MOVE requests in the AI batch. Do not report Pre-Tick Fixed Damage as shared-Armor batch behavior until a dedicated mixed-request path is implemented and tested.

**Scope and exclusions:**
- Action mode retains its own `tick()` call path.
- Simulation mode is not connected to this Arena phase coordinator.
- Each phase resolves synchronously in the same update cycle; no artificial wait or network round-trip is introduced.
- `arenaRunDamagePhase()` must flush in a guarded path; invalid snapshot/Core/commit preflight falls back to immediate per-hit application rather than dropping prepared hits.
- Typed Fixed Damage generated while applying batch parent outcomes is appended to the nested FIFO queue. Queue draining is iterative; descendants append to the same queue and are not recursively executed.

**Validation status:** source syntax and isolated phase-order/FIFO tests PASS; Core 54/54 and browser include 54/54 PASS. Arena browser gameplay, cross-mode regression, build and deployment remain NOT RUN.


## ORD-07C — Pre-Tick Status/DOT Fixed Damage aggregation

**Trạng thái: IMPLEMENTED ON MIGRATION BRANCH — 2026-12-16**

This section supersedes the Pre-Tick Fixed Damage limitation recorded in ORD-07B and Code Map section 32/33.

- During Arena Pre-Tick, `statusTick()` exposes a snapshot seam after `wxUnitTick()` and status/stage timer updates, immediately before Burn/Blind/Poison processing.
- `WEATHER`, `BURN`, `BLIND`, and `POISON` typed Fixed Damage emitted by one unit's status tick are collected and resolved together using `damageCoreProcessBatch()`.
- Snapshot includes the unit's HP/Armor after any weather healing and timer changes, but before queued weather/DOT Damage is committed. The batch runs once per ticking unit because these sources target that same unit; its batch commits before the next unit's Pre-Tick.
- Shared Armor runs once for the unit's combined Pre-Tick Fixed Damage. HP is capped to the snapshot and actual committed HP loss/KO attribution is mapped per request. Armor/HP commit once.
- Shield-block feedback is retained. Invalid preflight falls back to immediate per-request Fixed Damage. A fallback must occur before any batch commit; never replay requests after a successful commit.
- Typed Fixed Damage caused by a Pre-Tick KO (for example Clone Explosion) is queued and drained iteratively FIFO, including descendant requests.
- This does not aggregate arbitrary Fixed Damage from Ability Tick or other sources that do not originate in the four Status/DOT sources above. Action and Simulation retain their independent paths.

**Validation:** isolated shared-Armor, KO/Clone FIFO and Shield-block tests PASS; Core 54/54 and browser include 54/54 PASS; `js_battle.html` / `js_status.html` syntax PASS. Browser gameplay remains NOT RUN.


### ORD-07D — Batch Outcome Attribution, KO/Healing and Flush Safety

**Status: IMPLEMENTED ON MIGRATION BRANCH — 2026-12-16**

- For a simultaneous batch, aggregate HP is committed before per-request outcomes. Only the request marked `batchFainted=true` owns the batch KO attribution; a request marked `batchFainted=false` must not call `killUnit(target, attacker)` solely because the target's already-committed aggregate HP is zero.
- Direct HP effects (`hp-`, `hpo-`, `ko`) are evaluated after the hit's outcome effects. If such an effect takes a target from positive HP to zero, the Adapter records that direct-effect faint separately so ON_KO Ability can trigger for that hit. It does not override Core batch attribution for the normal damage component.
- Generic `healUnit()` must not revive a unit whose HP is already zero. Revive mechanics must use an explicit revive path (for example Simulation's `simRevive()`) that deliberately restores the unit's state as well as HP.
- Pre-commit snapshot/Core/commit-plan invalidity may use immediate fallback. Once successful resolution has entered aggregate commit/outcome application, never replay the same requests through fallback. Outcome exceptions must be returned and logged as partial failures.
- Simulation is outside the Arena batch coordinator, but must continue to advance its own projectile impacts and delayed/timeline callbacks. Simulation Clone units receive the normal unit tick before Clone AI.
- Shield blocks Damage and negative direct HP effects on another unit; positive `hp+` recovery is not Damage and is not blocked by Shield.

**Validation:** isolated behavior and source regression checks PASS; browser gameplay remains NOT RUN.


---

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
