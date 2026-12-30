# #0026 — Champion: trận tự động, chu kỳ thời tiết và sự kiện

- **Status:** In Review — đã vào `main`, chờ chủ dự án chơi thử và nghiệm thu.
- **Priority:** P2
- **Owner / Assignee:** Chủ dự án / Claude
- **Created / Updated:** 27/12/2026
- **Branch:** `main`
- **Related:** #0010 Global Champion (TASK-0019 / Issue #48)

## Mục tiêu

Champion đánh hoàn toàn tự động, hạn chế tỉa cấu rìa sân và tránh trận kết thúc ngay vì xả chiêu đầu trận.

## Luật đã chốt

- Người thách đấu chọn phong cách (Tấn công toàn lực / Đánh rồi rút / Pháp sư) trước trận, không đổi. Không chạm di chuyển, không bấm chiêu, không đổi kiểu đứng.
- Có nút tốc độ ×1 / ×2 / ×0.5.
- Vào trận mọi chiêu phải hồi trước.
- Luân phiên: pha thời tiết ngẫu nhiên, rồi pha nghỉ có sự kiện (tên lớn + mô tả nhỏ ở đầu sân).
- Sự kiện áp cho cả hai phe: Rìa gai, Hố hút (hút vào tâm), Đẩy lùi (đẩy khỏi tâm), Sát thương ×2, Hồi chiêu giảm nửa, Tackle ×4, Hồi 50% máu tối đa.
- Sợ hãi (Fear) có tác dụng lên cả hai phe.
- Chỉ đấu một lần nên không dưỡng sức.

## Config (sheet Config, file Game Data)

| Key | Mặc định | Ý nghĩa |
|---|---|---|
| `GcPhaseSec` | 10 | Số giây mỗi pha (tối thiểu 1) |
| `GcDmgMul` | 1 | Nhân sát thương đòn đánh (chiêu + Tackle) của cả hai phe; cộng dồn với sự kiện. Không nhân DOT, rìa gai |

## Số do người code chọn, chờ duyệt

Rìa gai rộng 55, ân hạn 1 giây, 5% máu tối đa mỗi giây; lực hút/đẩy 45; bắt đầu bằng pha thời tiết; sự kiện không lặp cho tới khi hết 7 cái. Máy chủ công nhận trận thắng từ `GcMinSec`/2 giây thực (vì có ×2).

## File

`minimongame/`: `js_gc.html` (AI hai phe, sự kiện), `js_battle.html`, `js_draw.html`, `js_events.html`, `GlobalChampion.js`. `vercel-app/src/`: `app/api/call/route.ts`, `lib/google-sheets.ts`.

## Kiểm thử (27/12/2026)

- PASS: 13 test `tests/*.cjs`, build Vercel, `tsc --noEmit`.
- PASS: trận mô phỏng trên Chromium với Minimon/chiêu giả lập: 7 sự kiện, Fear, khoá điều khiển, nút tốc độ, đổi `GcPhaseSec`/`GcDmgMul`.
- NOT RUN: Apps Script thật, Vercel thật, điện thoại thật, dữ liệu Minimon thật, cân bằng.

## Còn lại

- Hiển thị tên người chơi sở hữu (không dùng ID đăng nhập), bảng thông số hai bên, log sau trận và log cho chủ pool.
- Luật hết giờ: hiện người thách đấu vẫn thua; đề xuất so % HP còn lại, chưa chốt.
- Máy chủ vẫn tin kết quả thắng do máy người chơi gửi.
