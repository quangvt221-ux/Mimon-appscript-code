# Project Knowledge

Nguồn chuẩn hiện hành cho kiến trúc, contract hệ thống và quyết định đã được Owner duyệt của Minimon Battle.

## Phạm vi
- Chứa tài liệu kiến trúc, hệ thống, gameplay, nội dung, vận hành, QA, quyết định và handoff.
- Đây là nguồn kiến trúc chuẩn; không phải nơi ghi task đang triển khai.
- Toàn bộ vòng đời task được quản lý tại `project_tracking/`: task đang làm ở `TASKS/`, task được Owner chấp nhận hoàn thành ở `TASKS/COMPLETED/`. `DONE/` chỉ là chỉ mục tương thích cũ.
- Handoff và decision log trong thư mục `OPERATIONS/` phải được cập nhật sau mỗi thay đổi kiến trúc hoặc mốc nghiệm thu quan trọng.
- Các gói tài liệu V2 cũ chỉ là snapshot lịch sử; không dùng thay cho kiến trúc và trạng thái hiện hành trong repository.

## Cấu trúc
- 01_PLATFORM_ARCHITECTURE.md
- 02_COMBAT_CORE.md
- 03_UI_QA_RELEASE.md
- 04_GAME_MODES.md
- 05_MOVE_LEARNING.md — contract kiến trúc Movesheet, học chiêu, giá, persistence và GAS/Vercel parity.
- 06_MOVE_EFFECTS.md — hướng dẫn và catalog Move Effect, cú pháp, trạng thái, phạm vi mode và nguồn xác minh.
- 07_MOVE_VFX_SPEC.md — VFX legacy/Flow/Timeline, cú pháp, parser và giới hạn.
- 08_ARENA_RULES.md — Stage/Endless và Type Pool; tách approved design khỏi trạng thái implementation.
- 09_DAMAGE_SYSTEM_CONTRACT.md — Damage Core contract và toàn bộ Owner decisions.
- 10_MOVE_ACTION_GUIDE.md — cấu hình thi triển chiêu Đấu trực tiếp 1vs1 và StaticRange.
- 11_SUMMON_SPEC.md — đặc tả Summon theo Minimon ID (MOVEFX-03).
- 12_STATUS_EFFECTS.md — tài liệu status và đánh giá theo chế độ (MOVEEFFECT-01).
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