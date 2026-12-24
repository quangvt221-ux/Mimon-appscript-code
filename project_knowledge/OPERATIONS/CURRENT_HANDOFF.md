# Current Handoff

**Cập nhật:** 2026-12-24  
**Mục đích:** Điểm vào ngắn gọn cho chat/agent tiếp theo. Đây là snapshot; luôn kiểm tra GitHub, source và runtime trước khi kết luận.

## Quy tắc không được bỏ qua

- Owner quyết định cuối cùng về gameplay, scope, ưu tiên, nghiệm thu, merge và deploy.
- Không tự ý đổi gameplay/data hoặc merge/deploy khi chưa được Owner cho phép.
- Tách biệt GAS và Vercel. Commit GitHub không chứng minh đã deploy.
- Phân biệt code review, automated test, build, manual gameplay test và deployment verification.
- Chỉ ghi PASS trong đúng phạm vi đã có bằng chứng.

## Trạng thái công việc

### Đang theo dõi

- **MOVE-LEARNSET-001:** Source đã commit trên `main`; đang In Review. Syntax và kiểm tra trực tiếp helper định giá đã PASS. Còn pending: chạy self-test đầy đủ, Vercel build/runtime, gameplay QA và xác minh deploy. Chi tiết: `project_tracking/TASKS/MOVE-LEARNSET-001.md`.
- **TASK-0028 — Complete Minimon Movesets:** GitHub Issue [#65](https://github.com/quangvt221-ux/Mimon-appscript-code/issues/65), trạng thái Ready, Phase A (Discovery & Code). Phase B chỉ thay dữ liệu và có code freeze. Chi tiết: `project_tracking/TASKS/TASK-0028-MOVESET-COMPLETE.md`.
- **Damage config cache:** Commit `076057b28275a6e52282a76e15bbd65a0fd69f19` đổi cache Config Vercel từ 300 giây về 60 giây để khớp TTL GAS. Source đã commit; chưa có bằng chứng deploy/retest runtime. Không kết luận đây là nguyên nhân chắc chắn của chênh lệch damage.

### Đã được Owner xác nhận

- **Raid TASK-0024 và TASK-0026:** Owner xác nhận GAS test thành công ngày 2026-12-22, sau đó xác nhận Vercel tạm ổn và yêu cầu đóng task. PR #64 merge vào `main` tại `6fb0709d4342a3e19329500cb0195fbbce11da63`. Hồ sơ cũ được lưu trong `DONE/`. TASK-0027 pixel atlas vẫn là việc riêng, trạng thái planned.
- **DamageCore:** Source chung `minimongame/DamageCore.js` được dùng trong luồng GAS/browser và được Vercel build nhúng. GAS có truyền `damageFormulaDivisor` và `damageLevelCoefficient`; không lặp lại nhận định GAS chưa tích hợp nếu chưa có source evidence mới.

## Manual test

Nhật ký chính thức: `project_tracking/MANUAL_TEST_LOG.md`.

Mỗi lần test cần ghi tối thiểu: thời gian (UTC+7), nền tảng, mode/màn hình, phiên bản/commit hoặc deployment nếu biết, kịch bản, expected/actual, kết quả, vấn đề và cách xử lý, evidence. GAS và Vercel là hai record riêng. Retest tạo record mới, không ghi đè lịch sử.

## Quy ước dữ liệu Learn

- Sheet `Learn` là nguồn eligibility theo quyết định/migration hiện hành; A-D là dữ liệu, E-F là công thức do người dùng quản lý, automation không được ghi vào E-F.
- `MinimonID=Any`; `MoveID=Any`, element hoặc Category là wildcard selectors; selector cụ thể ưu tiên selector rộng.
- Không tự tạo/khôi phục b/y rows trong Learn; basic/current và inherited moves được suy ra từ Minimon + Evolution.
- Trước khi sửa Learn, đọc `project_knowledge/05_MOVE_LEARNING.md` và decision log liên quan.

## Tài liệu cần đọc theo nhiệm vụ

1. `project_knowledge/README.md`
2. `project_knowledge/OPERATIONS/DECISION_LOG.md`
3. `project_knowledge/OPERATIONS/WORK_REGISTER.md`
4. `project_tracking/README.md`
5. Domain spec/task liên quan.

Không đọc toàn bộ tài liệu nếu nhiệm vụ hẹp. Kiểm tra branch, SHA, diff và runtime thực tế trước khi làm.

## Prompt ngắn cho chat mới

Tiếp tục Minimon Battle từ GitHub hiện tại. Đọc file này trước, sau đó chỉ đọc tài liệu liên quan. Kiểm tra source/branch/commit thực tế; phân biệt fact, report, proposal và unknown. Không tự đổi gameplay/data, không merge/deploy nếu chưa được Owner cho phép. Ghi test evidence vào Manual Test Log và cập nhật handoff sau thay đổi quan trọng.
