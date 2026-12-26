# TASK-0024 — Hoàn thiện Raid

- **Issue:** [#53](https://github.com/quangvt221-ux/Mimon-appscript-code/issues/53)
- **Trạng thái:** IN PROGRESS — RAID-01 hoàn tất; RAID-02 code + static/sandbox tests hoàn tất trên branch, chờ kiểm thử môi trường thật và Owner nghiệm thu.
- **Target:** GAS/main; Vercel nếu có route/runtime tương ứng. Branch thực hiện: `feature/raid-01-audit-tests` (đã đồng bộ `origin/main@cec177d` bằng merge `966abf7`; ahead 3 / behind 0 tại thời điểm đồng bộ; chưa merge/deploy).

## Cập nhật tiến độ — 20/12/2026

- TASK-0025 Weather đã được Owner xác nhận hoàn thành; execution gate của Raid đã được gỡ. Gameplay acceptance của Weather vẫn được ghi riêng là NOT RUN trong hồ sơ TASK-0025.
- **RAID-01:** Claude1 hoàn thành source/contract audit và deterministic test harness. `node tests/raid/RaidEngine.selftest.cjs`: **71 PASS / 0 FAIL**. Báo cáo: [RAID-01-AUDIT-REPORT.md](https://github.com/quangvt221-ux/Mimon-appscript-code/blob/feature/raid-01-audit-tests/docs/tasks/RAID-01-AUDIT-REPORT.md).
- **RAID-02:** branch hiện tại cũng chứa thay đổi tách Raid khỏi khóa liên mode và báo cáo [RAID-02-INDEPENDENCE-REPORT.md](https://github.com/quangvt221-ux/Mimon-appscript-code/blob/feature/raid-01-audit-tests/docs/tasks/RAID-02-INDEPENDENCE-REPORT.md). Báo cáo ghi **28 PASS / 0 FAIL / 0 SKIP** cho static/sandbox tests. Chưa chạy GAS thật, Supabase thật, API Vercel thật, browser/UI, gameplay chéo mode hoặc test đồng thời. Migration SQL chưa được xác nhận đã chạy.
- Git (cập nhật sau đồng bộ, xem §10.3): đã merge `origin/main` vào branch, không còn diverged; branch chứa 2 báo cáo, các test suite + fixtures/harness và các sửa đổi GAS/Vercel/SQL của RAID-02. Không merge vào main, không deploy.
- **Phạm vi chấp nhận hiện tại:** RAID-01 có thể xem là hoàn thành ở mức audit + harness theo báo cáo; RAID-02 mới hoàn thành code, test sandbox và kiểm tra SQL trên PostgreSQL (PGlite), chưa được nghiệm thu runtime thật (§10.4–10.5). TASK-0024 chưa hoàn thành tổng thể.

## Quy ước làm việc bắt buộc theo chỉ đạo Owner — 20/12/2026

### Một branch duy nhất
- Toàn bộ TASK-0024 Raid sử dụng duy nhất branch `feature/raid-01-audit-tests`.
- Không tạo branch mới/branch con/worktree khác cho RAID-02, RAID-03 hoặc QA/fix; không chia PR theo gói.
- Claude1 tiếp tục làm việc trên branch này. Các AI khác chỉ review/phân tích khi được yêu cầu.
- Branch đã diverged khỏi `main` do các commit tiến độ được cập nhật trên main. Trước khi code tiếp, Claude1 phải fetch và đồng bộ `origin/main` vào chính branch này (ưu tiên merge, không reset/force-push). Nếu conflict, dừng và báo Owner. *(Đã thực hiện 20/12/2026, không conflict — §10.3.)*
- Không merge branch Raid vào `main`, không tạo PR, deploy GAS/Vercel, chạy migration production hoặc thay đổi Sheets/Config nếu chưa được Owner cho phép. Việc merge `origin/main` vào branch Raid hiện tại chỉ nhằm đồng bộ lịch sử và không phải merge phát hành.

### Quy định cập nhật yêu cầu và tiến độ
- Mọi yêu cầu Raid mới phải được ghi vào chính tài liệu này **trước khi triển khai**: mục tiêu, phạm vi, file dự kiến, giới hạn, tiêu chí nghiệm thu và trạng thái.
- Cập nhật dòng TASK-0024 trong `docs/tasks/TASK_REGISTER.md` để phản ánh trạng thái mới.
- Sau mỗi giai đoạn, cập nhật tại đây: kết quả, commit, file thay đổi, lệnh/test và PASS/FAIL/NOT RUN, kiểm thử runtime, rủi ro, quyết định còn chờ Owner.
- Dùng Issue #53 để thông báo mốc bàn giao; không để yêu cầu hoặc quyết định chỉ tồn tại trong chat.
- RAID-01/02/03 là các giai đoạn của TASK-0024, không phải TASK độc lập và không cần branch riêng.

### Chỉ dẫn tiếp tục cho Claude1
1. Đọc theo thứ tự: `README.md`; `AI_MANAGEMENT/AI_WORK_RULES.md`; `AI_MANAGEMENT/HANDOFF_REPORT_TEMPLATE.md`; `docs/tasks/TASK_REGISTER.md`; toàn bộ `docs/tasks/TASK-0024.md`; `docs/tasks/TASK-0024-RAID-COMBAT-AND-EVENTS.md`; `docs/tasks/RAID-CODING-READINESS.md`; hai báo cáo RAID-01/02 trên branch hiện tại; sau đó đọc các file source được các báo cáo trích dẫn.
2. Kiểm tra branch, working tree, remote và commit; đồng bộ main vào đúng branch hiện tại như quy định trên.
3. Không làm lại RAID-01. Giữ báo cáo 71 PASS và 28 PASS như bằng chứng đã có; chạy lại khi có lý do hoặc sau thay đổi ảnh hưởng.
4. Trước khi bắt đầu giai đoạn tiếp theo, đề xuất phạm vi/tiêu chí trong TASK-0024 và chờ Owner xác nhận nếu có thay đổi gameplay, số liệu cân bằng, phần thưởng hoặc quy tắc chưa được duyệt.
5. Chưa bắt đầu RAID-03 cho tới khi Owner review/cho phép tiếp tục sau kiểm thử RAID-02 runtime.

## Mục tiêu
Hoàn thiện **Raid** theo từng cơ chế chơi, dựa trên engine và lifecycle thực tế của mode. Không mặc định sao chép hành vi Arena hoặc mode khác.

## Checklist
- [ ] Map lifecycle: enter/setup/start/tick-turn/victory-defeat/reward/save-load/exit/cleanup.
- [ ] Map engine, functions, data Sheets, API/service dependencies, state ownership and persistence.
- [ ] Inventory mechanics currently implemented, partial, missing, unknown; attach file/function evidence.
- [ ] Audit Damage Core integration and mode-specific damage/defense path: Physical/Special/True/Fixed, Critical, Shield, Armor, Reflect, Thorn, HP-/HPO-, DOT, KO, batch/event order where applicable.
- [ ] Audit MoveEffect/status, abilities, items, targeting, movement/pathing, AI, cooldown/resource, Boss/enemy, rewards/progression and UI as relevant to this mode.
- [ ] Compare GAS and Vercel behavior separately where both runtimes exist.
- [ ] Propose ordered small mechanics tasks and acceptance tests; obtain Owner approval for any rule/design change.
- [ ] Implement only approved mechanics; test persistence, reward/data integrity, cleanup and cross-mode regressions.

## Acceptance
1. Source-backed mode map and feature support matrix.
2. Each implemented mechanic has approved rule, files/functions, runtime and acceptance criteria.
3. Relevant unit/parser/integration tests PASS.
4. Actual gameplay test in this mode PASS; NOT RUN remains explicit.
5. Regression PASS for shared systems affected; no duplicate/missing HP, currency, items, XP, rewards or turns.
6. GAS/Vercel results reported separately; Owner acceptance recorded.

## Non-goals / guardrails
- No invented rules, IDs, stats, costs, rates, rewards or cooldowns.
- No silent change to Damage Core formula or MoveEffect grammar.
- No broad refactor before architecture discovery.
- No merge/deploy/publish without explicit Owner approval.

## Report
Use `AI_MANAGEMENT/HANDOFF_REPORT_TEMPLATE.md`; record base SHA, branch, files/functions, confirmed/unknown rules, PASS/FAIL/NOT RUN, gameplay evidence, risks and PR/deployment status.

---

## Raid expansion plan — independence, rewards, adventure visuals and events

> **Execution gate (đã gỡ ngày 20/12/2026):** Owner đã xác nhận TASK-0025 Weather hoàn thành. Có thể tiếp tục các gói Raid theo thứ tự và phạm vi được duyệt. Việc gỡ gate không đồng nghĩa chấp thuận merge/deploy; mọi thay đổi runtime vẫn cần kiểm thử và phê duyệt riêng.

### A. Core gameplay rules — Owner requirements

#### A1. Raid is fully independent from every other mode
- Raid must neither block nor be blocked by Arena, 1vs1, Global Champion, RPG, Dungeon, TD, Static/TS, Training Room, Hub and other modes.
- Remove Raid participation from shared/global "busy Minimon" state and cross-mode availability decisions, where those states create unintended coupling.
- Keep a dedicated Raid-internal lock: prevent duplicate active runs, concurrent starts, duplicate settlement and invalid repeated claims.
- A Raid run must use its own immutable run snapshot; other modes must not mutate the Raid run's combat inputs or progress.
- Define explicitly how the same Minimon can be used concurrently in multiple modes and how each mode's persistent HP/rest/state writes are reconciled. Do not invent a last-write-wins policy; obtain Owner approval if current persistence cannot safely support concurrency.
- Verify both directions for every mode and both runtimes (GAS and Vercel), including API and database/SQL guards, not only UI guards.

#### A2. Raid reward and stat rules
- Raid awards **Gold and Items only**. Raid must not grant XP, Minimon XP, level progression or indirect XP-triggering rewards.
- Gold and Items are placed in the Hub reward-claim flow; Raid completion does not directly deposit them into unrelated mode results.
- Raid must not modify Minimon level/XP.
- Snapshot all Raid-relevant Minimon stats and combat inputs at Raid start. The active run uses that snapshot for its full lifecycle; later changes made by another mode do not retroactively change the run.
- Snapshot at least the participating Minimon identity, level, relevant combat stats, equipment/ability/move inputs if used by Raid, and any run configuration that affects deterministic resolution. The exact fields must be confirmed from source before implementation.
- Claim must be idempotent and atomic at the settlement boundary: one run can be paid once only. Preserve an auditable pending reward record in Hub.

### B. Raid visual direction

#### B1. Reuse existing assets and code first
- Treat current Raid visual implementation as the primary base; inspect and reuse its Canvas renderer, scene flow, camera, event presentation and asset loading where sound.
- Reuse RPG's existing `Adv*` background/map assets, tiles, props, environment layers and compatible rendering utilities. Prefer existing asset URLs/loaders and cache behavior over duplicate assets.
- Reuse existing Minimon sprites and sprite metadata/helpers (including current Raid/RPG sprite lookup paths) for both player Minimon and wild Minimon/Creep.
- Reuse compatible RPG weather, environment, combat animation and VFX techniques only where they can be isolated from RPG runtime state.
- Do not copy the whole RPG engine into Raid. Extract or adapt only self-contained rendering utilities; avoid dependencies on RPG battle state, turn state or mutable global objects.
- Before adding new image files, prove that the scene cannot be assembled from existing assets plus procedural drawing. New art assets require separate Owner approval.
- Remaining visuals should be rendered in code (Canvas 2D): procedural scenery details, particles, weather overlays, lighting, dust, leaves, water, impact, transitions, UI motion and event props where practical.

#### B2. Visual architecture
- Define a Raid Scene Controller responsible for scene lifecycle, camera, event timing, playback speed, pause/resume and cleanup.
- Separate render layers: background/map; environment props; player Minimon; wild Minimon/Creep; event objects; weather/lighting; VFX/particles; HUD and overlays.
- Use a shared asset registry/cache so the same RPG/Raid assets are not downloaded repeatedly.
- Use object pooling for particles and short-lived effects; cap particle counts and animation work on mobile.
- Support device-aware resolution/frame-rate limits and stop rendering when the scene is hidden, skipped or not in view.
- Keep visual playback deterministic from a previously resolved Raid Event Log. Animation must never decide damage, survival, event outcome or reward.
- Support three presentation choices: Full view, Summary view and Skip. Optional 2x/4x playback may be added after basic playback is stable.
- On reconnect/reload, resume from saved event-log position or show the summary; never re-run settlement because a scene was replayed.

#### B3. Scene and environment content
- Start with three reusable environment families, subject to existing asset availability: Forest, Cave and Volcano. If the existing RPG/Raid assets suggest a better first trio, report evidence and ask Owner before changing the set.
- Each environment is assembled from reusable layers/props and procedural effects rather than a unique full-screen image for every event.
- Preserve Minimon's established visual identity and existing sprite proportions; do not substitute emoji placeholders for actual Minimon where a valid sprite exists.
- Include entrance/departure, traversal, encounter, event interaction, transition and extraction/return scenes.
- Ensure fallback rendering when an asset is missing: safe placeholder or procedural fallback, never a broken scene or blocking gameplay.

### C. Wild Minimon / Creep system
- Creep are wild Minimon selected from existing Minimon data, not generic emoji or newly invented monster records.
- Resolve Creep identity, sprite, level and encounter properties from existing data/catalogs; do not invent IDs or modify the Minimon catalog as part of visual work.
- Support single and group appearances, idle/movement/approach/retreat and (where combat occurs) attack/hurt/defeat animations using existing sprite actions when available.
- Encounter classes to design: non-hostile observation, avoid/chase, and combat. Their gameplay consequences, probabilities and reward impact require Owner approval.
- Rare or event-exclusive Creep appearances must be controlled by event configuration and availability windows; no unapproved limited-time data edits.

### D. Non-combat Raid Events
Build an extensible event catalog with data-driven definitions. Initial event families to design (not yet assign numeric chances/rewards):
1. **Treasure:** discover chest, cache, ore or abandoned supply; may yield Gold/Items subject to reward caps and Hub settlement.
2. **Rest/Safe Spot:** discover a safe shelter, spring or camp; presentation-first until Owner approves any stat/rest effect.
3. **Mystery/Ancient Site:** inspect a ruin, statue, symbol or sealed gate; allow discovery/skip branches if the rules are approved.
4. **Weather/Environment:** rain, storm, fog, snow, heat, falling rocks or environmental hazards; visuals can be developed independently, while gameplay modifiers require explicit approval.
5. **Rare Encounter:** glimpse a rare wild Minimon, large creature trace or special location; does not automatically imply capture or extra reward.
6. **Travel incidents:** blocked path, bridge, lost route, abandoned camp or shortcut; any time/resource penalty must be approved.
- Every event definition should declare: event key, eligible environments, eligibility conditions, presentation sequence, duration range, branch/outcome identifiers, gameplay effects, reward category, cooldown/rarity controls, log payload and fallback behavior.
- Separate cosmetic-only events from gameplay-affecting events. Cosmetic events may be implemented only when they do not alter outcomes; all gameplay effects, chances and reward values require Owner approval.
- Use weighted selection only after the Owner approves the event weights and anti-repeat rules. Do not hardcode unapproved odds.

### E. Raid duration, level scaling and survival balance

Design goal:
- Raid duration and progress should respond to the levels of the participating Minimon.
- Low-level Minimon must not be eliminated too early; high-level teams should gain a reasonable advantage without producing excessive duration or rewards.
- The reward economy must remain controlled; no oversized Gold/Item yield.

Required design work before coding:
- Measure the current Raid duration, event count, damage rate, defeat/wipe frequency and reward yield from existing rules/data (read-only baseline).
- Propose level bands and a bounded duration curve. Define minimum/maximum duration and avoid unbounded scaling; all numerical values remain proposals until Owner approval.
- Propose a low-level protection model (e.g. encounter difficulty bands, damage ceilings, recovery/safe events or a minimum participation window). Compare options and recommend one; do not silently add invulnerability or guaranteed survival.
- Define how squad size, level distribution and stat snapshot influence encounter difficulty and duration.
- Define caps and diminishing returns for Gold and Items per run/day/event, and verify that rarity and repeatable farming cannot inflate the economy.
- Ensure reward calculation is independent of playback speed, Full/Summary/Skip mode and client frame rate.
- Do not grant XP or use XP as a hidden balancing lever.

### F. Raid Event Log and result integrity
- Engine resolves the run and creates a stable, ordered event log containing event identity, timestamp/sequence, participants, resolved outcomes and reward references.
- Renderer consumes the log and presents it; it cannot alter the log.
- Persist enough state to support refresh/reconnect and prevent duplicate claims.
- Define behavior for interrupted playback, app backgrounding, missing assets, malformed event entries and stale configuration.
- Use a run seed or equivalent deterministic input where supported; GAS and Vercel must produce equivalent gameplay outcomes for the same approved snapshot/configuration.
- Preserve a clear distinction between: run completed, rewards pending in Hub, rewards claimed.

### G. Implementation work breakdown — TASK-0025 gate đã được gỡ

1. **Raid-01 — Contract and source audit:** confirm lifecycle, run snapshot fields, reward flow, all mode locks, asset loaders and current Raid/RPG renderers. Record exact files/functions and GAS/Vercel differences.
2. **Raid-02 — Independence and internal locking:** remove cross-mode Raid coupling in both directions; preserve Raid-only active-run/concurrency/claim guards.
3. **Raid-03 — Snapshot and reward contract:** enforce immutable start snapshot, Gold/Items-only reward, zero XP, Hub pending reward and idempotent settlement.
4. **Raid-04 — Visual foundation:** consolidate existing Raid Canvas and compatible RPG asset/render utilities into isolated scene/layer/cache controllers; no new image pack by default.
5. **Raid-05 — Real Minimon Creep:** replace placeholder Creep rendering with existing Minimon sprite/catalog integration and available animation states.
6. **Raid-06 — Environment scenes:** compose Forest/Cave/Volcano (or Owner-approved alternatives) using existing RPG/Raid assets and procedural code drawing.
7. **Raid-07 — Event framework:** implement Event Log playback and cosmetic-only events first; add gameplay-affecting events only after their rules are approved.
8. **Raid-08 — Duration and balance specification:** use read-only baseline data to propose level scaling, low-level survival protection, duration bounds and reward caps; Owner approval required before implementation.
9. **Raid-09 — Playback UX and resilience:** Full/Summary/Skip, optional fast-forward, reconnect/resume, missing-asset fallback and cleanup.
10. **Raid-10 — QA and release:** automated tests, GAS/Vercel parity, mobile performance, gameplay QA, economy audit and separately approved deployment.

### H. Test and acceptance matrix

#### H1. Independence
- For every mode, test Raid active → enter/start that mode, and that mode active → start Raid.
- Include Arena, 1vs1, Global Champion (Pool membership and active battle separately), RPG, Dungeon, TD, Static/TS, Training Room and Hub pending rewards.
- Test UI, GAS service/functions, Vercel API, SQL/RPC and persisted busy-state consumers.
- Confirm the only remaining lock is Raid's own active-run/concurrency/claim lock.

#### H2. Snapshot and rewards
- Change Minimon level/stats/equipment/state in another mode after Raid starts; verify the active Raid continues using its start snapshot.
- Verify Raid grants zero XP and no level progression.
- Verify Gold/Items are pending in Hub, not directly granted elsewhere.
- Test one successful claim, duplicate claim, concurrent claim, refresh/reconnect and interrupted settlement.
- Verify run cannot be claimed twice and new run availability follows the approved claim lifecycle.

#### H3. Visual and events
- Verify each environment loads existing RPG/Raid assets without duplicate downloads.
- Verify real Minimon sprites render for player squad and Creep; missing sprite fallback works.
- Verify all layers, scene transitions, event branches, weather overlays and VFX clean up correctly.
- Compare Full, Summary and Skip: same resolved events, same result and same rewards.
- Test mobile low-memory/low-frame-rate behavior, background/foreground, resize and asset-load failure.

#### H4. Duration and economy
- Test low, middle and high level bands and mixed-level squads.
- Record run duration, participation window, wipe/early-defeat rate and event counts.
- Verify duration remains inside approved bounds.
- Verify Gold/Item rewards stay inside approved caps and do not scale without bound.
- Confirm no XP is granted through direct or indirect paths.

#### H5. Runtime/release evidence
- GAS and Vercel tests reported separately.
- Unit/parser tests, integration/API/SQL tests, persistence tests, gameplay tests, cross-mode regression, build, deployment verification and post-deploy smoke are distinct evidence categories.
- No test is marked PASS without execution evidence. NOT RUN must remain explicit.
- No merge, production deployment, GAS deployment or live data/config change without explicit Owner approval.

### I. Open Owner decisions
- Confirm the exact participating Minimon fields that must be snapshotted.
- Confirm whether simultaneous use of the same Minimon in multiple modes is allowed and how concurrent persistent state writes are reconciled.
- Approve low-level protection approach and level-based duration curve.
- Approve duration bounds, event weights/rarity, Gold/Item caps and daily limits after baseline analysis.
- Confirm whether Rest/Safe Spot and Weather events are cosmetic-only or may affect gameplay.
- Confirm whether Creep combat can cause permanent HP/state consequences or only affect Raid progress.
- Confirm the initial environment set based on existing RPG/Raid asset inventory.
- Confirm whether Full/Summary/Skip is sufficient or fast-forward is also required.

### J. Definition of Done
- All Owner-approved independence and reward rules implemented consistently in GAS and Vercel.
- Raid uses an immutable run snapshot and awards only Gold/Items through Hub; zero XP paths verified.
- Visual scenes reuse existing RPG/Raid assets and render remaining content procedurally, with mobile performance evidence.
- Creep uses real Minimon sprites; event framework supports combat and non-combat events.
- Duration and reward economy meet explicitly approved bounds across level bands.
- Event playback is deterministic and cannot affect gameplay outcome or settlement.
- All required automated, integration, cross-mode and actual gameplay tests pass; GAS/Vercel parity is documented.
- Owner reviews evidence and explicitly accepts the task before status becomes COMPLETE.


## 9. Current status — 2026-12-20

- TASK-0025: Owner đã xác nhận hoàn thành; hồ sơ [TASK-0025.md](TASK-0025.md) ghi COMPLETE theo xác nhận Owner. Gameplay acceptance Weather vẫn NOT RUN.
- TASK-0024 Issue #53: OPEN; task tổng thể IN PROGRESS.
- RAID-01: audit + deterministic harness hoàn tất theo [báo cáo](https://github.com/quangvt221-ux/Mimon-appscript-code/blob/feature/raid-01-audit-tests/docs/tasks/RAID-01-AUDIT-REPORT.md), 71 PASS / 0 FAIL.
- RAID-02: code + static/sandbox tests có trong branch [feature/raid-01-audit-tests](https://github.com/quangvt221-ux/Mimon-appscript-code/tree/feature/raid-01-audit-tests), báo cáo 28 PASS / 0 FAIL / 0 SKIP. GAS/Supabase/API/browser/gameplay/concurrency thực tế NOT RUN; migration SQL chưa xác nhận đã chạy.
- Branch: đã đồng bộ `origin/main` bằng merge (§10.3); chưa merge/deploy.
- Raid tab: 200 prepared records; all disabled. Không bật event hoặc sửa Sheet/Config.
- Bước tiếp theo: kiểm tra/Owner nghiệm thu RAID-02 ở môi trường thật; chỉ sau đó mới chuyển RAID-03. Không tự gộp RAID-03 vào gói hiện tại.

## 10. Giai đoạn RAID-02 (tiếp) — yêu cầu và kế hoạch kiểm thử runtime — 20/12/2026

### 10.1 Yêu cầu của Owner được ghi vào hồ sơ (trước khi triển khai)

**Nguyên văn từ Owner (chat 20/12/2026 07:24) — trả lời các câu hỏi cuối báo cáo RAID-02:**
1. "Raid không bị giới hạn bởi bất kì cái gì"
2. "Hp chỉ dùng cho rpg"
3. "Run chỉ bắt đầu khi đã nhận thưởng trước"
4. "Tất cả task Raid đều cho chung một branch. Không tạo quá nhiều branch"

**Cách hiểu của Claude1 — CHƯA được Owner xác nhận (không ghi APPROVED):**
- (1) Không còn ràng buộc đến từ trạng thái của mode khác (Training Room, Hub, Global Champion, mọi mode). Cấu hình riêng của Raid (`RaidEnable`, `RaidSquad`, `RaidMinSec`, trần thời lượng) và khóa run của chính Raid được giữ.
- (2) HP/hồi phục bền vững chỉ có ý nghĩa với RPG; Raid dùng HP riêng trong run và không đọc/ghi HP, trạng thái nghỉ dùng chung. Chưa rõ có bao gồm việc bỏ hệ số nghỉ (`restUntil`) khi snapshot hay không → câu hỏi mở bên dưới.
- (3) Chỉ một run đang hoạt động cho mỗi người chơi; run mới chỉ bắt đầu sau khi run trước đã "nhận thưởng". Chưa rõ "nhận thưởng" là bấm nhận ở màn Raid hay nhận ở Trung tâm vận chuyển (Hub) → câu hỏi mở bên dưới.

**Chỉ đạo quy trình (chat 20/12/2026 07:36), đã được phản ánh trong §1A AI_WORK_RULES và §"Quy ước làm việc bắt buộc" phía trên:** một branch duy nhất; đồng bộ `origin/main` bằng merge; không reset/force-push/PR/deploy; ghi yêu cầu vào TASK-0024 trước khi làm; cập nhật TASK_REGISTER; báo mốc ở Issue #53; chưa bắt đầu RAID-03 cho tới khi Owner review RAID-02.

### 10.2 Phạm vi lượt công việc này
- Đồng bộ `origin/main` vào branch (đã làm bằng merge, không conflict).
- Kiểm tra lại diff RAID-02 sau đồng bộ và chạy lại test.
- Hoàn thiện kế hoạch kiểm thử runtime RAID-02; nêu phần Claude1 tự kiểm thử được và phần cần Owner cấp quyền/thao tác.
- **Ngoài phạm vi:** RAID-03 trở đi; chạy migration; deploy; sửa Sheet/Config; đổi code gameplay.
- File dự kiến sửa: chỉ tài liệu (`docs/tasks/TASK-0024.md`, `docs/tasks/TASK_REGISTER.md`, `docs/tasks/RAID-02-INDEPENDENCE-REPORT.md`, `docs/tasks/RAID-CODING-READINESS.md`).

### 10.3 Trạng thái Git sau đồng bộ (đã kiểm tra lại, không suy từ hồ sơ cũ)
- Branch duy nhất: `feature/raid-01-audit-tests`. Không có branch/worktree khác (`git branch -a`, `git worktree list`).
- Base cũ: `c66a1cd`. `origin/main` lúc đồng bộ: `cec177d` (27 commit chỉ sửa 7 file tài liệu, không trùng file nào với branch).
- Đã `git merge --no-ff origin/main` vào branch: commit `966abf7`, **không conflict**, không reset/rebase/force-push.
- `git rev-list --left-right --count HEAD...origin/main` = **ahead 3 / behind 0**. `origin/main` là tổ tiên của HEAD ⇒ branch **không còn diverged**. Các câu "diverged / cần rebase trước PR" trong hồ sơ là mô tả trước đồng bộ và đã được sửa ở các mục liên quan. Khi mở PR (nếu Owner yêu cầu), vẫn phải fetch/compare lại.
- Merge không đổi dòng code nào (diff `1556f73..966abf7` trên `minimongame/ vercel-app/ tests/` rỗng). Chạy lại sau merge: `RaidEngine` 71 PASS / 0 FAIL; `RaidIndependence` 28 PASS / 0 FAIL / 0 SKIP.

### 10.4 Kết quả kiểm thử runtime bổ sung — RAID-02 (20/12/2026)

| # | Lệnh / cách chạy | Môi trường | Kết quả | Giới hạn |
|---|---|---|---|---|
| T1 | `node tests/raid/RaidIndependence.selftest.cjs` | Node 22, vm sandbox + strip-types | **28 PASS** / 0 FAIL / 0 SKIP | không phải GAS/Supabase thật |
| T2 | `node tests/raid/RaidEngine.selftest.cjs` | Node 22 | **71 PASS** / 0 FAIL | engine cũ, chưa đổi |
| T3 | `PGLITE_DIR=<thư mục có @electric-sql/pglite> node tests/raid/runtime/RaidSql.pglite.runtime.cjs` | **PostgreSQL thật qua PGlite (WASM)**, chạy đúng các hàm plpgsql `room_enter_once`, `raid_start_once`, `raid_claim_once` + unique index | **30 kiểm tra PASS** trên 3 biến thể: schema cũ (`c66a1cd`), schema cũ + `raid-independence-migration.sql`, schema mới | **Không phải Supabase**: không auth/RLS/PostgREST, một kết nối nên **không kiểm được đồng thời**, bản Postgres có thể khác Supabase |
| T4 | `npm ci && node scripts/build-client.mjs && npx tsc --noEmit` trên bản sao `git archive HEAD` | Node 22, TypeScript của dự án | **exit 0** (baseline `c66a1cd` cũng exit 0) | chỉ type-check; **chưa** `next build`, chưa chạy route |
| T5 | `node --check` 4 file GAS; parse script trong `js_core.html`, `js_raid.html` | Node 22 | PASS | chỉ cú pháp |
| T6 | `DamageCore`, `OtherModesDamageRegression`, `WeatherRegression` | Node 22 | OK | — |
| T7 | `ArenaDamageRegression.selftest.cjs` | Node 22 | **FAIL (đã có sẵn trên `main` `c66a1cd`)** — assertion "Arena/status/simulation browser scripts parse" | ngoài phạm vi, chưa điều tra |

Điều T3 chứng minh (trên PostgreSQL): schema cũ **từ chối** Minimon trong đội Raid Active khi `room_enter_once`; schema mới và "schema cũ + migration" **cho phép**; migration áp dụng được lên schema cũ và cho kết quả giống schema mới; các quy tắc không liên quan (Phòng tập đã có, Arena Active) vẫn còn; Raid giữ khóa riêng (start lần 2 bị từ chối, unique index), claim idempotent (`duplicate:true`), và run mới chỉ bắt đầu sau khi claim. Lưu ý: ở tầng SQL, `raid_start_once` vốn không kiểm Phòng tập; chặn cũ của Raid-start nằm ở route Vercel/GAS và đã được kiểm bằng T1, không bằng T3.

### 10.5 Kế hoạch kiểm thử runtime RAID-02 còn lại

**A. Claude1 làm được trong môi trường hiện tại (chờ Owner đồng ý chạy):**

| Mã | Nội dung | Khả thi | Ghi chú |
|---|---|---|---|
| A1 | Trình duyệt thật (Chromium/Playwright có sẵn) mở `game.html` build từ nguồn, **mock** `/api/call`: danh sách chọn đội Raid không còn khóa Minimon ở Phòng tập/Hub/GC; payload không còn `raidIids`; các màn mode khác không đổi | Chưa thử — khả thi trên lý thuyết | chỉ kiểm UI client với dữ liệu giả, không kiểm server |
| A2 | Chạy hàm `POST` của `route.ts` với Supabase client giả (nhánh `raidStart`, `raidClaim`, bootstrap) | Chưa thử — cần dựng Next runtime + mock | công sức lớn; giá trị: kiểm thứ tự guard thật trong route |
| A3 | Mở rộng T3: thêm kịch bản claim có `units` (XP/level) khi Minimon bị đổi giữa chừng — chỉ để ghi nhận rủi ro mất cập nhật của RAID-02 trước RAID-03 | Khả thi | chỉ khảo sát, không sửa hành vi |

**B. Cần Owner cấp quyền hoặc thao tác (Claude1 không tự làm được hoặc không được phép tự làm):**

| Mã | Việc | Ai làm | Điều kiện / lý do |
|---|---|---|---|
| B1 | Chạy `raid-independence-migration.sql` trên **Supabase staging** (hoặc production nếu Owner quyết) | Owner | Claude1 không có quyền Supabase và không được chạy migration production |
| B2 | Test đồng thời thật: hai `raid_start_once` song song, hai `raid_claim_once` song song, claim trong lúc mode khác ghi cùng Minimon | Owner cung cấp môi trường staging; Claude1 viết script, Owner chạy hoặc cấp quyền theo cách Owner chọn | không đưa khóa/secret vào chat, issue hay repo |
| B3 | Dán 6 file GAS vào **bản sao** project Apps Script và chạy checklist RT-01…RT-21 bên dưới | Owner | Claude1 không truy cập Apps Script |
| B4 | Vercel Preview của branch (hoặc cho phép Claude1 dùng công cụ Vercel khi Owner duyệt) + checklist RT | Owner duyệt trước | không deploy khi chưa có phê duyệt |
| B5 | Phiên chơi thật trên GAS và Vercel bằng tài khoản thử | Owner/tester | gameplay acceptance |
| B6 | Cung cấp số liệu chỉ-đọc: có/không bản ghi `gc_pool` Active "kẹt", số dòng `RaidEvents` | Owner | để loại trừ UNKNOWN trong RAID-01 |

**C. Checklist chéo mode (thực hiện ở B3/B4/B5; mỗi dòng ghi riêng GAS và Vercel: PASS/FAIL/NOT RUN):**

| Mã | Tình huống | Kỳ vọng |
|---|---|---|
| RT-01 | Minimon đang ở Phòng huấn luyện → bắt đầu Raid | Cho phép |
| RT-02 | Minimon đang vận chuyển về từ Phòng tập → bắt đầu Raid | Cho phép |
| RT-03 | Minimon còn thưởng chờ ở Trung tâm vận chuyển → bắt đầu Raid | Cho phép |
| RT-04 | Minimon đang trong pool Global Champion → bắt đầu Raid (lỗi "Champion Pool" ban đầu) | Cho phép |
| RT-05 | Arena/1vs1/Endless đang chạy → bắt đầu Raid | Cho phép |
| RT-06 | RPG / Static-TS / TD / Dungeon đang chạy → bắt đầu Raid | Cho phép |
| RT-07 | Raid Active → vào Phòng huấn luyện bằng Minimon trong đội | Cho phép |
| RT-08 | Raid Active → Arena / 1vs1 / Endless với Minimon trong đội | Cho phép |
| RT-09 | Raid Active → tham gia / rút khỏi pool Global Champion với Minimon trong đội | Cho phép |
| RT-10 | Raid Active → RPG / Static / TD / Dungeon với Minimon trong đội | Cho phép |
| RT-11 | Raid Active → nhận thưởng Hub của mode khác | Cho phép |
| RT-12 | Raid Active → thả / tiến hóa / dùng vật phẩm lên Minimon trong đội | Theo quy tắc riêng của từng thao tác (Hub, GC, Phòng tập vẫn chặn nếu thuộc lý do riêng) |
| RT-13 | RT-12 xong rồi claim Raid | Claim thành công, không lỗi (GAS bỏ qua dòng thiếu; Vercel bỏ qua Minimon không còn sở hữu) |
| RT-14 | Raid chưa claim → bắt đầu Raid lần 2 | Bị từ chối "chưa nhận thưởng" |
| RT-15 | Bấm claim hai lần / hai tab | Một lần trả thưởng; lần sau `duplicate:true` (Vercel) / lỗi rõ ràng (GAS) |
| RT-16 | Hai tab bấm start cùng lúc | Đúng một run Active |
| RT-17 | Sau claim → bắt đầu Raid mới | Cho phép |
| RT-18 | Tải game bằng client mới + server cũ, và client cũ (cache) + server mới | Không lỗi (`raidIids` thiếu được xử lý bằng `|| []`) |
| RT-19 | Dán thiếu file GAS (ví dụ chỉ `Raid.js`) | Không lỗi chạy, chỉ còn chặn kiểu cũ ở chỗ chưa thay (suy luận từ source, cần xác nhận thật) |
| RT-20 | Các quy tắc không liên quan vẫn còn: Phòng tập chặn mode khác; Hub-pending và GC-pool chặn thả/tiến hóa/dùng vật phẩm | Vẫn chặn |
| RT-21 | RAID-02 đứng riêng (chưa có RAID-03): Raid claim vẫn ghi XP/level/rest → kiểm tra mất cập nhật khi mode khác sửa cùng Minimon trong lúc Raid chạy | Ghi nhận kết quả; xem rủi ro §10.7 |

### 10.6 Mâu thuẫn / điểm chưa khớp giữa tài liệu và source (báo, không tự suy diễn)

| # | Vị trí | Mâu thuẫn | Bằng chứng | Xử lý |
|---|---|---|---|---|
| D1 | `TASK-0024.md` dòng 5 và §9, `TASK_REGISTER.md` mục "Raid progress update", `RAID-CODING-READINESS.md` dòng 18/161/302 | Ghi branch "diverged… cần rebase trước PR" | Sau merge `966abf7`: ahead 3 / behind 0; Owner yêu cầu **merge, không rebase** | Đã sửa câu chữ (xem lịch sử commit) |
| D2 | `AI_WORK_RULES.md` §3 ("GAS và Vercel là hai triển khai độc lập… thay đổi ảnh hưởng cả hai bản phải có hai đầu việc hoặc hai kế hoạch riêng") so với RAID-02 | RAID-02 sửa GAS, Vercel, SQL và client trong **một** giai đoạn/một commit. Kết quả có báo riêng từng runtime nhưng chưa có hai kế hoạch riêng | `git show 1556f73 --stat` | **Cần Owner xác nhận** chấp nhận một giai đoạn chung (đã ghi runtime riêng trong checklist §10.5), hay yêu cầu tách kế hoạch GAS/Vercel |
| D3 | `AI_WORK_RULES.md` §4 ("Không xóa code… chỉ vì cho rằng không dùng"; "không đổi/xóa key, endpoint, schema nếu chưa đánh giá tác động") so với RAID-02 | RAID-02 xóa `raidLocked_`, `raidIids_`, `isRaidLocked` và trường `raidIids` khỏi payload bootstrap | `git show 1556f73`; lý do: quy tắc Owner "Raid không bị giới hạn" | Đánh giá tác động ở RT-18/RT-19; **Owner xác nhận** |
| D4 | `TASK-0024.md` §A2 ("Gold/Items vào luồng nhận ở Hub; hoàn thành Raid không tự cộng vào nơi khác") so với Owner (3) "Run chỉ bắt đầu khi đã nhận thưởng trước" | Không nói "đã nhận" là nhận ở màn Raid hay nhận ở Hub | hiện `raidClaim` cộng thẳng vào người chơi (không qua Hub) | **Câu hỏi mở số 1** (cần trước RAID-03) |
| D5 | `RAID-CODING-READINESS.md` §2 "Confirmed technical gaps" #2 | Mục "Cross-mode coupling" còn ở thì hiện tại, nhưng RAID-02 đã xử lý phần lớn | RAID-02 report §2 | Giữ như ghi chú lịch sử; trạng thái hiện hành ở mục "Latest implementation evidence" |
| D6 | `TASK-0024.md` "Checklist" (8 mục `[ ]`) | Vẫn chưa tích dù RAID-01 đã giao audit | báo cáo RAID-01 | **Không tự tích**; chờ Owner nghiệm thu (quy tắc: chỉ APPROVED khi Owner nói rõ) |
| D7 | `RAID-01-AUDIT-REPORT.md` §4.4 | Từng ghi client dùng `S.roomIids` để chặn UI; thực tế `S.roomIids` không có nơi đọc | grep `roomIids` trên `minimongame/*.html` | Đã đính chính trong báo cáo RAID-01 |

### 10.7 Rủi ro và quyết định đang chờ Owner (RAID-02)

**Câu hỏi mở (cần trả lời trước RAID-03; chưa có quyết định APPROVED):**
1. "Đã nhận thưởng" = bấm nhận ở màn Raid, hay nhận ở Trung tâm vận chuyển (Hub)? (D4)
2. "Hp chỉ dùng cho RPG": snapshot Raid có bỏ hẳn hệ số nghỉ (`restUntil`) và claim có bỏ hẳn việc đặt trạng thái nghỉ không?
3. Chấp nhận RAID-02 sửa GAS + Vercel trong một giai đoạn chung, hay tách hai kế hoạch? (D2)
4. Xác nhận cách hiểu "không bị giới hạn bởi bất kỳ thứ gì" ở §10.1 (giữ cấu hình và khóa run của chính Raid).
5. Migration `raid-independence-migration.sql`: chạy trên staging hay production, và khi nào? (Claude1 không chạy.)

**Rủi ro:**
- **Không đưa riêng RAID-02 lên môi trường chơi thật.** Claim hiện vẫn ghi XP/level/stat/nghỉ; nay mode khác có thể sửa cùng Minimon trong lúc Raid chạy, claim ghi đè từ dữ liệu đã đọc trước (mất cập nhật). RAID-03 loại bỏ nhóm ghi này; đề nghị deploy cùng nhau. Chưa có test đồng thời thật (B2).
- Bằng chứng SQL (T3) là PGlite, không phải Supabase.
- `ArenaDamageRegression` FAIL có sẵn trên `main`.
- Cờ `raid:true` vô hiệu trong `js_gc/js_rpg/js_train/js_ui.html` và các bản sao `minimon-stats/*` chưa đồng bộ: cố ý chưa dọn.

**Trạng thái:** RAID-02 = code + static/sandbox + SQL-runtime-PGlite hoàn tất; **gameplay/GAS/Supabase/Vercel/đồng thời: NOT RUN**; chờ Owner review. **RAID-03: chưa bắt đầu.**

## 11. Quyết định của Owner — 20/12/2026 13:47 (trả lời 5 câu hỏi §10.7)

Nguyên văn (chat):
- "Đã nhận thưởng là nhận ở Raid"
- "Raid có bộ chỉ số nghỉ ngơi theo ngày, mỗi ngày mỗi minimon chỉ raid một lần"
- "Sửa cùng lúc vercel và gas"
- "Tôi chưa hiểu migration là gì. Tôi chỉ cần biết sau khi hoàn thành raid task này tôi sẽ vào test thủ công"

Ghi nhận (đã được Owner trả lời):
| Câu hỏi §10.7 | Quyết định |
|---|---|
| 1. "Đã nhận thưởng" ở đâu | **Ở màn Raid** (claim Raid), không phải Hub. |
| 2. HP/nghỉ ngơi | Raid có **bộ chỉ số nghỉ ngơi riêng theo ngày**; **mỗi ngày mỗi Minimon chỉ raid 1 lần**. (Chi tiết chưa rõ — xem câu hỏi mở bên dưới; chưa được code.) |
| 3. GAS + Vercel | **Sửa đồng thời cả hai** trong cùng giai đoạn (chấp nhận lệch AI_WORK_RULES §3 cho Raid). |
| 4. Phạm vi "không bị giới hạn" | Chưa trả lời trực tiếp; giữ cách hiểu §10.1 (vẫn CHƯA xác nhận). |
| 5. Migration | Owner chưa hiểu thuật ngữ; yêu cầu: chỉ cần biết khi nào test thủ công. Claude sẽ giải thích bằng ngôn ngữ thường và đưa hướng dẫn từng bước khi tới lúc test. |

Câu hỏi mở phát sinh từ quy tắc "mỗi ngày mỗi Minimon raid 1 lần" (KHÔNG tự điền):
- Q-A. "Ngày" tính theo giờ Việt Nam, reset 00:00? Hay mốc khác?
- Q-B. Tính lượt khi **bắt đầu** run hay khi **nhận thưởng**? Nếu hủy/thu hồi sớm có mất lượt không?
- Q-C. "Bộ chỉ số nghỉ ngơi theo ngày" nghĩa là gì: chỉ là đếm lượt/ngày, hay là hệ số chỉ số giảm khi Minimon đã raid? Nếu có hệ số thì giá trị bao nhiêu (Owner quyết).
- Q-D. Quy tắc này có mâu thuẫn nhẹ với "Raid không bị giới hạn bởi bất kỳ thứ gì" — hiểu là: Raid không bị MODE KHÁC chặn, nhưng có luật riêng của Raid (1 lần/ngày/Minimon). Owner xác nhận?

Trạng thái: **RAID-03 vẫn chưa bắt đầu** (chưa có lệnh "bắt đầu RAID-03" rõ ràng).

### 11.1 Owner trả lời Q-A..Q-D — 20/12/2026 13:51

Nguyên văn: "1. Đúng / 2. Khi raid. Có mất lượt / 3. Đếm lượt và chặn không cho raid tiếp trong ngày / 4. Đúng"

| Câu | Quyết định (APPROVED bởi Owner) |
|---|---|
| Q-A | "Ngày" theo giờ Việt Nam (Asia/Ho_Chi_Minh), đổi ngày lúc 00:00. |
| Q-B | Lượt tính **khi bắt đầu Raid** và **mất lượt** kể cả khi thu hồi sớm. |
| Q-C | "Bộ chỉ số nghỉ ngơi theo ngày" = **đếm lượt/ngày/Minimon và chặn raid tiếp trong ngày**. Không có hệ số giảm chỉ số. |
| Q-D | Đúng: Raid không bị mode khác chặn; Raid có luật riêng (1 lần/ngày/Minimon, 1 run Active/người). |

Hệ quả cho RAID-03 (chưa code): bỏ hệ số `restUntil` khi snapshot và bỏ việc đặt trạng thái nghỉ khi claim (nay đã được xác nhận hướng này vì Q-C không có hệ số); thêm bộ đếm lượt theo (Minimon, ngày VN) ở cả GAS và Vercel. Việc cần Owner quyết thêm khi tới RAID-03: nếu một đội Raid có nhiều Minimon thì chỉ cần **một** Minimon đã dùng lượt là bị chặn cả đội, hay chỉ loại Minimon đó khỏi đội?

Trạng thái: **RAID-03 vẫn chưa bắt đầu** (chờ lệnh rõ ràng).

### 11.2 Owner trả lời câu hỏi đội có Minimon hết lượt — 20/12/2026 13:54

Nguyên văn: "Chặn ngay từ bước chọn minimon, vẫn hiển thị nhưng làm mờ tức là không chọn được"

Quyết định (APPROVED bởi Owner): ở bước chọn đội Raid, Minimon đã dùng lượt hôm nay **vẫn hiển thị nhưng làm mờ và không chọn được**. Ghi chú kỹ thuật của Claude (không phải quyết định Owner): server (GAS + Vercel) vẫn phải từ chối nếu client gửi Minimon hết lượt, vì UI không phải lớp bảo vệ duy nhất.

Trạng thái: **RAID-03 vẫn chưa bắt đầu** (chờ lệnh "bắt đầu RAID-03").

## 12. RAID-03 — Snapshot, HP riêng, Gold/Items, settlement — BẮT ĐẦU 20/12/2026 13:55

Yêu cầu Owner (nguyên văn, chat 13:55): "Bắt đầu raid 3".
Phạm vi (từ roadmap + §10/§11, không thêm số liệu mới):
1. Snapshot đội bất biến khi bắt đầu run; HP riêng của Raid (HP chỉ dùng cho RPG → bỏ hệ số nghỉ `restUntil`).
2. Phần thưởng chỉ Gold + Items; **bỏ XP/level/chỉ số** khi claim (GAS + Vercel, sửa cùng lúc).
3. Settlement (claim) nguyên tử + idempotent; claim ở màn Raid.
4. Luật 1 lần/ngày/Minimon (giờ VN, tính khi bắt đầu, thu hồi vẫn mất lượt); UI làm mờ Minimon hết lượt; server vẫn chặn.
Không làm: combat Minimon/Move thật (RAID-04), Event Catalog 200 (RAID-05), cân bằng/số liệu (RAID-06), canvas (RAID-07). Không tự điền xác suất/thưởng/damage.
Nhánh: `feature/raid-01-audit-tests` (duy nhất). Không PR/merge/deploy.
Tiến độ + kết quả: ghi bên dưới theo từng bước.

### 12.1 Kết quả RAID-03 (20/12/2026)
Báo cáo đầy đủ + hướng dẫn test thủ công: `docs/tasks/RAID-03-SETTLEMENT-REPORT.md`.
- Code: GAS (`Raid.js`, `Raidengine.js`, `js_raid.html`) + Vercel (`route.ts`, `raid-engine.js`, `schema.sql`, `raid-03-settlement-migration.sql`).
- Test: RaidSettlement 30 PASS; RaidEngine 71 PASS; RaidIndependence 28 PASS; SQL PGlite 80 PASS (4 biến thể); tsc + build OK; mutation phát hiện đủ. Arena regression FAIL có sẵn trên main.
- NOT RUN: GAS thật, Supabase thật (migration chưa chạy), Vercel, trình duyệt, đồng thời.
- Chờ Owner: (1) cho phép chạy migration + test thủ công; (2) quyết khi không đủ Minimon còn lượt (báo cáo §3.1); (3) xác nhận Xu/vật phẩm áp thẳng khi nhận ở Raid (§3.2).
- Trạng thái: **RAID-03 code xong, chờ nghiệm thu thủ công.** RAID-04 chưa bắt đầu.


## 13. RAID-04 — Combat bằng Minimon và Move thật — BẮT ĐẦU 20/12/2026 20:46

Yêu cầu Owner (nguyên văn, chat 20:46): "Bỏ qua việc test trên bản thử ở vercel và supabase. Ta sẽ làm và tôi sẽ test trên gas (tôi quen hơn) / Giờ thì cứ tiếp tục raid4. Tôi chưa test được lúc này"
Ghi nhận: Owner sẽ test thủ công **chỉ trên GAS**; không cần test Preview Vercel/Supabase ở giai đoạn này. Chưa rõ có tiếp tục sửa code Vercel cho RAID-04 hay không (xem câu hỏi mở ở §13.1 sau khi đọc tài liệu). Owner chưa test được RAID-03 lúc này.
Ràng buộc giữ nguyên: không tự điền công thức damage/xác suất/thưởng/số cân bằng; Creep dùng Minimon thật; không bật Event Catalog 200; một branch duy nhất; không PR/merge/deploy.

### 13.1 Khảo sát RAID-04 (20/12/2026)
Báo cáo: `docs/tasks/RAID-04-COMBAT-DESIGN.md` (source có sẵn, kiến trúc, 10 quyết định combat chờ Owner). Chưa viết code combat. Chưa quyết: có tiếp tục sửa Vercel cho RAID-04 hay chỉ GAS (Owner chỉ test GAS).


### 13.2 Owner chốt 4 quyết định combat — 20/12/2026 (câu trả lời AskUserQuestion)
| # | Quyết định (APPROVED bởi Owner) |
|---|---|
| 1 | Dùng Damage Core qua **bộ chuyển (adapter) riêng của Raid**; Core không bị sửa. |
| 2 | Minimon dùng **2 Move đang mang** (`move1/move2`); Creep dùng **Move cơ bản**. |
| 4 | Level tham chiếu của Creep = **trung bình level các con còn sống** (độ lệch/làm tròn: chưa chốt). |
| 5 | Chọn loài Creep **theo hệ (type) và độ hiếm** của loài (bảng hệ → môi trường: chưa chốt). |
Còn CHƯA chốt (không tự điền, code nhận qua tham số bắt buộc, không có mặc định): STAB/crit/accuracy/biến thiên/số hiệp, cách chọn Move & mục tiêu & thứ tự lượt, quy mô nhóm Creep + hệ số khó, DOWN/hồi sinh/WIPE chi tiết, hazard có KO không, fallback khi Move lỗi/Effect chưa hỗ trợ, "Move cơ bản" của Creep nghĩa là trường nào của loài (`move1/move2` hay `range_basic`?), Category True/Fixed ánh xạ vào Core thế nào.
Triển khai đợt này: khung `RaidCombat` (thuần, tắt mặc định, chưa nối vào Raid.js) + test dữ liệu giả `TEST_*`. Vercel: chưa nối (Owner chỉ test GAS).

### 13.3 Kết quả RAID-04 đợt 1 — khung combat (21/12/2026)
- Mới: `minimongame/RaidCombat.js` (adapter Damage Core, tất định, HP Raid-local, thuần) + `tests/raid/RaidCombat.selftest.cjs` (22 PASS; mutation: bỏ miễn nhiễm/STAB/accuracy/crit/dùng sai ATK-SATK đều bị phát hiện). Damage Core không sửa (test so với origin/main).
- **TẮT**: chưa nối vào `Raid.js`/`Raidengine.js`/`route.ts` (test DORMANT canh điều này) → gameplay Raid hiện tại KHÔNG đổi, Owner chưa có gì để test thủ công ở đợt này.
- Không có giá trị mặc định cho quy tắc chưa chốt: thiếu `policy.<trường>` là ném lỗi nêu tên trường. Dữ liệu trong test là `TEST_*` giả.
- Category True/Fixed → cảnh báo "chưa hỗ trợ" (chưa có ánh xạ được duyệt). Move lỗi → cảnh báo, 0 sát thương, không fallback tự bịa.
- Chưa làm: snapshot đội mở rộng (types/moves/stat đủ), chọn Creep thật + dựng nhóm, nối vào vòng Raid, nhật ký Event Log đầy đủ, Vercel. Chờ Owner chốt các mục §13.2 "còn CHƯA chốt".


### 13.4 Owner chốt các gợi ý combat — 21/12/2026 06:28
Nguyên văn: "1. Ok / 2. Ok, có tính / 3. Ok / 4. Ok / 5. Ok / 6. Ok / 7. Ok / 8. Creep luôn chọn con máu cao, minimon thì luôn chọn con máu thấp / 9. Ok / 10. Ok / 11-16. Ok / 17. Rừng: cỏ, bọ, độc, thường, lửa, fighting, lửa, tâm linh, thép — Cầu: flying, rock, điện, thường, fairy, rồng, bóng tối, băng — Hang: bóng tối, ma, đất, nước, lửa, tâm linh, thép, rồng, rock, độc / 18. Ok"
Đã duyệt theo gợi ý ở `RAID-04-COMBAT-DESIGN.md` §6 (mục 1,3,4,5,6,7,9,10,11–16,18): STAB `StabPct`; accuracy theo Move; biến thiên 0.85–1.00; công thức Config `DamageFormulaDivisor/DamageLevelCoefficient`; tối đa 12 hiệp (hết hiệp → Creep bỏ chạy, đội đi tiếp); Minimon chọn Move kỳ vọng cao nhất (hòa → move1), bỏ qua PP/cooldown; thứ tự theo SPE giảm dần (hòa → người chơi trước, rồi theo vị trí đội); nhóm Creep do Event truyền, hệ số khó 1.0; level Creep = round(trung bình sống) − 2, kẹp 1..level tối đa; gục tới hết run, không hồi sinh, WIPE giữ theo `lootKeepOnWipe`; hazard không KO; Move lỗi → bỏ hiệu ứng phụ/dùng Tackle MV000; chỉ Physical/Special; Move cơ bản của Creep = `move1/move2` của loài (thiếu → Tackle); Creep Common+Rare.
Thay đổi so với gợi ý:
- #2 Crit: **chỉ số `crit` của loài CÓ tính** (công thức cụ thể: xem câu hỏi mở bên dưới).
- #8 Chọn mục tiêu: **Creep luôn chọn con người chơi có HP cao nhất; Minimon luôn chọn Creep có HP thấp nhất** (hòa HP → theo vị trí trong đội/nhóm; Owner chưa nói luật hòa, mình dùng vị trí đầu tiên và ghi rõ).
- #17 Bảng hệ → môi trường (nguyên văn Owner; dịch sang tên hệ trong game): Rừng = Grass, Bug, Poison, Normal, Fire, Fighting, Psychic, Steel (Owner ghi "lửa" hai lần). Cầu = Flying, Rock, Electric, Normal, Fairy, Dragon, Dark, Ice. Hang = Dark, Ghost, Ground, Water, Fire, Psychic, Steel, Dragon, Rock, Poison.
Câu hỏi mở: (a) công thức crit khi tính chỉ số `crit`; (b) môi trường nào áp dụng ở thời điểm nào của một chuyến Raid.

### 13.5 Owner chốt 2 điểm còn lại — 21/12/2026
- Crit: **5% gốc + chỉ số `crit` của loài** (ví dụ crit 10 → 15%), kẹp 0..100. (Chọn trong AskUserQuestion.)
- Môi trường: **chia đều theo thời gian chuyến đi: Rừng → Cầu → Hang** (mỗi phần ba thời lượng một môi trường, đúng thứ tự Owner liệt kê). Cách chia chính xác ở biên (làm tròn) do code ghi rõ trong log.

### 13.6 Kết quả RAID-04 đợt 2 (21/12/2026)
Báo cáo + hướng dẫn test thủ công GAS: `docs/tasks/RAID-04-REPORT.md`. Combat thật đã nối vào Raid **trên GAS** (Raid.js, Raidengine.js, RaidCombat.js mới); Vercel chưa nối. Test: RaidCombat 32, RaidCombatWiring 13, RaidEngine 71, RaidIndependence 28, RaidSettlement 30, SQL PGlite 80 PASS; tsc OK; mutation phát hiện đủ. NOT RUN: GAS thật, UI, Vercel/Supabase. Chờ Owner: hồi máu giữa trận (hao mòn nặng), loài DoHiem=Creep có vào pool không, test thủ công GAS. RAID-05 chưa bắt đầu.


### 13.7 Owner trả lời 3 câu còn mở của RAID-04 — 21/12/2026 06:37
Nguyên văn: "1. Hồi 10% sau combat / 2. Không / 3. Ok"
- (1) Sau mỗi trận combat, mỗi Minimon **còn sống** hồi **10% HP tối đa** (kẹp ở HP tối đa; con đã gục không hồi). Ghi chú diễn giải của Claude (chưa Owner xác nhận): áp dụng sau MỌI trận kể cả khi Creep bỏ chạy; làm tròn như sự kiện hồi máu cũ (`round(maxHp×10%)`).
- (2) Loài `DoHiem = Creep` **không** vào pool Creep (giữ bộ lọc Common + Rare).
- (3) Thưởng Xu/vật phẩm giữ công thức cũ trong RaidConfig tới RAID-06.

## 14. RAID-05 — Kết nối Event Catalog 200 sự kiện
### 14.1 Yêu cầu Owner — 21/12/2026 12:15
Nguyên văn: "Ok tiếp phần tiếp theo" (sau RAID-04 đợt 3) → bắt đầu RAID-05. Nguyên tắc giữ nguyên: không bật 200 sự kiện khi chưa được duyệt; không tự điền xác suất/thưởng/cân bằng; Event Log là nguồn sự thật.
Trạng thái: đang khảo sát Event Catalog hiện có.
### 14.2 Quyết định Owner (AskUserQuestion, 21/12/2026)
- Khoảng số trong catalog: **nạp nguyên như dữ liệu, mọi event vẫn TẮT** (Enabled=0); Owner duyệt từng họ/số ở RAID-06 mới bật. Không có trọng số trong catalog → weight trống = 0 = không bao giờ được chọn.
- Phạm vi: **GAS và Vercel cùng lúc** (engine hai bản giữ byte-identical).
- Nguồn dữ liệu: **script nhập từ JSONL trong repo → dòng cho tab Raid** (Claude không tự ghi Sheet; Owner dán).
### 14.3 Kết quả RAID-05 — 21/12/2026
Đã code adapter Catalog (GAS + Vercel), script JSONL→TSV, sửa lỗi pool rỗng. Test: RaidCatalog 32, Wiring 19, Engine 71, Independence 28, Settlement 30, Combat 32, SQL 80 PASS; tsc OK. NOT RUN: GAS/Vercel/Sheet thật, UI. Mọi event Catalog vẫn TẮT, không trọng số. Báo cáo: [RAID-05-REPORT.md](RAID-05-REPORT.md). Chờ Owner test thủ công GAS và duyệt các điểm §3 của báo cáo.

## 15. RAID-06 — Lịch đi/về, độ khó, cân bằng
### 15.1 Yêu cầu Owner — 21/12/2026 12:23
Nguyên văn: "Làm tiếp đi" (sau báo cáo RAID-05) → bắt đầu RAID-06. Quy tắc giữ nguyên: số xác suất/độ khó/phần thưởng/thời gian do Owner quyết, Claude không tự điền; không bật Catalog khi chưa duyệt.
Trạng thái: khảo sát lịch hiện tại + chuẩn bị câu hỏi quyết định.
### 15.2 Quyết định Owner (AskUserQuestion, 21/12/2026)
- Lịch: dùng đề xuất catalog (đi 10–60 phút, về = đi, tổng ×2, 120 giây/sự kiện).
- Lượt về: cùng bộ sự kiện, môi trường đi ngược Hang→Cầu→Rừng (Owner viết "Hàng" = Hang).
- Độ khó/phần thưởng: Claude làm công cụ mô phỏng, Owner điền số; Claude không tự điền.
### 15.3 Kết quả RAID-06 đợt 1 — 21/12/2026
Lịch đi/về (mặc định tắt, `twoLeg`), đối xứng sự kiện, môi trường xuôi/ngược, UI + kiểm tra GAS/Vercel; công cụ mô phỏng `RaidSim.js`. Test: Schedule 10, Sim 7, Wiring 21, Engine 71, Independence 28, Settlement 30, Combat 32, Catalog 32, SQL 80 PASS; tsc OK. NOT RUN: GAS/Vercel/Sheet thật, UI. Chưa làm độ khó/thưởng/trọng số vì chờ số Owner. Báo cáo: [RAID-06-REPORT.md](RAID-06-REPORT.md).

## 16. RAID-07 — Canvas, sprite, animation, playback
### 16.1 Yêu cầu Owner — 21/12/2026 12:29
Nguyên văn: "Tiếp tục đi" (sau báo cáo RAID-06) → bắt đầu RAID-07. Quy tắc: renderer chỉ ĐỌC Event Log, không ảnh hưởng gameplay/settlement; Creep dùng sprite Minimon thật; không bịa asset.
Trạng thái: đang khảo sát UI/playback hiện có.
### 16.2 Kết quả RAID-07 — 21/12/2026
Sân khấu Raid phát lại Event Log: combat theo từng đòn (`combat.acts`) với sprite Creep thật, 10 họ Catalog, môi trường + quay đầu theo `leg`. Test UI Chromium (sprite giả) 18 PASS; bộ cũ PASS; mutation phát hiện. NOT RUN: game thật/asset thật/di động. Chưa có animation riêng 200 event (chờ PNG/VFX). Báo cáo: [RAID-07-REPORT.md](RAID-07-REPORT.md).

## 17. RAID-08 — QA tổng thể
### 17.1 Yêu cầu Owner — 21/12/2026 20:09
Nguyên văn: "Bắt đầu raid 8. Việc xây dựng animation sự kiện hãy hoàn thiện trước bằng vẽ carvan. M nếu đơn giản thì sẽ thêm một task phỵ riêng để làm điều này / Việc nâng cấp ảnh cũng sẽ cần một task riêng. Tôi nghiêng về sự dụng asset pixel cho nhẹ và dòn vào 1 vài file asset / Ổn thì bắt đầu"
Diễn giải của Claude (chưa Owner xác nhận): (1) bắt đầu RAID-08 (QA tổng thể); (2) animation riêng cho từng event sẽ làm trước bằng vẽ canvas (code), tách thành **task phụ riêng** thay vì nhét vào RAID-08; (3) nâng cấp hình ảnh là **một task riêng khác**, hướng asset pixel nhẹ, gộp vào vài file asset (sprite sheet/atlas). Hai task phụ chỉ được ghi vào hồ sơ + TASK_REGISTER, chưa code.
### 17.2 Kết quả RAID-08 — 21–22/12/2026
QA tổng thể: toàn bộ bộ test Raid + chéo mode + SQL PGlite + UI Chromium + tsc PASS sau khi merge `origin/main@62702df`; thêm E2E toàn trình (9) và đo hiệu năng tham khảo. Damage Core không đổi. NOT RUN: GAS/Vercel/Supabase thật, di động, hiệu năng thật. Chưa nghiệm thu (thiếu số cân bằng + test thật + Owner). Task phụ TASK-0026/0027 đã ghi. Báo cáo: [RAID-08-QA-REPORT.md](RAID-08-QA-REPORT.md).
### 17.3 TASK-0026 (task phụ) — 22/12/2026
Owner: "Làm cả task 26 nếu đơn giản" → làm xong code animation sự kiện bằng canvas (25 motif, 200 sự kiện). Chi tiết và giới hạn: [TASK-0026](TASK-0026.md). NOT RUN: game thật/di động.

## 18. Đồng bộ nhánh Raid với main@e4145a2 (22/12/2026)
**Yêu cầu Owner:** chỉ cập nhật `feature/raid-01-audit-tests` từ `main`; không merge vào main, không deploy; file Raid ưu tiên bản nhánh feature; file dùng chung phải ghép; tạo checkpoint trước khi xử lý.
- Checkpoint: `e0b5f6d` (nội dung = `9db1e71`).
- Xung đột: `js_core.html` (ghép tay: giữ `moveLearnLevels/hasMovesheet` của main, bỏ `raidIids` theo Raid); `google-sheets.ts` (ghép danh sách SHEETS: giữ `Learn` của main và `Raid` của nhánh). `Players.js`, `route.ts` git tự ghép, đã kiểm tra đúng yêu cầu. File Raid không xung đột.
- Ghi chú: main đã chuyển nguồn học Move sang sheet `Learn` (mới hơn mô tả Movesheet trong yêu cầu) — giữ nguyên theo main. Tin yêu cầu bị cắt sau mục C; `google-sheets.ts` được ghép theo cùng nguyên tắc.
- Test: Raid Engine 71, Independence 28, Settlement 30, Combat 32, Wiring 21, Catalog 32, Schedule 10, Sim 7, E2E 9, UI 23, SQL PGlite PASS; DamageCore, OtherModes, Weather PASS; tsc 0; node --check OK; hai bản engine giống hệt.
- FAIL có sẵn trên main sạch (ngoài phạm vi): `MovesheetLearnset.selftest.cjs` (`legacy.getRange is not a function`), `ArenaDamageRegression.selftest.cjs`.
- NOT RUN: GAS thật, Vercel/Supabase thật.
- Bổ sung cùng ngày: main tiếp tục được cập nhật trong lúc xử lý; đã merge tiếp nhiều đợt, tới `main@dda39da` (10:52), không phát sinh xung đột; sau đợt cuối chạy lại test: chỉ còn 2 lỗi có sẵn (cũng FAIL trên main@dda39da), tsc 0.

## 19. Phản hồi test của Owner (22/12/2026 12:44)
- "Creep đang ở lv bằng với các minimon nên 3 đánh 1 gây mất cân bằng, gần như không mất máu. Số vàng và item kiếm được đang quá cao, không có trần." — Owner hỏi chỉnh ở đâu.
- Kết quả kiểm tra code: số Creep/level/chỉ số chỉnh được trong tab `Raid` (RandomVariables) và `RaidEvents` (`count=`); level mặc định −2 của event cũ và chỉ số Creep của event cũ đang cố định trong code; **Xu không có trần**; vật phẩm chỉ có trần khi điền `DailyCap` ở `RaidItems`.
- Chưa sửa code, chờ Owner chọn hướng và cho số.

## 20. Số cho 80 event combat (22/12/2026 12:56)
**Yêu cầu Owner:** "bạn hãy tự sửa, đừng xóa dòng, đảm bảo đủ 20 event. Không event nào có chỉ số giống nhau. Trọng số gặp phù hợp độ khó".
- `tools/raid-combat-balance.cjs` sinh `RAID-CATALOG-SHEET-BALANCE.tsv` (đủ 200 dòng; 80 dòng combat Enabled=1, bộ chỉ số khác nhau, Weight 2–20 nghịch với độ khó) và `RAID-COMBAT-3COT.tsv` (chỉ 3 cột E–G, dòng 2–81). File gốc giữ nguyên.
- Độ khó đo bằng đội gương giả lập: TB có trọng số mất ~25% HP/trận, gục cả đội ~2%/trận. KHÔNG phải số của Minimon thật; chưa test GAS.
- Claude không ghi Google Sheet; Owner dán.

## 21. Sửa trực tiếp sheet `Raid` (22/12/2026 13:02)
**Yêu cầu Owner:** "Thông tin sheet đang khác, hãy kết nối và tự sửa".
- Phát hiện: tab `Raid` thật dùng cột `EventID/EventName/EventFamily/DisplayText/EffectParams`; code đọc `Id/Name/Family/LogTemplate/RandomVariables` → trước đây **không event Catalog nào được đọc**. Vì vậy trận 3 đánh 1 Owner thấy đến từ event cũ `RaidEvents` (giải thích ở các mục trước cho rằng do tab `Raid` là sai).
- Code: `Raidengine.js` (+ bản Vercel) đọc được cả hai bộ tên cột; thêm 1 test (RaidCatalog 33 PASS).
- Đã ghi vào Google Sheet: 80 dòng combat `Raid!H2:I81` (Weight 0.12–1.2, Enabled 1), `O22:O81` (EnemyCount), `R2:R81` (EffectParams). Không đụng dòng/tab khác. Đọc lại khớp 80/80.
- Đo bằng dữ liệu Minimon/Move/TypeChart/Config thật, đội ngẫu nhiên Lv10/20/35 (không phải đội của Owner): TB có trọng số mất ~21% HP/trận, Creep bỏ chạy ~27% (hết 12 hiệp).
- Xóa `RAID-COMBAT-3COT.tsv`, `RAID-CATALOG-SHEET-BALANCE.tsv`, `tools/raid-combat-balance.cjs` (mục 20, sai cấu trúc cột).
- Cần Owner: dán `Raidengine.js` lên GAS; cân nhắc `RaidEvents!D2:D3 = 0` (tắt EV_ENEMY/EV_PACK). 120 dòng không combat đang Enabled=1 nhưng Weight trống → không xuất hiện.
- NOT RUN: GAS thật.

## 22. Trọng số REST và EV_ITEM (22/12/2026 16:55)
**Yêu cầu Owner:** "Đặt luôn đi".
- Đã ghi Google Sheet: `Raid!H82:H101` = 0.6 (20 event REST, tổng 12); `RaidEvents!C4` (EV_ITEM) 12 → 4. Đọc lại khớp. Số 0.6 và 4 do Claude đề xuất.
- `EV_ITEM` có hiệu lực ngay; `REST` chỉ chạy sau khi dán `Raidengine.js` mới. `EV_ENEMY`/`EV_PACK` chưa tắt.
