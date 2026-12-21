# TASK-0019 — Hoàn thiện Global Champion / Champion

- **Source of truth:** GitHub Issue #48
- **Original issue:** https://github.com/quangvt221-ux/Mimon-appscript-code/issues/48
- **Snapshot copied on:** 2026-12-21
- **Local tracking status:** Copied snapshot — check original issue for live status and discussion.
- **Important:** This file is a READ-ONLY MIRROR for easier discovery. Continue coding and updating the original issue/established code workflow. Do not move, close, rename or replace the original issue.

---

## Mục tiêu
Hoàn thiện chế độ **Global Champion / Champion** theo từng cơ chế chơi, có đặc tả, triển khai và nghiệm thu riêng; không mặc định lấy hành vi của Arena áp sang mode này.

## Nguyên tắc
- Repository: `quangvt221-ux/Mimon-appscript-code`; target chính là GAS trên `main`. Vercel phải được kiểm tra riêng nếu mode có runtime tương ứng.
- Khảo sát code path, engine, dữ liệu Sheets, persistence, UI và service dependencies trước khi sửa.
- Đối chiếu Damage Core / MoveEffect đã được merge; chỉ dùng các phần thực sự có adapter của mode tích hợp.
- Không tự đặt luật, chỉ số, cost, reward, cooldown, tỷ lệ hoặc ID. Điểm chưa rõ phải ghi câu hỏi chờ Owner duyệt.
- Chia thành các cơ chế nhỏ theo thứ tự ưu tiên; mỗi cơ chế có test độc lập và regression.

## Phạm vi thực hiện
1. Lập bản đồ lifecycle: vào mode, setup, start, gameplay tick/turn, victory/defeat, reward, save/load, exit/cleanup.
2. Lập danh sách cơ chế hiện có: move/action, targeting, movement/pathing, AI, stats, damage/defense, status/MoveEffect, Boss/enemy, cooldown/resource, item/ability, reward/progression và UI.
3. Đối chiếu GAS/Vercel và Sheets contracts; đánh dấu IMPLEMENTED / PARTIAL / NOT IMPLEMENTED / UNKNOWN bằng chứng source.
4. Xác định lỗi và khoảng trống; đề xuất thứ tự cơ chế cần hoàn thiện để Owner duyệt.
5. Triển khai từng cơ chế đã được duyệt; giữ thay đổi nhỏ, không refactor ngoài phạm vi.
6. Kiểm thử đúng mode, save/load, KO/result/reward, cleanup, exploit/data integrity và regression với shared systems.

## Tiêu chí nghiệm thu
- Có mode architecture map và feature support matrix có dẫn file/function.
- Mỗi cơ chế có rule/spec được duyệt, target runtime, dependency và acceptance criteria.
- Unit/parser tests PASS khi phù hợp; integration và gameplay test thực tế đúng mode PASS.
- Cross-mode regression PASS cho các shared mechanics bị ảnh hưởng.
- Không mất/nhân đôi HP, currency, item, XP, reward hoặc lượt chơi; save/load nhất quán.
- GAS và Vercel có kết quả riêng; NOT RUN không được ghi PASS.
- Owner nghiệm thu trước khi đánh dấu DONE.

## Không thuộc phạm vi
- Không tự ý thay đổi công thức Damage Core đã duyệt.
- Không triển khai cùng lúc toàn bộ mode hoặc thay engine chỉ vì muốn đồng nhất.
- Không merge/deploy/publish nếu chưa có phê duyệt riêng.

## Báo cáo bắt buộc
Dùng mẫu trong `AI_MANAGEMENT/HANDOFF_REPORT_TEMPLATE.md`: base SHA, branch, files/functions, rules confirmed/unknown, tests PASS/FAIL/NOT RUN, gameplay evidence, risks, PR/merge/deploy.
