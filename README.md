# MINIMON BATTLE – AI DEVELOPMENT WORKSPACE

Bộ tài liệu này quy định cách ChatGPT, Claude và Google Antigravity phối hợp phát triển Minimon Battle.

## 1. Cấu trúc repository hiện tại

Dự án đang có hai repository:
- **Repository Assets:** chứa sprites, VFX, audio, UI và các tài nguyên game.
- **Repository Code:** chứa hai thư mục triển khai độc lập: Google Apps Script (GAS) và Vercel. Tài liệu hướng dẫn hiện có nằm ở cấp gốc repository Code.

Không tự ý đổi tên, di chuyển hoặc chia tách repository. Cần kiểm kê trước khi thay đổi cấu trúc.

## 2. Nguyên tắc nền tảng

1. GAS và Vercel là hai triển khai độc lập.
2. Không đồng bộ hoặc sao chép code giữa hai bản nếu chưa có yêu cầu rõ ràng.
3. Có thể chia sẻ đặc tả gameplay, quy tắc dữ liệu và tiêu chuẩn asset.
4. Mỗi nhiệm vụ có phạm vi file, tiêu chí nghiệm thu và người/AI phụ trách.
5. Mặc định AI làm việc tách biệt để tránh ghi đè. Tuy nhiên, chỉ đạo cụ thể của Owner được ưu tiên: nếu Owner yêu cầu một branch duy nhất cho task, tất cả AI phải dùng đúng branch đó, không tạo branch/worktree phụ. Với TASK-0024 Raid, branch duy nhất là `feature/raid-01-audit-tests`.
6. Không AI nào tự merge vào nhánh chính hoặc triển khai production khi chưa được chủ dự án duyệt.
7. Đọc tài liệu và code hiện hữu trước khi đề xuất hoặc sửa đổi.

## 3. Các tài liệu trong bộ này

- `AI_MANAGEMENT/AI_WORK_RULES.md`: quy tắc bắt buộc cho mọi AI.
- `AI_MANAGEMENT/AI_TASK_BOARD.md`: bảng theo dõi nhiệm vụ.
- `AI_MANAGEMENT/TASK_TEMPLATE.md`: mẫu giao việc.
- `AI_MANAGEMENT/HANDOFF_REPORT_TEMPLATE.md`: mẫu báo cáo bàn giao.
- `AI_MANAGEMENT/PULL_REQUEST_CHECKLIST.md`: checklist trước khi merge.
- `AI_MANAGEMENT/PARALLEL_WORKFLOW.md`: quy trình phối hợp song song.
- `DOCUMENTATION/PROJECT_MAP_TEMPLATE.md`: mẫu kiểm kê cấu trúc code và tài liệu.
- `DOCUMENTATION/SHARED_ASSET_RULES.md`: quy tắc sử dụng repository asset.
- `DOCUMENTATION/UI_INTERACTION_AND_AVAILABILITY_RULES.md`: chuẩn UI cho trạng thái nút bấm và Minimon không khả dụng; quy định điều kiện enable/disable, tooltip lý do, đồng bộ trạng thái và tiêu chí QA.
- `DOCUMENTATION/UI_AVAILABILITY_AUDIT.md`: ma trận audit source theo mode, các thay đổi UI đã làm, kết quả syntax/harness và phần browser QA còn chờ cho GAS/Vercel.
- `GAME_MECHANICS/ARENA_LEVEL_BALANCE_PROPOSAL.md`: phân tích công thức level creep/Boss hiện tại và các phương án cân bằng; tham khảo lịch sử đề xuất, không thay thế các quyết định đã chốt sau đó.
- `GAME_MECHANICS/ARENA_GAMEPLAY_SPEC.md`: đặc tả Arena (Stage + Endless), đối chiếu code và QA gates.
- `GAME_MECHANICS/ARENA_TYPE_POOL_SPEC.md`: đặc tả Type Pool weighted, cơ cấu Common/Rare/Ultra Boss của ba wave, chống trùng theo wave và quy tắc level creep/Boss đã được Owner duyệt.
- `GAME_MECHANICS/DAMAGE_SYSTEM_COMPLETION.md`: tổng kết task Damage System đã được Owner khép lại sau PR #45; phân biệt source integration với gameplay QA.
- `GAME_MECHANICS/12A_MOVE_EFFECT_GUIDE.md` và `12B_MOVE_EFFECT_CATALOG.md`: hướng dẫn và catalog MoveEffect; section 17 tổng hợp hp-/hpo-, Shield, Armor, Reflect, Thorn, True/Fixed Damage và các cơ chế liên quan.
- `docs/tasks/TASK_REGISTER.md`: danh sách task chính thức; TASK-0017–TASK-0024 theo dõi hoàn thiện từng mode.
- `docs/tasks/TASK-0017.md`–`TASK-0024.md`: task riêng cho Arena, 1vs1, Global Champion, RPG, Static/TS, TD, Dungeon và Raid.
- `AI_MANAGEMENT/PROJECT_DECISION_LOG.md`: quyết định đóng task Damage System và chuyển sang hoàn thiện từng mode.
- `AI_MANAGEMENT/CURRENT_HANDOFF.md`: trạng thái hiện tại và hướng dẫn tiếp tục công việc.
- `docs/MOVESHEET_LEARNSET_ARCHITECTURE.md`: quy tắc nguồn dữ liệu Movesheet, ký hiệu b/y/x/số cấp, contract GAS/Vercel.
- `docs/MOVESHEET_LEARNSET_HANDOFF.md`: bàn giao implementation, các file đã sửa và test cases.
- `tests/MovesheetLearnset.selftest.cjs`: regression self-test cho parser Movesheet và legacy fallback.

## 4. Cách cài đặt

1. Tải và giải nén bộ tài liệu.
2. Sao lưu repository Code trước khi thêm tài liệu.
3. Chép hai thư mục `AI_MANAGEMENT` và `DOCUMENTATION` vào cấp gốc repository Code.
4. Không ghi đè tài liệu đang có. Nếu trùng tên, so sánh nội dung và hợp nhất thủ công.
5. Điền thông tin còn thiếu trong `PROJECT_MAP_TEMPLATE.md`.
6. Commit tài liệu sau khi kiểm tra.

## 5. Quy trình ngắn gọn

Yêu cầu → Task ID → đặc tả → chia việc độc lập → AI làm trên branch/worktree riêng → báo cáo → kiểm thử → review → chủ dự án duyệt merge.

**GitHub là nơi lưu lịch sử và kết quả chính thức.** Nội dung trao đổi trong cửa sổ chat không thay thế task, commit, diff hoặc báo cáo trong repository.
