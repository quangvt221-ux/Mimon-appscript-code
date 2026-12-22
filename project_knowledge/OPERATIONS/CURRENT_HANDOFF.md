# Current Handoff

## Trình tự tiếp nhận
1. Đọc README và package liên quan trong project_knowledge.
2. Kiểm tra task đang mở trong hệ thống quản lý task hiện hành.
3. Đối chiếu source, branch và commit thực tế.
4. Đọc decision log trước khi thay đổi behavior hoặc kiến trúc.
5. Báo cáo fact, unknown, risk và đề xuất tách biệt.

Không coi handoff là bằng chứng thay thế source hiện hành.

## Move learning data migration — 2026-12-22

- The normalized `Learn` tab is now the authoritative source for move eligibility. Columns A-D are `MinimonID`, `MoveID`, `LearnType`, `RequiredLevel`; E-F are user-owned formula columns and must never be written by automation.
- Wildcards: `MinimonID=Any`; `MoveID=Any`, element, or Category (`Physical`, `Special`, `Status`). Exact selectors override broader selectors.
- Basic/current and inherited moves are derived from Minimon + Evolution. Do not generate or restore b/y rows in Learn.
- GAS and Vercel catalog readers were migrated to Learn. Old Movesheet matrix / Move Pool readers remain compatibility fallbacks only when Learn is absent. `setupMovesheet()` is retired and throws instead of rewriting the old matrix.
- QA/build/runtime parity and deployment are still pending; do not claim production deployment from source commits alone.
