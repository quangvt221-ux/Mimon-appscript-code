# COMBAT-CRIT — Rebuild Critical Hit mechanics

- **Source of truth:** GitHub Issue #44
- **Original issue:** https://github.com/quangvt221-ux/Mimon-appscript-code/issues/44
- **Snapshot copied on:** 2026-12-21
- **Local tracking status:** Copied snapshot — check original issue for live status and discussion.
- **Important:** This file is a READ-ONLY MIRROR for easier discovery. Continue coding and updating the original issue/established code workflow. Do not move, close, rename or replace the original issue.

---

## Objective
Rà soát và xây dựng lại cơ chế Critical Hit (chí mạng) thành quy tắc nhất quán, có thể kiểm thử và áp dụng đúng theo phạm vi các chế độ chơi.

## Scope
- Truy vết toàn bộ luồng Critical Hit: base CRIT, IV, ability, held item, stage crit, direct points crit±Np, Move Effect movecrit và modifier khác.
- Xác định công thức xác suất chí mạng, thứ tự cộng modifier, clamp, rounding và cách xử lý stage âm/dương.
- Xác định hệ số sát thương chí mạng và thứ tự áp dụng với Power, STAB, type effectiveness, dame/hurt, armor, fixed damage và modifier khác.
- Rà soát interaction với Accuracy/Evasion, multi-hit/repeat, Boss, shield/mirror và các mode.
- Phân định logic dùng chung/riêng giữa Arena, 1vs1, Global Champion, RPG/Adventure, TD, Dungeon, Static/TS và Vercel; chỉ kết luận sau khi truy vết.
- Xây dựng test cho xác suất, damage calculation, boundary, modifier stacking và regression.

## Non-goals
- Không tự điều chỉnh base CRIT, hệ số sát thương chí mạng hoặc tỷ lệ của từng Move khi chưa được Owner duyệt.
- Không thay đổi Accuracy–Evasion trong task này, ngoài việc xác định điểm giao tiếp với quy trình kiểm tra trúng đòn.
- Không suy đoán mode support.

## Required discovery
Trước khi sửa code, báo cáo behavior hiện tại, công thức, file/function liên quan, mode coverage, điểm không nhất quán và đề xuất behavior mới để Owner duyệt.

## Acceptance criteria
- Đặc tả rõ xác suất Critical Hit, hệ số damage và thứ tự áp dụng modifier.
- Quy định rõ stage âm/dương, direct points, movecrit, giới hạn và rounding.
- Code khớp đặc tả đã được Owner duyệt.
- Automated tests bao phủ base CRIT, IV, ability, held item, stage ±6, direct points, movecrit, multi-hit và damage đặc biệt.
- Có mode support matrix kèm bằng chứng; phân biệt unit/integration/gameplay tests.
- Regression Accuracy, damage, armor và Move Effect liên quan không phát sinh lỗi.
- Cập nhật tài liệu Move Effect sau khi behavior được xác nhận.

## Workflow / permissions
- Repository: quangvt221-ux/Mimon-appscript-code
- Kiểm tra branch và SHA thực tế trước khi làm.
- Giai đoạn đầu discovery/read-only, chưa sửa code.
- Không commit, merge hoặc deploy nếu chưa có Owner approval.
- Báo cáo theo 11_AI_COLLABORATION_PROTOCOL.md.
