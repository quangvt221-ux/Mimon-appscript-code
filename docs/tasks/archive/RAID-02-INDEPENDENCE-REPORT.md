# RAID-02 — Tách Raid khỏi khóa liên mode (báo cáo handoff)

**Trạng thái:** HOÀN THÀNH phần code + test tĩnh/sandbox. Chưa chạy trên GAS thật, Supabase thật hay trình duyệt. Dừng tại đây chờ Owner; không tự sang RAID-03.
**Branch:** `feature/raid-01-audit-tests` (một branch chung cho mọi gói Raid theo yêu cầu của Owner). Không merge, không deploy.

## 1. Quyết định của Owner áp dụng (20/12/2026)

1. Raid **không bị giới hạn bởi bất kỳ thứ gì**: không bị Training Room, Hub, Global Champion, mode khác chặn.
2. HP chỉ dùng cho RPG.
3. Run mới chỉ bắt đầu khi đã nhận thưởng run trước.
4. Mọi gói Raid dùng chung một branch.

Cách mình hiểu (nếu sai xin báo): "không bị giới hạn" nghĩa là không còn **ràng buộc từ trạng thái của mode khác**. Cấu hình của chính Raid (`RaidEnable`, `RaidSquad`, `RaidMinSec`, trần thời lượng) và khóa run của Raid được giữ nguyên.

## 2. Thay đổi

### Chiều "mode khác → Raid" (Raid start không còn bị chặn)
| Runtime | File | Thay đổi |
|---|---|---|
| GAS | `Raid.js` `raidStart` | bỏ `assertNotInRoom_` + `hubGuard_` (Phòng huấn luyện, vận chuyển, Hub chờ nhận, pool Global Champion) |
| Vercel | `route.ts` `raidStart` | bỏ `assertNotBusyInRoom`, `assertHubUnlocked`, `assertGcUnlocked` — **đây là nguyên nhân lỗi "đang Champion Pool"** |
| Client | `js_raid.html` `raidMonReason` | không còn hỏi `minimonBusyReason` (chỉ còn kiểm tra Minimon còn trong kho / đang xử lý) |

### Chiều "Raid → mode khác" (Raid không còn chặn ai)
| Runtime | File | Thay đổi |
|---|---|---|
| GAS | `Raid.js` | xóa `raidIids_`, `raidLocked_` |
| GAS | `TrainingRoom.js` `assertNotInRoom_`, `TransportCenter.js` `hubGuard_` | bỏ dòng kiểm `raidLocked_` |
| GAS | `Players.js` `bootstrap` | bỏ `raidLocks`, `raidIids` khỏi `busyIids`/payload |
| Vercel | `game-modes.ts` `assertModeAvailable` | bỏ truy vấn `raid_runs` (RPG/Static/TD) |
| Vercel | `route.ts` bootstrap | bỏ truy vấn `raid_runs`, `raidLocks`, `raidIids` |
| SQL | `room_enter_once` ở `schema.sql`, `core-data-migration.sql`, `room-training-migration.sql` | bỏ điều kiện Raid; **giữ** điều kiện Arena Active |
| Client | `js_core.html` | bỏ `raidIids` khỏi `syncMinimonBusyIds`, `applyBoot`, `bootSig`; xóa `isRaidLocked`; `js_raid.html` thôi ghi `S.raidIids` |

File mới: `vercel-app/supabase/raid-independence-migration.sql` (chỉ chứa `room_enter_once` mới, chạy lại được).

### Giữ nguyên (khóa riêng của Raid)
Một run Active mỗi người chơi, từ chối start khi run trước chưa nhận (`raidActive_` ở GAS; `raid_start_once` + unique index `raid_runs_one_active_idx` ở Vercel), claim idempotent (`raid_claim_once`, `duplicate:true`). Đúng quy tắc 3 của Owner nên không cần đổi.

### Không đổi (các quy tắc không liên quan Raid, vẫn có hiệu lực cho mode khác)
Phòng tập/vận chuyển chặn các mode khác; Hub chờ nhận và pool GC chặn thả/tiến hóa/dùng vật phẩm; Arena Active chặn vào Phòng tập.

## 3. Test

`node tests/raid/RaidIndependence.selftest.cjs` → **28 PASS / 0 FAIL / 0 SKIP**.
Đã viết test trước và chạy trên code cũ: 10 PASS / 18 FAIL (các test PASS khi đó là nhóm "quy tắc không liên quan vẫn còn" và "khóa riêng của Raid"). Sau khi sửa: 28 PASS.

| Nhóm | Cách chạy | Kết quả |
|---|---|---|
| LEAK (10 test) | quét nguồn: không còn `raidLocked_/raidIids_/raidIids/raidLocks/isRaidLocked/activeRaid`; file GAS không phải Raid không nhắc "raid"; `raid_runs` chỉ xuất hiện trong 4 nhánh raid của `route.ts`; `room_enter_once` ×3 không nhắc raid nhưng còn `training_rooms` + `arena_runs` | PASS |
| START (3) | GAS `raidStart` chạy thật trong `node:vm` với mọi guard bị "gài" ném lỗi: vẫn thành công, không gọi guard nào; nhánh Vercel không còn guard chéo | PASS |
| GUARD (6) | `assertNotInRoom_`, `hubGuard_` (GAS, vm) và `assertModeAvailable` (Vercel, chạy bằng `node --experimental-strip-types` với db giả): không bị đội Raid ảnh hưởng, **vẫn từ chối** Phòng tập / vận chuyển / Hub chờ / pool GC | PASS |
| OWN-LOCK (9) | start lần 2 bị từ chối khi run trước chưa nhận (vm); SQL còn kiểm Active + unique index + `Active/Claimed`; claim idempotent | PASS |

Độ nhạy: đưa lại `raidLocked_` vào `assertNotInRoom_` → 3 FAIL; đưa lại guard GC vào `raidStart` Vercel → 1 FAIL; bỏ kiểm run Active ở GAS → 2 FAIL; `raid_runs` quay lại trong `room_enter_once` → 1 FAIL; sửa không liên quan → vẫn 28 PASS.

Kiểm tra khác: `RaidEngine.selftest` 71 PASS; `DamageCore`, `OtherModesDamageRegression`, `WeatherRegression` OK; `ArenaDamageRegression` **FAIL — lỗi có sẵn trên `main`, không đổi so với RAID-01**. Cú pháp: `node --check` 4 file GAS; script trong `js_core.html`/`js_raid.html` parse được; `route.ts` và `game-modes.ts` không có lỗi cú pháp TypeScript (chỉ kiểm cú pháp, **chưa** type-check toàn dự án vì chưa cài dependency); `build-client.mjs` chạy được và `game.html` sinh ra không còn `raidIids`.

**NOT RUN:** GAS thật (dán file + chạy), Supabase thật (migration + RPC), API Vercel thật, trình duyệt/UI, gameplay hai chiều từng mode, test đồng thời. Test chéo ở trên chỉ chứng minh **guard không còn chặn**, không chứng minh từng mode chạy đúng khi Minimon đang trong Raid.

## 4. Rủi ro cần Owner biết

1. **Không nên đưa riêng RAID-02 lên môi trường chơi thật.** Claim hiện tại vẫn ghi XP/level/stat/rest lên Minimon (RAID-03 sẽ bỏ). Trước đây khóa Raid ngăn mode khác động vào Minimon đó; giờ mode khác sửa Minimon trong lúc Raid chạy, rồi claim ghi đè từ dữ liệu đã đọc trước đó (Vercel: `route.ts` đọc, tính, rồi RPC ghi `level/experience/state`) → có thể mất cập nhật. RAID-03 xóa nguyên nhóm ghi này nên rủi ro biến mất; đề nghị làm RAID-03 ngay sau và deploy cùng nhau.
2. **"HP chỉ dùng cho RPG" chưa được thực thi hết**: `raidStart` (cả GAS lẫn Vercel) vẫn nhân chỉ số với hệ số nghỉ (`restUntil`) lúc snapshot, và claim vẫn đặt trạng thái nghỉ. Mình **không** đổi trong RAID-02 vì thuộc RAID-03 (snapshot + settlement). Cần Owner xác nhận: snapshot Raid có bỏ hẳn hệ số nghỉ không?
3. **Hành vi mới được phép:** Minimon đang trong Raid nay có thể bị thả, tiến hóa, dùng vật phẩm, vào Phòng tập, vào Arena/RPG/GC. Run không bị ảnh hưởng (snapshot nằm trong run). Claim an toàn khi Minimon đã bị thả: GAS bỏ qua dòng không tìm thấy (`findInstRow_ < 0`), Vercel chỉ tạo `units` cho Minimon còn sở hữu.
4. **Chưa kiểm** bản ghi `gc_pool` Active "kẹt" trên Supabase thật. Sau thay đổi này việc đó không còn chặn Raid, nên không cần xử lý cho Raid.

## 5. Việc Owner cần làm để áp dụng (nếu muốn thử)

- **Vercel/Supabase:** chạy `vercel-app/supabase/raid-independence-migration.sql` một lần trong SQL Editor; deploy code (build tự sinh `game.html`).
- **GAS:** dán 6 file `Raid.js`, `Players.js`, `TrainingRoom.js`, `TransportCenter.js`, `js_core.html`, `js_raid.html`. Dán thiếu file không gây lỗi (các chỗ gọi cũ đều có `typeof ... === 'function'` hoặc nằm trong `try/catch`), chỉ là Raid còn bị chặn theo kiểu cũ ở những chỗ chưa được thay. Lý do chính thức "đã đổi xong" chỉ đúng khi dán đủ cả 6 file. *(Suy luận từ source, chưa thử dán thật.)*
- Không đổi Sheet/Config.

## 6. Còn sót, cố ý chưa làm

- Cờ `raid:true` truyền cho `minimonBusyReason` ở `js_gc.html`, `js_rpg.html`, `js_train.html`, `js_ui.html`: **vô hiệu sẵn** (hàm không có nhánh Raid), để nguyên theo nguyên tắc sửa tối thiểu; có thể dọn sau.
- Các bản sao Balance Lab `minimon-stats/Runtime_js_*.html`, `Arena_js_*.html` chưa đồng bộ (chỉ là mã client, không có server; không ảnh hưởng Raid thật).
- Chưa đụng `RaidEvents` / tab `Raid` mới (RAID-05).

## 7. Đề xuất phạm vi RAID-03 (chưa bắt đầu)

Snapshot bất biến đầy đủ; bỏ toàn bộ XP/level/stat/rest ghi từ Raid (cả `hubApply_`/`awardXp_`, `raid_claim_once`, `route.ts` raidClaim); thưởng chỉ Gold + Items, vào Trung tâm vận chuyển ở trạng thái chờ nhận; thiết kế claim nguyên tử/khôi phục cho GAS; trạng thái run Completed → Pending → Claimed. Quy tắc "run mới chỉ khi đã nhận thưởng" của Owner cần được định nghĩa lại theo trạng thái nào được tính là "đã nhận" khi thưởng nằm ở Hub (nhận ở Hub hay nhận ở màn Raid?) — **câu hỏi cho Owner trước RAID-03**.

---

## 8. Cập nhật 20/12/2026 (sau đồng bộ `origin/main`) — bằng chứng bổ sung

*Báo cáo theo `AI_MANAGEMENT/HANDOFF_REPORT_TEMPLATE.md` nằm ở [TASK-0024 §10](TASK-0024-LICH-SU.md); mục này chỉ bổ sung vào báo cáo RAID-02 gốc.*

- **Git:** đã merge `origin/main@cec177d` vào branch bằng `966abf7` (không conflict; 27 commit chỉ sửa tài liệu). Merge không đổi dòng code nào. Branch không còn diverged. Không có branch/worktree khác.
- **Test chạy lại sau merge:** `RaidEngine` 71 PASS / 0 FAIL; `RaidIndependence` 28 PASS / 0 FAIL / 0 SKIP.
- **Mới — SQL chạy trên PostgreSQL thật qua PGlite:** `tests/raid/runtime/RaidSql.pglite.runtime.cjs`, 30 kiểm tra PASS trên 3 biến thể (schema cũ, schema cũ + migration, schema mới). Xác nhận: schema cũ từ chối, schema mới/migration cho phép Minimon trong đội Raid Active vào Phòng tập; quy tắc Phòng tập/Arena giữ nguyên; khóa riêng của Raid và claim idempotent hoạt động; **migration áp dụng được lên schema cũ**. Không phải Supabase; không kiểm đồng thời.
- **Mới — type-check:** `tsc --noEmit` toàn `vercel-app` (bản sao sạch, `npm ci`) exit 0; baseline cũng exit 0. Thay thế câu "chưa type-check toàn dự án" ở §3. Chưa `next build`.
- **Vẫn NOT RUN:** GAS thật, Supabase thật (migration chưa chạy), API Vercel, trình duyệt, gameplay chéo mode, test đồng thời.
- Kế hoạch kiểm thử runtime, checklist RT-01…RT-21, mâu thuẫn tài liệu/source và câu hỏi chờ Owner: xem TASK-0024 §10.5–10.7.
