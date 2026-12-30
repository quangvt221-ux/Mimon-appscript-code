# #0030 — Hoàn thiện chế độ Explorer

- **GitHub Issue:** [#73 — Hoàn thiện chế độ Explorer](https://github.com/quangvt221-ux/Mimon-appscript-code/issues/73)
- **Trạng thái:** OPEN — chưa bắt đầu triển khai; cần discovery source/runtime trước.
- **Repository:** `quangvt221-ux/Mimon-appscript-code`
- **Target:** GAS/main; kiểm tra Vercel riêng nếu có runtime tương ứng.
- **Nguồn luật:** Các quyết định Explorer đã được Owner xác nhận trong Project conversation và được chép vào Issue #73. Không tự suy diễn phần còn mở.

## Mục tiêu

Hoàn thiện Explorer theo đặc tả đã xác nhận: vòng chơi, World generation, vision/fog, Leader/Partner, random encounter, creep/AI, tương tác Chest/Trap/Special Items, Strategy Battle integration, settlement/reward và lifecycle độc lập với các mode khác.

## Quy tắc đã xác nhận

1. Explorer tiêu thụ **Key** và có cooldown **1 giờ (60 phút)**.
2. Explorer **không khóa bất kỳ Minimon nào**; không tạo trạng thái exclusive lock, busy hoặc reservation chỉ vì Minimon tham gia Explorer.
3. Explorer không bị chặn khi Minimon đang Training, Raid hoặc đang trong luồng nhận/claim thưởng.
4. Khi Explorer đang chạy, Training, Raid và reward/claim flow vẫn hoạt động độc lập; Explorer không khóa hoặc làm gián đoạn các luồng đó.
5. Encounter là **Random**; không yêu cầu bước vào ô có Creep hiển thị.
6. Thứ tự nhân vật là **Sequential**: Leader Movement → Leader Action → Partner Movement → Partner Action.
7. Mỗi nhân vật có một Movement opportunity (tối đa 5 bước) và một Action opportunity trong lượt Explorer.
8. Mở Chest tiêu thụ Action của nhân vật mở Chest; không thể dùng Attack/Skill thêm trong Action đó.
9. Action economy Explorer không thay thế action economy riêng của Strategy Battle.
10. Terrain không tự chặn movement; vật cản thuộc Object Layer.
11. Quy cách vẽ/kích thước Terrain Asset đang phát triển; không đóng băng các thông số asset trong task này.

## Discovery bắt buộc

- Truy vết Explorer entry points, engine/lifecycle, state owner, UI, Sheets/config, persistence và service/API ở GAS/Vercel.
- Xác minh cooldown Key hiện lưu ở đâu, authoritative clock, thời điểm bắt đầu cooldown, concurrency/idempotency và cách hiển thị thời gian còn lại. **Cooldown anchor (bắt đầu khi tiêu thụ Key/bắt đầu lượt hay khi kết thúc lượt chơi) chưa được xác nhận; không tự chọn.**
- Truy vết mọi Minimon lock/busy/reservation và các điều kiện chặn do Training, Raid, reward/claim.
- Lập bảng IMPLEMENTED / PARTIAL / NOT IMPLEMENTED / UNKNOWN có file/function/source evidence.
- Đối chiếu Explorer Spec; mọi rule chưa được Owner xác nhận phải ghi OPEN, không tự thêm cost, reward, tỷ lệ, ID hoặc behavior.

## Phạm vi triển khai

1. Implement Key cooldown 60 phút với server-side validation; xử lý refresh, nhiều tab, request lặp và race conditions.
2. Gỡ/né các exclusive Minimon lock và cross-mode gates; giữ nguyên state của Training, Raid và reward/claim.
3. Hoàn thiện các cơ chế Explorer theo đặc tả và source-backed discovery.
4. Tích hợp Strategy Battle mà không áp action economy Explorer vào trong battle.
5. Bảo đảm settlement/reward idempotent, không mất/nhân đôi dữ liệu; cleanup đúng khi kết thúc, thất bại hoặc thoát.
6. Kiểm thử GAS và Vercel riêng nếu cả hai có runtime liên quan; regression với Arena, Dungeon, Raid, Training và reward flow.

## Acceptance criteria

- Key cooldown chính xác 60 phút, được xác thực phía server và không thể bypass bằng đồng hồ client, refresh, nhiều tab hoặc request lặp.
- Cooldown anchor được Owner xác nhận và ghi rõ trước khi nghiệm thu implementation.
- Không Minimon nào bị khóa/busy/reserved do Explorer.
- Explorer vào/chơi được dù Minimon đang Training, Raid hoặc nhận/claim thưởng.
- Training, Raid và reward/claim flow tiếp tục hoạt động trong lúc Explorer chạy; không bị Explorer block hoặc state overwrite.
- Random Encounter và sequential turn order hoạt động đúng.
- Chest consumes the character's single Action; không có Action thứ hai cùng lượt.
- Strategy battle giữ action economy riêng.
- Tests và gameplay QA theo mode PASS; cross-mode regression PASS. NOT RUN phải giữ nguyên trạng thái.
- Settlement/reward không mất hoặc nhân đôi; cleanup/persistence đúng.
- Owner nghiệm thu trước khi đánh dấu DONE. Không merge/deploy/publish nếu chưa được Owner cho phép.

## Báo cáo

Dùng `AI_MANAGEMENT/HANDOFF_REPORT_TEMPLATE.md`: base SHA, branch, files/functions, confirmed/unknown rules, tests PASS/FAIL/NOT RUN, gameplay evidence, risks, PR/merge/deploy.
