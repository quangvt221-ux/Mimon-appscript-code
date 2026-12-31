# #0014 — Dungeon: báo cáo tạm hoàn thành

- **Trạng thái:** Tạm hoàn thành — Owner báo ngày 30/12/2026. Chưa phải nghiệm thu cuối (DONE).
- **Tham chiếu:** TASK-0023 / Issue #52 (chưa đóng).
- **Mã nguồn:** `main` @ `31913a6`.
- **File:** `minimongame/js_dungeon.html`, `minimongame/Dungeon.gs`, `vercel-app/src/app/api/call/route.ts`.

## Đã làm
- Rương trả xu thật; chơi tiếp lượt sau khi tải lại trang; sửa sự kiện đổi bản đồ; quái chết do phản đòn/gai được tính.
- Chuyển động nhân vật và quái mượt hơn, bản đồ sáng và rõ hơn, bố cục điện thoại, âm thanh bước chân.
- Dùng Tackle khi 2 chiêu còn hồi hoặc ngoài tầm; chiêu có hiệu ứng lên quái (dùng lại engine Chiến thuật).

## Kết quả kiểm thử
| Hạng mục | Kết quả |
|---|---|
| Trình duyệt giả lập + `Dungeon.gs` với sheet giả | PASS 27/27 |
| `tests/*.cjs` | PASS 13/13 |
| Vercel `npm run build`, `tsc --noEmit` | PASS |
| Vercel production deploy `31913a6` | READY (chỉ xác nhận deploy) |
| Apps Script thật | NOT RUN |
| Supabase runtime (`route.ts`) | NOT RUN |
| Điện thoại thật, nghe âm thanh | NOT RUN |
| `vercel-app/scripts/test-crit.mjs` | FAIL — lỗi có từ trước thay đổi này |

## Còn lại
- Chơi thử trên GAS, Vercel và điện thoại; ghi vào `project_tracking/MANUAL_TEST_LOG.md`.
- Cân bằng: Tackle dự phòng và debuff (cả lên boss) có thể làm game dễ hơn; xu rương đang là nguồn xu chính.
- Hiệu ứng lên bản thân của chiêu gây sát thương (hút máu, phản lực, tự buff) chưa áp dụng.
- Chơi tiếp lượt chỉ trên cùng thiết bị/trình duyệt; tải lại giữa lượt thì quay về đầu lượt đó.
