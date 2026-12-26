# LEGACY TASK REGISTER — READ-ONLY SNAPSHOT

> Superseded by `project_tracking/` for active work and `project_tracking/TASKS/COMPLETED/` for accepted work. Do not use this file as the current task status source. Historical task descriptions and event history remain for reference.

> **Legacy numbering:** all TASK-xxxx entries below retain their historical identifiers. Current project codes use #0001, #0002, ...; small work uses Minitask #0001 onward. See `project_tracking/TASKS/README.md`.

# MINIMON BATTLE — TASK REGISTER

> **Lưu ý:** Phần bảng và diễn biến bên dưới là snapshot lịch sử ngày 22/12/2026; giữ nguyên để truy nguyên. Không dùng trạng thái cũ làm nguồn hiện hành.

> **Một công việc độc lập = một mã TASK.** Các bước khảo sát, triển khai theo mode, kiểm thử và sửa lỗi con được ghi trong mục tiêu của task, không tạo mã task riêng.
>
> Snapshot: cập nhật 22/12/2026 sau khi Owner xác nhận test GAS thành công cho Raid TASK-0024/TASK-0026; PR #64 đã merge main. Trạng thái GAS và Vercel vẫn được theo dõi riêng.


> **Quy tắc branch theo Owner (TASK-0024):** chỉ dùng `feature/raid-01-audit-tests` xuyên suốt Raid; không tạo branch/worktree phụ cho RAID-02/03. Mọi yêu cầu và tiến độ phải cập nhật trong `docs/tasks/TASK-0024.md` trước/sau khi thực hiện; Issue #53 dùng để bàn giao mốc quan trọng.

## Quy ước trạng thái

| Trạng thái | Ý nghĩa |
|---|---|
| **Chưa bắt đầu** | Chưa có báo cáo thực hiện. |
| **Đang làm** | Có hoạt động/triển khai nhưng chưa nghiệm thu. |
| **Đã code – chưa kiểm thử** | Có thay đổi source nhưng thiếu kiểm thử cần thiết. |
| **Chưa kiểm thử** | Chưa có bằng chứng test phù hợp; có thể đã có unit/harness ở lớp khác. |
| **Chờ khảo sát/duyệt** | Chưa đủ kiến trúc hoặc quyết định để triển khai. |
| **Bị chặn** | Thiếu dữ liệu, quyền, môi trường hoặc phụ thuộc. |
| **Hoàn thành** | Đạt tiêu chí nghiệm thu và có bằng chứng đúng mode/runtime, được chủ dự án chấp nhận. |

**Không đánh đồng:** unit test ≠ gameplay; Gallery ≠ gameplay acceptance; build READY ≠ Production đã cập nhật; GitHub commit ≠ GAS deployment.

## Danh sách task chính thức

| Mã | Tên tóm tắt | Trạng thái hiện tại | AI giao lần cuối | Issue |
|---|---|---|---|---|
| [TASK-0001](TASK-0001.md) | Size Shift | Chưa kiểm thử gameplay | Chưa xác minh | #2 |
| [TASK-0002](TASK-0002.md) | Clone | Chưa kiểm thử gameplay/regression đa mode | Chưa xác minh | #3; #16–#20 nhập vào |
| [TASK-0003](TASK-0003.md) | Summon | Đang làm; chưa nghiệm thu toàn hệ thống | Claude1 (báo cáo trước đây; lần giao mới nhất chưa xác minh) | #7; #8–#15 nhập vào |
| [TASK-0004](TASK-0004.md) | Thử chuyển getSpriteMeta sang Vercel | Chưa có báo cáo | Chưa xác minh | #4 |
| [TASK-0005](TASK-0005.md) | Vercel MVP – Dungeon và môi trường Preview | Hoàn thành Preview read-only; gameplay write chưa kiểm thử/bị chặn | Chưa xác minh | #21; #32 ghi lịch sử promote |
| [TASK-0006](TASK-0006.md) | Chuyển Reward Hub sang Vercel | Đã merge; chưa deploy Production | Chưa xác minh | #22; PR #23 |
| [TASK-0007](TASK-0007.md) | QA-FIX – Sửa lỗi UI và gameplay theo nhóm | Đang làm; chưa nghiệm thu tổng | Chưa xác minh | #24; #25–#31 nhập vào |
| [TASK-0008](TASK-0008.md) | UI-01 – Trạng thái khả dụng Minimon và giao diện hành động | Đã code một phần; chưa kiểm thử browser/gameplay đầy đủ | Chưa xác minh | #33; #34–#39 nhập vào |
| [TASK-0009](TASK-0009.md) | Kiến trúc nền tảng GAS/Vercel/Sheets | Chưa bắt đầu | Chưa giao | Backlog Work Register A |
| [TASK-0010](TASK-0010.md) | Core gameplay và ma trận hỗ trợ các mode | Chưa bắt đầu | Chưa giao | Work Register B–C |
| [TASK-0011](TASK-0011.md) | Dữ liệu Minimon và Content | Chưa bắt đầu | Chưa giao | Work Register D |
| [TASK-0012](TASK-0012.md) | Economy và Progression | Chưa bắt đầu | Chưa giao | Work Register E |
| [TASK-0013](TASK-0013.md) | MoveEffect framework và tương tác combat | Chưa bắt đầu ngoài các hiệu ứng đang xử lý | Chưa giao | Work Register F; liên kết #2/#3/#7 |
| [TASK-0014](TASK-0014.md) | UI, trải nghiệm và hiệu năng | Chưa bắt đầu | Chưa giao | Work Register G |
| [TASK-0015](TASK-0015.md) | Art, Animation, VFX và Audio | Chưa bắt đầu | Chưa giao | Work Register H |
| [TASK-0016](TASK-0016.md) | QA, Regression và Release Operations | Chưa bắt đầu | Chưa giao | Work Register I |
| [TASK-0017](TASK-0017.md) | Hoàn thiện Arena / Đấu trường | READY — khảo sát mode | Chưa giao | #46 |
| [TASK-0018](TASK-0018.md) | Hoàn thiện 1vs1 | READY — khảo sát mode | Chưa giao | #47 |
| [TASK-0019](TASK-0019.md) | Hoàn thiện Global Champion / Champion | READY — khảo sát mode | Chưa giao | #48 |
| [TASK-0020](TASK-0020.md) | Hoàn thiện RPG / Phiêu lưu | READY — khảo sát mode | Chưa giao | #49 |
| [TASK-0021](TASK-0021.md) | Hoàn thiện Static / TS | READY — xác minh kiến trúc trước | Chưa giao | #50 |
| [TASK-0022](TASK-0022.md) | Hoàn thiện Tower Defense (TD) | READY — khảo sát mode | Chưa giao | #51 |
| [TASK-0023](TASK-0023.md) | Hoàn thiện Dungeon | READY — khảo sát mode | Chưa giao | #52 |
| TASK-0024 | Hoàn thiện Raid | DONE 22/12/2026 — Owner xác nhận GAS test thành công, Vercel tạm ổn; xem `DONE/TASK-0024-RAID.md` | Claude / Owner | #53 closed |
| [TASK-0025](TASK-0025.md) | Weather System | COMPLETE theo xác nhận Owner; gameplay acceptance vẫn NOT RUN | Claude1 / Owner xác nhận | #56 |
| TASK-0026 | Raid: animation sự kiện bằng Canvas (task phụ của TASK-0024) | DONE 22/12/2026 — xem `DONE/TASK-0026-RAID-CANVAS.md` | Claude / Owner | archived |
| [TASK-0027](TASK-0027.md) | Raid: nâng cấp hình ảnh, asset pixel nhẹ gộp atlas (task phụ của TASK-0024) | PLANNED — chưa bắt đầu | Claude / Owner | chưa tạo |

## Quy tắc AI được giao lần cuối

- Ghi AI được giao gần nhất có bằng chứng trong lịch sử giao việc.
- Người đăng comment hoặc người tạo Issue không mặc nhiên là AI thực hiện.
- Nếu Issue không có assignee và không có báo cáo giao việc rõ ràng: ghi **Chưa xác minh**.
- Mỗi lần giao mới phải cập nhật tên AI, ngày giao, người giao, phạm vi và link bằng chứng trong file task.

## Completed task archive

Task đã nghiệm thu được chuyển sang DONE/; danh sách tên chính thức ở DONE/DONE_LIST.md. Không đưa các task đã lưu trữ vào bảng theo dõi đang hoạt động. Các task mode vẫn chịu trách nhiệm kiểm tra adapter/gameplay của mode, không mở lại task nền tảng đã hoàn thành.


## Quy tắc cập nhật kết quả

1. Mỗi task chỉ có một file hồ sơ.
2. Chia nhỏ thành các phần việc/checklist trong mục tiêu; không tạo TASK con cho từng mode hoặc từng bước.
3. Nếu thực sự phát sinh một mục tiêu độc lập, tạo TASK mới và ghi quan hệ phụ thuộc.
4. Cập nhật commit SHA, PR, branch, files changed, test, môi trường và bằng chứng.
5. Tách riêng static/code review, unit, integration, Gallery, gameplay đúng mode, cross-mode regression, build, deployment verification và post-deploy smoke.
6. Không merge/deploy nếu chưa có phê duyệt rõ ràng của chủ dự án.
7. Issue cũ được giữ làm lịch sử tham chiếu; các Issue con đã nhập vào task cha sẽ được đóng với lý do duplicate/absorbed và trỏ về mã task chính.

## Mẫu task

Dùng mẫu chuẩn [project_tracking/templates/TASK_TEMPLATE.md](../../project_tracking/templates/TASK_TEMPLATE.md). Không tạo mã mới cho cùng một mục tiêu đã có.

## Release / hotfix 2026-12-17

- PR #55 đã squash-merge vào `main`, commit `c72e0cc007c2eecf99c4a451cbdcaaf5881a5ea8`.
- Vercel Production deployment `dpl_AivwBvgGKsCLiqvRMh7213YpbfqJ` đạt READY cho đúng commit trên; alias https://myminimon.vercel.app.
- Phạm vi: Arena pool fallback và đội hình; quy tắc khóa Minimon theo Phòng tập/Trung tâm nhận thưởng; RPG rarity pool theo tầng; animation xe/khói; bỏ caption trùng khi tải Phòng huấn luyện; bỏ khóa chéo RPG/Global Champion đối với Dungeon; màu/pattern attack range; animation nhận thưởng Dungeon.
- Trạng thái task: code đã merge/deploy; **gameplay QA NOT RUN / chờ Owner kiểm tra**. Không đánh dấu TASK-0017 hoặc TASK-0023 hoàn thành tổng thể.
- Không có bằng chứng deploy GAS trong release này.


## Raid progress update — 2026-12-20

- TASK-0025 đã được Owner xác nhận hoàn thành; dependency gate cho Raid được gỡ. Xem [TASK-0025](TASK-0025.md).
- Claude1 đã hoàn tất RAID-01 audit + deterministic harness: `tests/raid/RaidEngine.selftest.cjs` **71 PASS / 0 FAIL**; báo cáo tại [RAID-01-AUDIT-REPORT.md](https://github.com/quangvt221-ux/Mimon-appscript-code/blob/feature/raid-01-audit-tests/docs/tasks/RAID-01-AUDIT-REPORT.md).
- Branch `feature/raid-01-audit-tests` đã đồng bộ `origin/main@cec177d` bằng merge `966abf7` (không conflict, không còn diverged). Branch chứa thêm báo cáo và thay đổi RAID-02; chưa merge/deploy. Chi tiết: [TASK-0024 §10](TASK-0024.md).
- RAID-02 có báo cáo **28 PASS / 0 FAIL / 0 SKIP** cho static/sandbox tests; GAS thật, Supabase thật, API/browser/gameplay và test đồng thời vẫn **NOT RUN**. Migration SQL chưa được xác nhận đã chạy.
- Không merge/deploy branch. TASK-0024 vẫn IN PROGRESS; chưa nghiệm thu Raid tổng thể.
- 20/12/2026: kế hoạch kiểm thử runtime RAID-02, mâu thuẫn tài liệu/source và câu hỏi chờ Owner nằm ở [TASK-0024 §10](TASK-0024.md). RAID-03 chưa bắt đầu.
- 20/12/2026 13:47: Owner trả lời 5 câu hỏi RAID-02 (nhận thưởng ở Raid; 1 lần/ngày/Minimon + chỉ số nghỉ theo ngày; sửa GAS+Vercel cùng lúc). Ghi ở TASK-0024 §11. Còn 4 câu mở Q-A..Q-D; RAID-03 chưa bắt đầu.
- 20/12/2026 13:51: Owner chốt Q-A..Q-D (ngày giờ VN 00:00; tính lượt khi bắt đầu, thu hồi vẫn mất; chỉ đếm lượt + chặn, không hệ số). Ghi ở TASK-0024 §11.1. RAID-03 chưa bắt đầu.
- 20/12/2026 13:54: Owner chốt UI: Minimon hết lượt ngày hiển thị nhưng làm mờ, không chọn được (TASK-0024 §11.2). RAID-03 chưa bắt đầu.
- 20/12/2026 13:55: Owner lệnh bắt đầu RAID-03; phạm vi ghi ở TASK-0024 §12. Trạng thái RAID-03: ĐANG LÀM.
- 20/12/2026: RAID-03 code xong (GAS + Vercel): không XP/nghỉ, 1 lượt/ngày/Minimon, snapshot bất biến. Test: 30 + 71 + 28 PASS, SQL PGlite 80 PASS. NOT RUN: GAS/Supabase/Vercel/trình duyệt thật. Báo cáo: RAID-03-SETTLEMENT-REPORT.md. Chờ Owner test thủ công. RAID-04 chưa bắt đầu.
- 20/12/2026 20:46: Owner bỏ test Vercel/Supabase, chỉ test GAS; lệnh tiếp tục RAID-04. Đã khảo sát source + thiết kế (RAID-04-COMBAT-DESIGN.md); 10 quyết định combat chờ Owner. RAID-04 code chưa bắt đầu.
- 21/12/2026: RAID-04 đợt 1: Owner chốt 4 quyết định combat (TASK-0024 §13.2); xong khung RaidCombat.js (TẮT, chưa nối) + 22 test PASS. Gameplay Raid không đổi. Còn nhiều quy tắc combat chờ Owner.
- 21/12/2026: RAID-04 đợt 2 xong trên GAS (combat thật nối vào Raid; Vercel chưa nối). 32+13 test mới PASS, các bộ cũ PASS. Báo cáo RAID-04-REPORT.md. Chờ Owner test thủ công GAS và 3 câu hỏi (hồi máu, DoHiem=Creep, Vercel). RAID-05 chưa bắt đầu.

- 21/12/2026: RAID-04 đợt 3: Owner chốt hồi 10% HP sau combat, DoHiem=Creep không vào pool, thưởng giữ công thức cũ tới RAID-06. Đã code + test (Wiring 15, Engine 71, Combat 32, Settlement 30, Independence 28, SQL 80 PASS). NOT RUN: GAS thật/Vercel/Supabase/trình duyệt. RAID-05 chưa bắt đầu.
- 21/12/2026: RAID-05 xong code (adapter Event Catalog GAS+Vercel, script JSONL→TSV, mọi event tắt/không weight). 32+4 test mới PASS, bộ cũ PASS. Báo cáo RAID-05-REPORT.md. Chờ Owner test thủ công GAS. RAID-06 chưa bắt đầu.
- 21/12/2026: RAID-06 đợt 1: lịch đi/về (twoLeg, mặc định tắt) + công cụ mô phỏng RaidSim. 17 test mới PASS, bộ cũ PASS. Độ khó/thưởng/trọng số chờ số của Owner. Báo cáo RAID-06-REPORT.md. RAID-07 chưa bắt đầu.
- 21/12/2026: RAID-07 xong sân khấu phát lại log (combat từng đòn, sprite Creep thật, 10 họ Catalog, đi/về). 18 test UI Chromium (asset giả) PASS. Chưa test game thật; chưa có animation riêng 200 event. Báo cáo RAID-07-REPORT.md. RAID-08 chưa bắt đầu.
- 22/12/2026: RAID-08 QA tổng thể: toàn bộ test PASS sau merge main (E2E 9 mới); NOT RUN: GAS/Vercel/Supabase thật. Báo cáo RAID-08-QA-REPORT.md. TASK-0024 vẫn IN PROGRESS chờ test thật + số cân bằng + Owner nghiệm thu. Đã tạo TASK-0026/0027 (PLANNED).
- 22/12/2026: TASK-0026 code xong: 100 variant → 25 motif canvas, 200 sự kiện đều có cảnh; UI Chromium 23 PASS (asset giả). NOT RUN: game thật/di động. TASK-0027 vẫn PLANNED.
- 22/12/2026: Đã lập báo cáo tổng hợp TASK-0024 (TASK-0024-BAO-CAO-TONG-HOP.md) và báo cáo TASK-0026 (TASK-0026-BAO-CAO.md).


## Raid — cập nhật trạng thái 22/12/2026

- TASK-0024: Owner xác nhận test GAS thành công, tạm chấp nhận hồ sơ. PR #64 đã merge vào main (merge commit `6fb0709d4342a3e19329500cb0195fbbce11da63`). Supabase RAID-03 migration và quyền service_role đã áp dụng; Vercel post-migration smoke test vẫn chờ Owner kiểm tra, không ghi PASS trước khi có kết quả.
- TASK-0026: Owner xác nhận test GAS thành công; đánh dấu COMPLETE trong phạm vi Canvas + GAS. Mobile/performance dài hạn chưa kiểm thử.
- TASK-0027: vẫn PLANNED, chưa bắt đầu.
