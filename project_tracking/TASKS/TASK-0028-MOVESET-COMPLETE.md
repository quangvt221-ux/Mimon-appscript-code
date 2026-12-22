# TASK-0028 — Xây dựng bộ moveset hoàn chỉnh cho Minimon hiện tại

**GitHub Issue:** [#65](https://github.com/quangvt221-ux/Mimon-appscript-code/issues/65)  
**Status:** In Progress — Phase A; normalized Learn reader migration committed, QA/build/runtime verification pending  
**Created:** 22 December 2026  
**Repository:** `quangvt221-ux/Mimon-appscript-code`

## Mục tiêu

Xây dựng bộ moveset hoàn chỉnh cho toàn bộ Minimon đang có trong snapshot dữ liệu được chốt. Hoàn tất code và data contract trước, sau đó chuyển sang giai đoạn biên tập data với **code freeze** để tránh xung đột với các task khác.

## Phase A — Discovery & hoàn thiện code

### A1. Kiểm kê và truy vết

- Inventory Minimon IDs, Move IDs, Evolution edges/lines và Learn hiện tại.
- Tìm ID trùng, ID không tồn tại, reference mồ côi, Minimon chưa có moveset và Move chưa được phân loại.
- Truy vết mọi consumer của Learn/movePool/moveLearnLevels: Training, Gallery, battle, AI, mode engines/adapters, GAS và Vercel.
- Phân biệt rõ nguồn dữ liệu, derived data, client display và server authority.

### A2. Chốt contract

Contract phải mô tả tối thiểu:
- Basic moves của species hiện tại.
- Basic moves kế thừa từ ancestor/evolution chain.
- Move được phép học, level mở khóa và quy tắc giá đã duyệt.
- Cách client, server, AI và từng mode tiêu thụ moveset.
- Hành vi khi thiếu/sai dữ liệu, fallback, cache và migration.

Không tự thêm điều kiện/mode support chưa có bằng chứng hoặc chưa được Owner duyệt.

### A3. Kiến trúc Sheet

Đánh giá mô hình chuẩn hóa thay cho ma trận rộng:

| MinimonID | MoveID | LearnType | RequiredLevel | Note |
|---|---|---|---:|---|
| ID loài | ID chiêu | loại quyền | cấp hoặc trống | ghi chú |

Đây là schema hiện hành: `MinimonID`, `MoveID`, `LearnType`, `RequiredLevel`; E-F là công thức hiển thị, không được ghi đè. `Any` và selector theo hệ/Category được hỗ trợ. Basic/inherited moves are derived from Minimon + Evolution; do not add b/y rows to Learn. Có thể cung cấp một sheet view dạng ma trận chỉ đọc/tự sinh để quan sát tổng quan; code nên đọc nguồn chuẩn hóa.

Yêu cầu: filter/sort dễ, data validation, duplicate detection, unknown-ID detection, dễ review diff và không làm chậm reader.

### A4. Code touchpoints ban đầu

| Khu vực | File / function | Hướng kiểm tra |
|---|---|---|
| GAS parser/catalog | `minimongame/Code.js`: `movePoolRead_`, `moveLearnsetRead_`, `movePoolMap_`, `moveLearnsetMap_`, `gameCatalog_` | Đọc contract mới, cache, fallback, validation |
| GAS setup | `minimongame/SetupSheet.js`: `setupAllSheets()` / retired `setupMovesheet()` | Ensure Learn is not overwritten; old matrix generator is disabled |
| Learning transaction | `minimongame/Training.js` | Giữ server-authoritative permission, level, price, Learned |
| Payload | `minimongame/Players.js`, `minimongame/js_core.html` | Payload và client state |
| UI | `minimongame/js_train.html`, `minimongame/js_gallery.html` | Training/Gallery display |
| Vercel catalog | `vercel-app/src/lib/google-sheets.ts` | Sheet list, parser, catalog contract |
| Vercel server | `vercel-app/src/app/api/call/route.ts` | Server validation/pricing parity |
| Mode/AI consumers | To be discovered | Xác định từng consumer thật, không đoán |

Chỉ sửa file có dependency đã được xác minh. Không refactor lan sang Damage Core, MoveEffect hoặc mode behavior ngoài phạm vi.

### A5. Test và code freeze

- Parser tests: valid/invalid rows, blank, zero, duplicate pair, unknown Minimon/Move IDs.
- Evolution tests: current basic, inherited basic, multi-generation ancestry, duplicate inherited IDs.
- Eligibility/pricing tests: b/y, x, numeric gate, exact level, below level, Learned re-equip.
- Consumer tests: Training, Gallery, AI/mode consumer đã xác minh.
- GAS/Vercel parity tests.
- Static syntax/build and regression checks.
- Báo cáo rõ PASS/FAIL/NOT RUN; không biến test chưa chạy thành PASS.
- Owner review contract/schema; chỉ sau khi Owner xác nhận mới đóng Phase A và chuyển Phase B.

## Phase B — Biên tập data moveset (CODE FREEZE)

Current data source is the normalized `Learn` tab. The old matrix is no longer the editing source. `Any` selectors cover all matching species/moves; basic/inherited move rows are derived and need not be stored.

1. Chốt snapshot Minimon, Move và Evolution.
2. Biên tập moveset cho từng Minimon theo Move catalog và rule Owner duyệt.
3. Kiểm tra current/inherited basic moves, learnable moves, level gates và continuity theo evolution.
4. Chạy validator/test chỉ đọc dữ liệu.
5. Sửa Sheet data và nghiệm thu độ phủ 100% trong snapshot.

**Cấm sửa code trong Phase B.** Nếu phát hiện lỗi code, tạo task/issue riêng; chỉ xử lý ngoại lệ nếu Owner cho phép rõ ràng. Không ghi live data khi chưa có backup/đối chiếu và Owner approval.

## Rules đã được xác nhận — phải giữ

- Basic move hiện tại và kế thừa được derive từ Minimon + Evolution; không cần dòng b/y trong Learn, đều miễn phí.
- `x`: permission không khóa level; fixed Config price theo Move ID prefix.
- Số nguyên dương N: eligible khi Minimon level >= N; không auto-learn/equip; price = N × `Config.Movecostperlevel`, làm tròn whole coin.
- Blank/`0`: không có permission theo Learn.
- Learn authoritative; legacy Movesheet matrix / Move Pool and Move.LvR are fallback only when Learn is absent.
- Learned moves re-equip free; giữ 2 slots, PP reset, one-time charge, Learned persistence và evolution retention.
- Không tự đặt Move ID, move power/effect, level, mode support hoặc balance.

## Out of scope

- Sáng tác Move mới hoặc thay đổi định nghĩa/power/effect của Move.
- Cân bằng moveset theo cảm tính hoặc tự đặt level.
- Thay đổi combat formula, MoveEffect hay mode behavior không liên quan.
- Live workbook edits, merge hoặc deploy khi chưa có approval.

## Acceptance criteria

- Inventory Minimon/Move/Evolution và báo cáo coverage được hoàn thành.
- Data contract và kiến trúc Sheet được Owner duyệt.
- GAS/Vercel đọc cùng contract; parity tests PASS.
- Training/UI/Gallery/AI/mode consumers được xác minh; UNKNOWN được ghi rõ.
- Validator bắt được invalid IDs, duplicates, malformed levels và orphan references.
- Phase A build/static/regression PASS; Owner xác nhận code freeze.
- Phase B có moveset cho 100% Minimon trong snapshot; validator không còn lỗi; Owner nghiệm thu.
- Không có code commit thuộc task này trong Phase B.

## Dependencies / risks

- Phụ thuộc schema thật của Minimon, Move, Evolution và toàn bộ consumer được phát hiện.
- Thiết kế normalized sheet có thể cần migration và dual-read period; phải tránh hai nguồn dữ liệu authoritative cùng lúc.
- Các mode có thể tiêu thụ moveset khác nhau; cần bằng chứng code/runtime trước khi chuẩn hóa.
- MoveLearnset task cũ (`MOVE-LEARNSET-001`) đã triển khai cell parser/level price nhưng còn QA pending; không được mặc định xem đó là hoàn tất runtime QA.

## Related

- [Move Learning architecture](../../project_knowledge/05_MOVE_LEARNING.md)
- [Move Learning human guide](../../project_humanread/05_MOVE_LEARNING.md)
- [Previous move-learning implementation record](MOVE-LEARNSET-001.md)
- [GitHub Issue #65](https://github.com/quangvt221-ux/Mimon-appscript-code/issues/65)
