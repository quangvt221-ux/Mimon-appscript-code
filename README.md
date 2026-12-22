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

## 3. Cấu trúc tài liệu hiện hành

Tài liệu dự án được phân thành ba khu vực:

- `project_humanread/`: tài liệu cho người đọc, người thiết kế và người vận hành nội dung.
- `project_knowledge/`: kiến trúc và quy tắc nền tảng chính thức để AI/coder đọc trước khi sửa code.
- `project_tracking/`: hồ sơ task, coding test, log, incident và release.

Các tài liệu học chiêu được phân loại:

| Khu vực | Tài liệu | Vai trò |
|---|---|---|
| Human Read | `project_humanread/05_MOVE_LEARNING.md` | Giải thích sheet Learn, wildcard và giá học cho người thiết kế |
| Knowledge | `project_knowledge/05_MOVE_LEARNING.md` | Contract kiến trúc chính thức cho Learn |
| Tracking | `project_tracking/TASKS/MOVE-LEARNSET-001.md` | Tiến độ, commit, QA và việc còn lại |
| Tracking | `project_tracking/CODING_TESTS/TEST-20261222-001-movesheet-pricing.md` | Bằng chứng kiểm tra kỹ thuật |
| Tests | `tests/MovesheetLearnset.selftest.cjs` | Mã regression self-test |

Không dùng tracking làm nguồn kiến trúc; không dùng humanread thay cho contract kỹ thuật. Khi sửa behavior, đọc Knowledge trước và kiểm tra Tracking để biết trạng thái triển khai.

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
