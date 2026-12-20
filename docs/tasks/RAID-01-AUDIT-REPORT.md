# RAID-01 — Source Contract Audit & Deterministic Test Harness (báo cáo handoff)

**Trạng thái:** HOÀN THÀNH phần audit + test harness. Dừng tại đây, chờ Owner duyệt. Không tự chuyển sang RAID-02.
**Phạm vi thay đổi:** chỉ thêm file mới (`tests/raid/*`, tài liệu này). Không sửa runtime, Damage Core, MoveEffect, Sheets/Config. Không merge/deploy/publish/push.

## 1. Base SHA

| Mục | Giá trị |
|---|---|
| SHA Owner ghi nhận | `700691d736406ece8bd7c05bec5b52b517ef35ac` |
| `origin/main` thực tế khi fetch lại | `c66a1cd1b41f235a0ac48b014ee9ad8b74999e85` (2026-12-19 22:34 +07) |
| Chênh lệch | 3 commit sau 700691d: `c404789` (RPG sync), `6ca0c08` (docs TASK-0025), `c66a1cd` (Static icon). 6 file đổi: `docs/tasks/TASK-0025.md`, `Rpgengine.js`, `js_rpg.html`, `js_rpgengine.html`, `js_static.html`, `game-engines.generated.js`. **Không file Raid nào đổi.** |
| Baseline của readiness doc | `6ae6fab` (có trong lịch sử) |

## 2. Branch và commit

- Branch: `feature/raid-01-audit-tests` (tạo từ `c66a1cd`).
- Commit: một commit local trên branch này (xem `git log -1`). **Chưa push** — chờ Owner yêu cầu.

## 3. Danh sách file đã kiểm tra

GAS: `Raid.js`, `Raidengine.js`, `js_raid.html`, `Players.js`, `TransportCenter.js`, `TrainingRoom.js`, `GlobalChampion.js`, `Endless.js`, `Evolution.js`, `Inventory.js`, `Items.js`, `Rpg.js`, `Stages.js`, `Training.js`, `js_core.html`, `js_ui.html`, `DamageCore.js` (chỉ so SHA), `js_status.html`/`Ability.js`/`Code.js`/`js_battle.html` (chỉ so diff, xem §6).
Vercel: `src/app/api/call/route.ts`, `src/lib/raid-engine.js`, `src/lib/game-modes.ts`, `src/lib/google-sheets.ts`, `supabase/schema.sql`, `core-data-migration.sql`, `room-training-migration.sql`.
Tài liệu: `RAID-CODING-READINESS.md`, `TASK-0024.md`, `TASK-0024-RAID-COMBAT-AND-EVENTS.md`, `TASK-0025.md`, `tests/WEATHER_REGRESSION.md`, `RAID-EVENT-CATALOG-01.jsonl` (mẫu), `RAID-EVENT-CONFIG.json` (đầu file).
**Chưa đọc kỹ / không kiểm:** `RAID-EVENT-ANIMATION-DESIGN.md`, `RAID-EVENT-ANIMATION-MAP.jsonl`, `minimon-stats/*` (chỉ xác nhận `Runtime_js_raid.html` giống hệt `js_raid.html`), tab Google Sheets thật (không đọc, đúng guardrail), dữ liệu Supabase thật (không có quyền truy cập).

## 4. Kiến trúc Raid hiện tại

### 4.1 Lõi mô phỏng (dùng chung)
`Raidengine.js` (GAS) và `vercel-app/src/lib/raid-engine.js` **giống hệt từng byte** (test PARITY xác nhận). JS thuần, RNG mulberry32-kiểu tự viết theo `seed`, không dùng `Math.random`. Máy chủ **không lưu log**: mỗi lần xem/nhận, kết quả được **tính lại từ seed** (`RaidEngine.run`). Hệ quả: sửa Sheet `RaidEvents/RaidConfig/RaidItems/RaidEnemies` trong lúc có run đang chạy sẽ đổi kết quả run đó (chính `Raid.js` dòng 8 cũng cảnh báo).

### 4.2 Lifecycle

| Bước | GAS (`Raid.js`) | Vercel (`route.ts` + SQL) |
|---|---|---|
| info | `raidInfo` → `raidActive_`, `raidView_` | `raidInfo` → `raid_runs` Active, `raidRunView` |
| setup/start | `raidStart` (trong `withLock_`): kiểm `raidActive_`, đúng số Minimon, `assertNotInRoom_`+`hubGuard_`, snapshot `{id,sid,name,level,maxHp,atk,def}`, `appendRow` RaidRun | `raidStart`: `assertNotBusyInRoom`, `assertHubUnlocked`, `assertGcUnlocked`, snapshot cùng dạng, RPC `raid_start_once` (kiểm Active + unique index `raid_runs_one_active_idx`) |
| simulate | `raidCompute_` → `RaidEngine.run` mỗi lần xem | `raidRunView` → `RaidEngine.run` mỗi lần xem |
| log/poll | `raidLog` (client poll 20s khi đang chạy) | không có nhánh `raidLog` riêng; dùng `raidInfo` |
| recall | `raidRecall` ghi `RecallAt` | RPC `raid_recall_once` (row lock, idempotent) |
| completion | suy ra từ thời gian/wipe/recall (`status:'ended'`), **không có trạng thái Completed lưu** | tương tự |
| claim | `raidClaim`: tính daily cap trong sheet `RaidDaily`, ghi nghỉ/XP, `hubApply_` **áp trực tiếp** vào người chơi, set `Claimed` — nhiều thao tác Sheet tuần tự dưới script lock | `raidClaim` tính XP/level/stat tại route, RPC `raid_claim_once` (transaction, row lock, trả `finish_response` + `duplicate:true` khi gọi lại) |
| reload | client `raidLoad` gọi `raidInfo(since)` | tương tự |
| cleanup | không có (run `Claimed` nằm lại trong sheet/bảng) | không có |

Persistence: GAS = sheet `RaidRun` (11 cột) + `RaidDaily` trong file PlayerInfo. Vercel = bảng `raid_runs(run_id, player_id, seed, started_at, duration_sec, auto_pct, squad jsonb, recall_at, status in ('Active','Claimed'), finish_response)` + `raid_daily_items`. **Cả hai chỉ có 2 trạng thái: Active / Claimed.**

### 4.3 Nguồn dữ liệu runtime đọc
Cả hai runtime chỉ đọc 4 tab legacy: `RaidConfig`, `RaidEvents`, `RaidItems`, `RaidEnemies` (`Raid.js:22`, `google-sheets.ts:7,331`) + Config `RaidEnable/RaidMinSec/RaidSquad/RaidHpMul/RaidAtkMul/RaidDefMul`. **Tab `Raid` mới (200 dòng, Enabled=0) không nằm trong danh sách `SHEETS` của `google-sheets.ts` và không được GAS đọc** → hiện chưa có đường nào nối nó vào runtime (đúng như readiness doc mô tả; mapper/validator là việc của RAID-05).
Schema khác hẳn: legacy `Id/Type/Weight/Enabled/Params(k=v;...)/Text/Name`; tab mới `EventID/EventFamily/EffectType/EffectParams(JSON)/...animation`.

### 4.4 Khóa Raid — toàn bộ nơi gọi/kiểm tra

**Raid bị khóa bởi mode khác (chiều "mode khác → Raid"):**

| Runtime | Vị trí | Hành vi |
|---|---|---|
| GAS | `raidStart` → `assertNotInRoom_` (Phòng huấn luyện), `hubGuard_` | chặn Minimon đang ở phòng/vận chuyển, có thưởng Hub chờ nhận, **đang ở pool Global Champion** (`TransportCenter.js:136`) |
| Vercel | `route.ts:941-942` | `assertNotBusyInRoom`, `assertHubUnlocked`, **`assertGcUnlocked`** (`route.ts:362`) |
| Client | `js_raid.html: raidMonReason` → `minimonBusyReason(iid,{training,hub,raid})` | commit `3de0f0b` (16/12) **chỉ bỏ cờ `gc` ở client** |

**Raid khóa mode khác (chiều "Raid → mode khác"):**

| Runtime | Vị trí | Mode bị ảnh hưởng |
|---|---|---|
| GAS | `TrainingRoom.js:224` `assertNotInRoom_` gọi `raidLocked_` | mọi nơi gọi `assertNotInRoom_`: Arena (`Stages.js:112`), Endless (`Endless.js:66`), RPG (`Rpg.js:100`), Training (`Training.js:50,124`), Items (`Items.js:88,412`), Inventory (`:267`), Evolution (`:98`), Global Champion (`GlobalChampion.js:77,134`), Phòng huấn luyện (`TrainingRoom.js:353`) |
| GAS | `TransportCenter.js:137` `hubGuard_` gọi `raidLocked_` | Items (`:307,331,399`), Inventory, Evolution, GC join, Training Room |
| GAS | `Players.js:200,202` | `raidIids_` gộp vào `roomIids`/`busyIids` của bootstrap |
| Vercel | `game-modes.ts:55-67` `assertModeAvailable` (gọi `:463`) | RPG / Static-TS / TD |
| Vercel | `schema.sql:384`, `core-data-migration.sql:590`, `room-training-migration.sql:89` — `room_enter_once` | Phòng huấn luyện (tầng DB) |
| Vercel | `route.ts:1740-1757` | `raidLocks` gộp vào `roomIids` của bootstrap |
| Client | `js_core.html:180` `syncMinimonBusyIds` gộp `raidIids` vào `S.roomIids` | *(đính chính ở RAID-02: `S.roomIids` không có nơi đọc nào; client thực tế chỉ chặn qua `minimonBusyReasons` với cờ training/hub — cờ `raid:true` bị bỏ qua)* |
| Vercel | `route.ts:73,417,489,1082` `assertNotBusyInRoom` | **không** kiểm Raid (chỉ phòng tập) → Arena/Dungeon/Endless trên Vercel hiện không bị Raid chặn |

## 5. Phát hiện về lỗi "Champion Pool" chặn Raid (chỉ ghi nhận, KHÔNG sửa)

- **Nguyên nhân gốc (xác nhận từ source):** Vercel `raidStart` gọi `assertGcUnlocked` (`route.ts:942`), ném `'Minimon này đang ở trong pool Global Champion. Hãy gỡ khỏi pool trước.'` nếu có dòng `gc_pool` `status='Active'` cho `(owner_id, instance_id)`. GAS có cùng hành vi qua `hubGuard_ → gcLocked_`. Commit `3de0f0b` chỉ nới guard ở **client**; server vẫn chặn → client cho chọn, server từ chối.
- Đây là **chủ ý của code hiện tại, không phải bản ghi kẹt**, nhưng **mâu thuẫn trực tiếp** với quy tắc "Raid độc lập với Global Champion".
- **UNKNOWN:** có hay không bản ghi `gc_pool` Active "kẹt" trong Supabase của người chơi bị lỗi — không có quyền truy cập DB. Cần Owner/DB read-only để loại trừ.
- Ngoài GC, `assertHubUnlocked`/`hubGuard_` (thưởng Hub chờ nhận) và guard phòng tập cũng đang chặn Raid; mục nào được giữ là **quyết định của Owner** (xem §9).
- → Thuộc RAID-02.

## 6. Các điểm bị ảnh hưởng bởi Weather

- Đối chiếu `6ae6fab..HEAD`: Weather đã đổi `Code.js` (+506), `js_status.html`, `js_battle.html`, `game-modes.ts`, `google-sheets.ts`, `route.ts`, `TrainingRoom.js`. **Không thay đổi nào trong số đó chạm Raid hoặc logic khóa**: diff `route.ts`/`game-modes.ts`/`google-sheets.ts`/`TrainingRoom.js` chỉ là bỏ hồi PP ở Phòng tập và thêm Stage Type Pool. `grep raid|gc_pool|assertGc` trên diff `route.ts` = 0.
- Blob SHA hiện tại **khớp baseline readiness doc** cho `Raid.js (c339c2b)`, `Raidengine.js (48eb137)`, `js_raid.html (86cb2c8)`, `raid-engine.js (48eb137)`, `schema.sql (37f4623)`, `DamageCore.js (3e706ec)`. Các file `route.ts`, `game-modes.ts`, `google-sheets.ts`, `TrainingRoom.js` có SHA khác baseline nhưng đã xác minh diff không liên quan Raid.
- Snapshot Raid lấy `state.hp/atk/def/...` + `holdItem` + `restUntil`; **không đọc Weather, PP hay Ability** → Weather không tác động tới Raid hiện tại. Raid không gọi Damage Core.
- Không phát hiện phải đánh giá lại phụ thuộc nào. (Lưu ý: tab `Weather` được tải trong `SHEETS`, nhưng Raid không dùng.)

## 7. Behavior matrix

Trạng thái chỉ dựa trên source đã đọc/test đã chạy, không suy từ tên hàm hay UI. "GAS/VC" = GAS / Vercel.

| # | Cơ chế | GAS | VC | Bằng chứng |
|---|---|---|---|---|
| 1 | Mô phỏng tất định theo seed | IMPLEMENTED | IMPLEMENTED | `Raidengine.js` `rngNew`; test DETERMINISM (40 seed), không gọi `Math.random` |
| 2 | Log theo thứ tự, mỗi event có step/t | IMPLEMENTED | IMPLEMENTED | `simulate()`; test LOG |
| 3 | Event Log là nguồn sự thật duy nhất | **PARTIAL** | **PARTIAL** | log tính lại từ seed + sheet (không lưu); không có `runId/rolls/dataVersion/resolverVersion` trong entry; đổi catalog đổi kết quả (test) |
| 4 | Replay ổn định sau khi sửa catalog | NOT IMPLEMENTED | NOT IMPLEMENTED | test DETERMINISM catalog change; không có version |
| 5 | Snapshot Minimon lúc start | PARTIAL | PARTIAL | lưu `{id,sid,name,level,maxHp,atk,def}`; **chưa** có moves/type/satk/sdef/spe/ability/held-item/catalog version; atk/def là trung bình gộp ATK+SATK |
| 6 | HP Raid-local (không ghi HP chung) | IMPLEMENTED | IMPLEMENTED | HP chỉ nằm trong `S.squad` của engine; không có ghi HP vào kho |
| 7 | Không đổi rest/XP/level/stat chung | **NOT IMPLEMENTED (vi phạm)** | **NOT IMPLEMENTED (vi phạm)** | GAS `raidClaim` ghi cột 20-21 (rest) + `hubApply_`/`awardXp_`; VC `raidClaim` + `raid_claim_once` ghi `level/experience/state` |
| 8 | Chỉ thưởng Gold + Items (không XP) | **NOT IMPLEMENTED (vi phạm)** | **NOT IMPLEMENTED (vi phạm)** | engine `S.exp += exp`, `expPerLv`; test KNOWN_VIOLATION; claim đổi XP→candy (`xp_remainder`) |
| 9 | Reward chờ nhận qua Hub | NOT IMPLEMENTED | NOT IMPLEMENTED | GAS `hubApply_` áp **thẳng**; VC RPC cộng thẳng `players.gold`/`player_items`; không tạo dòng `reward_hub` Pending |
| 10 | Claim một lần (idempotent) | PARTIAL | IMPLEMENTED | VC: row lock + `status` + `duplicate:true`; GAS: dưới `withLock_`, trạng thái chỉ set **sau cùng** → lỗi giữa chừng có thể ghi trùng khi thử lại (readiness §2.7); **chưa có test chạy thật** |
| 11 | Một run Active mỗi người chơi | IMPLEMENTED | IMPLEMENTED | GAS `raidActive_` trong `withLock_`; VC unique index + RPC |
| 12 | Chống start đồng thời | IMPLEMENTED | IMPLEMENTED | `withLock_` / unique index (**chưa test đồng thời thật**) |
| 13 | Trạng thái Completed / Pending / Claimed tách biệt | NOT IMPLEMENTED | NOT IMPLEMENTED | chỉ `Active`/`Claimed` |
| 14 | Raid độc lập với mode khác (không bị chặn) | NOT IMPLEMENTED | NOT IMPLEMENTED | §4.4, §5 |
| 15 | Raid không chặn mode khác | NOT IMPLEMENTED | PARTIAL | GAS chặn ≥10 điểm; VC chặn RPG/TS/TD + room SQL, **không** chặn Arena/Dungeon/Endless |
| 16 | Đối thủ là Minimon thật (ID/stat/type/move/sprite) | NOT IMPLEMENTED | NOT IMPLEMENTED | `RaidEnemies` chỉ có `Name`; công thức chung `hpBase+hpPerLv*lv`; test KNOWN_GAP |
| 17 | Combat dùng Move/TypeChart/Damage Core | NOT IMPLEMENTED | NOT IMPLEMENTED | engine không tham chiếu; test KNOWN_GAP (đổi satk/types/moves không đổi log) |
| 18 | Event non-combat (item/heal/damage/buff/lose_loot/revive/nothing) | IMPLEMENTED (legacy) | IMPLEMENTED (legacy) | `handlers`; mới có 8 loại legacy, **chưa** có 10 family của catalog 200 |
| 19 | Đọc tab `Raid` (200 event) | NOT IMPLEMENTED | NOT IMPLEMENTED | `SHEETS` không có `Raid`; GAS không đọc |
| 20 | Bỏ qua event disabled / weight ≤ 0 | IMPLEMENTED | IMPLEMENTED | `expand()`; test |
| 21 | Lịch đi/về 2 chiều, số event bằng nhau | NOT IMPLEMENTED | NOT IMPLEMENTED | engine 1 cửa sổ, interval mặc định 60s (design đề xuất 120s) |
| 22 | Auto-recall theo HP% | IMPLEMENTED | IMPLEMENTED | `simulate()` `autoRecallHpPct`; test |
| 23 | Daily cap vật phẩm | IMPLEMENTED | IMPLEMENTED | `RaidDaily` / `raid_daily_items`; chưa test chạy |
| 24 | Wipe giữ lại `lootKeepOnWipe` loot | IMPLEMENTED (legacy) | IMPLEMENTED (legacy) | test LEGACY; quy tắc "mất thưởng khi wipe" **chưa được Owner duyệt** |
| 25 | Canvas/animation đọc log | PARTIAL | PARTIAL | `js_raid.html` có Canvas + Adv* asset (Forest/Bridge/Cave); địch hiển thị bằng **emoji** qua regex tên (`fogFoe`); chưa có Full/Summary/Skip — **chưa chạy trình duyệt** |
| 26 | Full / Summary / Skip | UNKNOWN | UNKNOWN | không tìm thấy trong grep `js_raid.html`; chưa mở UI |
| 27 | Raid dùng Damage Core | NOT IMPLEMENTED | NOT IMPLEMENTED | không có tham chiếu |
| 28 | Đồng nhất kết quả GAS ↔ Vercel | IMPLEMENTED (engine) | IMPLEMENTED (engine) | engine giống byte; **snapshot/claim khác nhau** (GAS ghi rest vào sheet; VC dùng `growStats`+`Math.random` cho gains) |
| 29 | Dọn dẹp / lưu trữ run cũ | NOT IMPLEMENTED | NOT IMPLEMENTED | không có cleanup |

Phát hiện phụ: Vercel `raidClaim` dùng `Math.random()` để roll stat gain khi lên cấp (`route.ts:1028`) → không tất định, sẽ biến mất khi bỏ XP ở RAID-03.

## 8. Test đã tạo và kết quả

Thư mục `tests/raid/` (tách hoàn toàn khỏi test Damage Core; không `require` file test nào khác):
- `harness.cjs` — runner không dừng ở lỗi đầu tiên, in PASS/FAIL/tổng, exit code ≠ 0 khi có FAIL.
- `fixtures.cjs` — dữ liệu **tổng hợp** (tên `TEST_*`), không phải dữ liệu game, không phải đề xuất cân bằng.
- `RaidEngine.selftest.cjs` — 71 test (1 parity + 35 test × 2 engine: GAS và Vercel).

Chạy: `node tests/raid/RaidEngine.selftest.cjs` (không cần cài gói, không cần mạng).

| Nhóm | Nội dung | Kết quả |
|---|---|---|
| PARITY | GAS/Vercel engine giống byte | PASS |
| DETERMINISM | cùng seed ⇒ cùng kết quả (40 seed, parse mới mỗi lần); không dùng `Math.random`; đổi seed ⇒ log khác; seed số = chuỗi; đổi catalog ⇒ đổi log | PASS |
| LOG | step 1..n, `t = step×interval`; shape legacy (không có runId/rolls/version); HP trong `[0,maxHp]`; chỉ chọn event enabled; loot nguyên dương; log một phần là tiền tố của log đầy đủ; status running/ended; recall; wipe; auto-recall | PASS |
| CHARACTERIZATION | wipe giữ `floor(qty×keep)`; `[KNOWN_VIOLATION→RAID-03]` EXP còn tồn tại; `[KNOWN_GAP→RAID-04]` combat bỏ qua move/type/satk, địch là tên chung; hằng số mặc định; type lạ → `nothing`; trọng số địch ÷ level | PASS |
| EDGE | sheet rỗng/null; dòng thiếu Id/Type; weight 0/âm/chữ; dấu phẩy thập phân; squad rỗng; duration < interval; clamp `maxDurationSec`; stat thiếu → mặc định; Params hỏng; pool vật phẩm thiếu; input bị `deepFreeze` không bị ghi; không rò trạng thái giữa các lần chạy | PASS |
| EDGE `[KNOWN_GAP]` | pool event rỗng ⇒ `TypeError: Cannot read properties of undefined (reading 'ev')` thay vì lỗi có kiểm soát | PASS (ghim hành vi lỗi hiện tại) |

**Tổng: 71 PASS / 0 FAIL.** Các test gắn thẻ `KNOWN_VIOLATION` / `KNOWN_GAP` **cố ý ghim hành vi sai hiện tại** để các gói sau đảo chiều có chủ đích — khi sửa, test đó sẽ FAIL và phải cập nhật cùng thay đổi.

**Kiểm tra độ nhạy của test (mutation, trên bản sao ở scratchpad, không ảnh hưởng repo):**
`Math.random` thay RNG → 14 FAIL; bỏ cờ `enabled` → 6 FAIL; lệch `t` 1 giây → 2 FAIL; bỏ cộng EXP → 2 FAIL (đúng thẻ KNOWN_VIOLATION); lệch 1 dòng giữa 2 engine → 1 FAIL (PARITY). Bộ test phát hiện được cả 5 lỗi cố ý.

**Test hiện có (chạy để đối chứng, không phải acceptance của Raid):**
`DamageCore.selftest.cjs` OK · `OtherModesDamageRegression.selftest.cjs` OK · `WeatherRegression.selftest.cjs` OK · **`ArenaDamageRegression.selftest.cjs` FAIL** — assertion "Arena/status/simulation browser scripts parse" (`:26`). **Lỗi có sẵn trên `main` sạch** (đã xác minh bằng `git stash`), không do RAID-01, không liên quan Raid; chưa điều tra nguyên nhân.

**NOT RUN (không có đủ điều kiện, KHÔNG được coi là PASS):**
- Test persistence/claim của GAS (cần Apps Script + PlayerInfo sheet).
- Test SQL/RPC (`raid_start_once`, `raid_claim_once`) và API Vercel — cần Supabase.
- Test đồng thời (concurrent start/claim) thật.
- Chạy trình duyệt / UI `js_raid.html`, hiệu năng mobile.
- Gameplay thật trên GAS và Vercel.
- Test chéo mode hai chiều ở tầng service/API/SQL (mới có bản đồ tĩnh).

## 9. Rủi ro và quyết định cần Owner duyệt

1. **Raid hiện vi phạm 3 quy tắc đã duyệt** (XP, Hub-pending, độc lập mode) ở cả hai runtime — cần RAID-02/03.
2. **Guard nào còn lại khi Raid độc lập?** Quy tắc nói Raid không bị chặn bởi Arena, 1vs1, GC, RPG, Dungeon, TD, Static/TS, Training Room, Hub. Hiện đang chặn bởi: phòng tập/vận chuyển, thưởng Hub chờ nhận, pool GC. Readiness §4 ghi "không nới ràng buộc không liên quan (vd Minimon đang trong Training Room) trừ khi quy tắc độc lập đòi hỏi đúng hành vi đó". **Cần Owner xác nhận:** với Minimon đang ở Phòng huấn luyện (hoặc đang vận chuyển), Raid có được dùng không?
3. **Một Minimon dùng đồng thời ở nhiều mode** (TASK-0024 §A1, §I): cách đối soát HP/rest ghi bền ở các mode khác chưa được định nghĩa; **không được tự chọn last-write-wins**. Do Raid-local HP và snapshot bất biến, rủi ro phần lớn nằm ở chiều ngược lại (mode khác ghi rest/HP khi Minimon đang trong Raid) — cần quyết định.
4. **Log không lưu + tính lại từ sheet:** sửa catalog khi run đang chạy đổi kết quả. Cần quyết định lưu log/`dataVersion` (ảnh hưởng schema, RAID-03/05).
5. **GAS claim không nguyên tử** (ghi tuần tự nhiều sheet) — cần thiết kế ledger/khôi phục trước khi sửa.
6. **Trạng thái run:** chỉ Active/Claimed; một run chưa nhận chặn run mới. Cần Owner duyệt vòng đời Completed → Pending Hub → Claimed và việc run mới có bị chặn khi thưởng chưa nhận hay không.
7. **Lỗi có sẵn ngoài phạm vi:** `ArenaDamageRegression.selftest.cjs` đang FAIL trên `main`.
8. **Dữ liệu thật chưa kiểm:** không loại trừ được bản ghi `gc_pool` Active kẹt; không biết dữ liệu `RaidEvents` thật (số dòng, tổng trọng số) — nên Owner cung cấp ảnh chụp read-only nếu cần baseline cân bằng.
9. Các quyết định cân bằng (interval 120s, outbound/return, trọng số, thưởng, cap, low-level protection…) **vẫn do Owner chốt** theo readiness §6; RAID-01 không điền số nào.

## 10. Đề xuất phạm vi chính xác cho RAID-02 — "Tách Raid khỏi khóa liên mode"

**Trong phạm vi (sau khi Owner duyệt mục 2, 3, 6 ở trên):**
1. **Chiều mode khác → Raid:** bỏ khỏi `raidStart` các guard không thuộc Raid: `assertGcUnlocked` (Vercel `route.ts:942`) và nhánh `gcLocked_` trong `hubGuard_` khi gọi từ Raid (GAS); với `assertHubUnlocked`/`assertNotBusyInRoom`/`assertNotInRoom_` thì **chỉ đổi theo quyết định của Owner** (mục 2). Đồng bộ client `raidMonReason` (bỏ cờ `training`/`hub` tương ứng).
2. **Chiều Raid → mode khác:** gỡ `raidLocked_` khỏi `assertNotInRoom_` (`TrainingRoom.js:224`) và `hubGuard_` (`TransportCenter.js:137`); gỡ `raidIids_` khỏi `roomIids/busyIids` (`Players.js:200-202`); gỡ nhánh Raid trong `assertModeAvailable` (`game-modes.ts:56-67`); gỡ điều kiện Raid trong `room_enter_once` (3 file SQL — **cần migration SQL, phải chạy thủ công bởi Owner**); gỡ `raidLocks` khỏi `roomIids` ở bootstrap Vercel (`route.ts:1740-1757`) và `raidIids` khỏi `syncMinimonBusyIds` (`js_core.html:180`); cập nhật bản sao `minimon-stats/Runtime_js_core.html` nếu là bản sinh từ nguồn.
3. **Giữ nguyên** và thêm test cho khóa riêng của Raid: một run Active/người chơi, start đồng thời, claim trùng.
4. **Test chéo hai chiều** (service/API/SQL) cho Arena, 1vs1, GC (pool và trận riêng), RPG, Dungeon, TD, Static/TS, Training Room, Hub — viết trước khi sửa, đo trên cả GAS và Vercel; ghi NOT RUN rõ ràng nơi không chạy được.

**Ngoài phạm vi RAID-02:** XP/Hub/snapshot (RAID-03), combat thật (RAID-04), catalog (RAID-05), lịch/cân bằng (RAID-06), Canvas (RAID-07). Không sửa Damage Core, không đổi dữ liệu Sheets/Config. Không nới ràng buộc nào của mode khác ngoài những gì quy tắc độc lập đòi hỏi.

**Điều kiện để bắt đầu RAID-02:** Owner trả lời mục 2, 3 và 6; Owner tự chạy migration SQL; xác nhận có thể truy cập Supabase/GAS để chạy test persistence (nếu không, các hạng mục đó ghi NOT RUN).
