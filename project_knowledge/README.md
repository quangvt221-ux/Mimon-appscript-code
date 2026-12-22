# Project Knowledge

Kho tài liệu nền tảng và lịch sử đã được ổn định của Minimon Battle.

## Phạm vi
- Chứa tài liệu kiến trúc, hệ thống, gameplay, nội dung, vận hành, QA, quyết định và handoff.
- Đây là khu vực knowledge/archive để tra cứu; không phải nơi ghi task đang triển khai.
- Tài liệu V2 đang dùng để hoàn thành task dở dang được quản lý riêng và không thuộc thay đổi này.

## Cấu trúc
- 01_PLATFORM_ARCHITECTURE.md
- 02_COMBAT_CORE.md
- 03_UI_QA_RELEASE.md
- 04_GAME_MODES.md
- 05_MOVE_LEARNING.md — contract kiến trúc Movesheet, học chiêu, giá, persistence và GAS/Vercel parity.
- OPERATIONS/CURRENT_HANDOFF.md
- OPERATIONS/DECISION_LOG.md
- OPERATIONS/AI_COLLABORATION_PROTOCOL.md
- OPERATIONS/QA_RELEASE.md
- OPERATIONS/WORK_REGISTER.md

## Nguyên tắc
1. Không tự ý sửa quyết định đã chốt; thay đổi phải có decision record.
2. Phân biệt fact đã xác minh, quyết định Owner, báo cáo agent, đề xuất và nội dung chưa xác minh.
3. Không coi unit test, Gallery test, build hoặc Preview là gameplay acceptance.
4. Không suy diễn Move ID, stat, damage formula, economy hoặc mode support.
5. Không merge/deploy nếu chưa có Owner approval.

## Quan hệ với project_humanread
project_knowledge là nguồn tham chiếu nền tảng và vận hành. project_humanread là tài liệu đọc theo công việc thiết kế. Khi hai khu vực có điểm chưa khớp, ghi nhận discrepancy và xác minh với source/runtime cùng quyết định Owner.