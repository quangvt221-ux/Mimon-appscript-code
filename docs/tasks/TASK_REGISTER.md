# MINIMON BATTLE — TASK REGISTER

> **Mã task là định danh chính thức.** GitHub Issue/PR chỉ là nơi thảo luận và giao việc; không dùng số Issue làm mã task.
>
> Snapshot lập từ Project Knowledge Base 13/12/2026 và GitHub repository kiểm tra ngày 14/12/2026. Đây là branch tài liệu chờ review, chưa merge vào `main`.

## 1. Trạng thái chuẩn

| Trạng thái | Ý nghĩa |
|---|---|
| **Chưa bắt đầu** | Chưa có báo cáo thực hiện. |
| **Đang làm** | Có hoạt động/triển khai hoặc khảo sát đang tiếp diễn. |
| **Đã code – chưa kiểm thử** | Đã có thay đổi source nhưng chưa kiểm thử ở lớp cần thiết. |
| **Chưa kiểm thử** | Chưa có bằng chứng test phù hợp; có thể đã có unit/harness ở lớp khác. |
| **Chờ khảo sát/duyệt** | Chưa đủ kiến trúc hoặc quyết định để triển khai. |
| **Bị chặn** | Thiếu dữ liệu, quyền, môi trường hoặc phụ thuộc. |
| **Hoàn thành** | Đạt tiêu chí nghiệm thu, test đúng mode/runtime và được chủ dự án chấp nhận. |

**Quy tắc:** Unit test PASS không đồng nghĩa gameplay PASS; Gallery không thay thế gameplay; build READY không đồng nghĩa Production đã cập nhật. Ghi từng lớp test: static, unit, integration, Gallery, gameplay target mode, cross-mode regression, build, deployment verification, post-deploy smoke.

## 2. Quy tắc AI được giao lần cuối

- Cột **AI giao lần cuối** ghi AI có bằng chứng được giao gần nhất, không lấy người viết comment hoặc người tạo Issue làm AI.
- Nếu GitHub Issue không có assignee và lịch sử không nói rõ AI: ghi **Chưa xác minh**.
- Khi giao lại, cập nhật tên AI, ngày giao, người giao, phạm vi và link comment/PR trong file task.
- Không dùng trạng thái GitHub Open/Closed thay cho trạng thái nghiệm thu thực tế.

## 3. Danh sách task hiện có

| Mã task | Tên tóm tắt | Trạng thái hiện tại | AI giao lần cuối | Issue / PR |
|---|---|---|---|---|
| [TASK-0001](TASK-0001.md) | Size Shift cho Arena | Chưa kiểm thử gameplay | Chưa xác minh | #2 |
| [TASK-0002](TASK-0002.md) | Clone cho Arena | Chưa kiểm thử gameplay | Chưa xác minh | #3 |
| [TASK-0003](TASK-0003.md) | Thử chuyển getSpriteMeta sang Vercel | Chưa có báo cáo | Chưa xác minh | #4 |
| [TASK-0004](TASK-0004.md) | Hoàn thiện Summon toàn hệ thống | Đang làm | Claude1 (báo cáo triển khai; lần giao gần nhất chưa xác minh) | #7; PR #6 |
| [TASK-0005](TASK-0005.md) | Đăng ký Move Summon trong Sheet Move | Bị chặn – thiếu Sheet và dữ liệu Move | Chưa xác minh | #8 |
| [TASK-0006](TASK-0006.md) | Đồng bộ Config SummonStatRate | Chưa bắt đầu | Chưa xác minh | #9 |
| [TASK-0007](TASK-0007.md) | Khảo sát tích hợp Summon ở RPG/TD/Dungeon/Static | Chưa bắt đầu | Chưa xác minh | #10 |
| [TASK-0008](TASK-0008.md) | Triển khai Summon cho RPG | Chờ khảo sát/duyệt | Chưa xác minh | #11 |
| [TASK-0009](TASK-0009.md) | Triển khai Summon cho TD | Chưa kiểm thử / cần đối chiếu source | Chưa xác minh | #12 |
| [TASK-0010](TASK-0010.md) | Triển khai Summon cho Dungeon | Chờ khảo sát/duyệt | Chưa xác minh | #13 |
| [TASK-0011](TASK-0011.md) | Triển khai Summon cho Static/TS | Chờ khảo sát/duyệt | Chưa xác minh | #14 |
| [TASK-0012](TASK-0012.md) | Kiểm thử tích hợp Summon và hồi quy | Chưa kiểm thử tích hợp/gameplay | Chưa xác minh | #15 |
| [TASK-0013](TASK-0013.md) | Khảo sát Clone cho RPG | Chưa bắt đầu | Chưa xác minh | #16 |
| [TASK-0014](TASK-0014.md) | Khảo sát Clone cho TD | Chưa bắt đầu | Chưa xác minh | #17 |
| [TASK-0015](TASK-0015.md) | Khảo sát Clone cho Dungeon | Chưa bắt đầu | Chưa xác minh | #18 |
| [TASK-0016](TASK-0016.md) | Khảo sát Clone cho Static/TS | Chưa bắt đầu | Chưa xác minh | #19 |
| [TASK-0017](TASK-0017.md) | Kiểm thử tích hợp và hồi quy Clone | Chưa kiểm thử gameplay/regression | Chưa xác minh | #20 |
| [TASK-0018](TASK-0018.md) | Vercel MVP chơi được qua Dungeon | Hoàn thành phạm vi Preview read-only; gameplay write còn bị chặn | Chưa xác minh | #21 |
| [TASK-0019](TASK-0019.md) | Chuyển Reward Hub sang Vercel | Đã merge; chưa deploy Production | Chưa xác minh | #22; PR #23 |
| [TASK-0020](TASK-0020.md) | Kế hoạch sửa lỗi UI/gameplay QA-FIX-01 | Đang làm | Chưa xác minh | #24 |
| [TASK-0021](TASK-0021.md) | Khóa nút nâng cấp Phòng tập khi thiếu xu | Chưa có báo cáo / cần kiểm thử | Chưa xác minh | #25 |
| [TASK-0022](TASK-0022.md) | Khôi phục danh sách Ability | Chưa có báo cáo / cần kiểm thử | Chưa xác minh | #26 |
| [TASK-0023](TASK-0023.md) | Khôi phục ảnh Item trong Túi đồ | Chưa có báo cáo / cần kiểm thử | Chưa xác minh | #27 |
| [TASK-0024](TASK-0024.md) | Sửa ảnh Minimon/Asset Dungeon chập chờn | Chưa có báo cáo / cần kiểm thử | Chưa xác minh | #28 |
| [TASK-0025](TASK-0025.md) | Sửa trạng thái ván Static khi rút lui sớm | Chưa có báo cáo / chưa kiểm thử | Chưa xác minh | #29 |
| [TASK-0026](TASK-0026.md) | Sửa AI/Boss pathfinding ở góc bản đồ Static | Chưa có báo cáo / chưa kiểm thử | Chưa xác minh | #30 |
| [TASK-0027](TASK-0027.md) | Thêm xoay bản đồ Static/TS | Chưa có báo cáo / chưa kiểm thử | Chưa xác minh | #31 |
| [TASK-0028](TASK-0028.md) | Promote RPG/Static/TD services lên main | Đã merge/promote; gameplay chưa nghiệm thu | Chưa xác minh | #32 |
| [TASK-0029](TASK-0029.md) | Khóa Minimon đang bận ở màn Phiêu lưu | Đã code; chưa kiểm thử gameplay | Chưa xác minh | #33 |
| [TASK-0030](TASK-0030.md) | Hiện Minimon bận trong bộ chọn Phòng tập | Đã code; harness 3/3; gameplay chưa kiểm thử | Chưa xác minh | #34 |
| [TASK-0031](TASK-0031.md) | Hiện Minimon không khả dụng trong Global Champion | Đã code; harness PASS; gameplay chưa kiểm thử | Chưa xác minh | #35 |
| [TASK-0032](TASK-0032.md) | Tooltip lý do khóa ở Dungeon và 1vs1 | Đã code; browser chưa kiểm thử | Chưa xác minh | #36 |
| [TASK-0033](TASK-0033.md) | Kiểm kê trạng thái nút/chọn Minimon các mode | Đang làm; audit chưa hoàn tất | Chưa xác minh | #37 |
| [TASK-0034](TASK-0034.md) | Hiển thị cooldown realtime cho chiêu Arena | Đã code; UI harness 6/6; gameplay chưa kiểm thử | Chưa xác minh | #38 |
| [TASK-0035](TASK-0035.md) | Browser QA riêng GAS và Vercel cho UI-01 | Chưa kiểm thử; source/deployment chưa đồng bộ | Chưa xác minh | #39 |
| [TASK-0036](TASK-0036.md) | Bản đồ kiến trúc GAS/Vercel/Sheets | Chưa bắt đầu | Chưa giao | Backlog mới |
| [TASK-0037](TASK-0037.md) | API, xác thực, quyền và dữ liệu người chơi | Chưa bắt đầu | Chưa giao | Backlog mới |
| [TASK-0038](TASK-0038.md) | Backup, release, quota và hiệu năng nền tảng | Chưa bắt đầu | Chưa giao | Backlog mới |
| [TASK-0039](TASK-0039.md) | Battle lifecycle, unit AI và công thức chiến đấu | Chưa bắt đầu | Chưa giao | Backlog mới |
| [TASK-0040](TASK-0040.md) | Ma trận hỗ trợ tính năng theo game mode | Chưa bắt đầu | Chưa giao | Backlog mới |
| [TASK-0041](TASK-0041.md) | Từ điển dữ liệu Minimon/Evolution/Move/Item/Config/Asset | Chưa bắt đầu | Chưa giao | Backlog mới |
| [TASK-0042](TASK-0042.md) | Bản đồ Economy/Inventory/Gacha/Shop/Rewards | Chưa bắt đầu | Chưa giao | Backlog mới |
| [TASK-0043](TASK-0043.md) | Chuẩn hóa MoveEffect và tương tác combat | Chưa bắt đầu | Chưa giao | Backlog mới |
| [TASK-0044](TASK-0044.md) | Kiểm kê UI, trải nghiệm và hiệu năng màn hình | Chưa bắt đầu | Chưa giao | Backlog mới |
| [TASK-0045](TASK-0045.md) | Kiểm kê Art/Sprite/Animation/VFX/Audio | Chưa bắt đầu | Chưa giao | Backlog mới |
| [TASK-0046](TASK-0046.md) | Bộ QA regression và quy trình release | Chưa bắt đầu | Chưa giao | Backlog mới |

## 4. Quy tắc cập nhật task

1. Trước khi giao việc, cập nhật **AI giao lần cuối**, ngày giao và phạm vi.
2. Khi AI báo cáo, cập nhật riêng phần **Kết quả / bằng chứng** trong file task; không chỉ sửa trạng thái.
3. Ghi commit SHA, PR, branch, file thay đổi, test và môi trường.
4. Nếu một Issue có nhiều phần độc lập, tách task con mới; không tạo mã mới cho cùng một công việc đã có.
5. Issue trùng/PR liên quan chỉ được ghi vào cột liên kết; không nhân đôi mã task.
6. Không xóa lịch sử cũ. Nếu đổi phạm vi, ghi rõ lý do và liên kết task thay thế.

## 5. Liên kết

- [Task template](TASK_TEMPLATE.md)
- [Thư mục hồ sơ task](./)
