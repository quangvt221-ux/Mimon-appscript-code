# Nhật ký dự án Vercel

Cập nhật lần cuối: 2026-12-11

## Mục tiêu / kiến trúc

- Ứng dụng Next.js riêng trong `vercel-app/`, deploy riêng bằng Vercel + GitHub.
- Người chơi Vercel là người chơi mới, lưu ở Supabase; không nhập và không đồng bộ tự động với PlayerInfo của Apps Script.
- Catalog Minimon và dữ liệu game dùng chung được đọc trực tiếp từ Google Sheet game qua service account chỉ đọc trong `src/lib/google-sheets.ts`.
- Giao diện được sinh bởi `scripts/build-client.mjs` từ `minimongame/Index.html` và các file HTML nguồn; không sửa `public/game.html` trực tiếp.
- Trang `/` chuyển đến `/game.html`.

## Đã triển khai trong mã nguồn

### Nền tảng

- Đăng ký / đăng nhập ID và mật khẩu qua `src/app/api/auth/route.ts`; session đặt trong cookie HTTP-only.
- `/api/catalog` đọc catalog Google Sheets; `/api/call` xử lý các lệnh game.
- Supabase có cấu trúc player, session, Minimon, đội hình, vật phẩm và Dungeon run trong `supabase/schema.sql`.

### Các lệnh `/api/call` hiện đã có

- Khởi tạo game: `bootstrap`.
- Dungeon: `dungeonInfo`, `dungeonStart`, `dungeonFinish`. Config và mức giới hạn Dungeon lấy từ tab Config của Google Sheet; run và thưởng lưu trong Supabase.
- Dữ liệu dùng chung: `saveTeam`, `goldLog`, `renameMinimon`, `holdSet`, `releaseMinimon`, `buyMinimon`, `buyItem`, `expandInventory`.
- Quản lý / huấn luyện: `learnMove`, `changeIv`, `evolve`, `useConsumable` (hồi HP, dưỡng sức, đổi IV, đan dược và Ability).
- Gacha: `gachaStatus`, `gachaRoll`; pool / tỉ lệ / vé đọc từ catalog + Config Google Sheet, kết quả và trừ vé ghi trong cùng giao dịch Supabase, retry cùng request ID trả kết quả cũ.
- Đấu trực tiếp hiện dùng giao diện client được sinh từ `minimongame/`; Vercel reader trả thêm `ActionType`, `ActionSpeed`, `ActionRadius`, `ActionTackleSec`, `ActionMoveCdMul` cho client. Đây chưa phải multiplayer online.
- Các lệnh khác tiếp tục trả thông báo chưa chuyển, không chuyển ngầm sang Apps Script.

## Trạng thái thay đổi hiện tại

- Các API dữ liệu nền và Dungeon vừa được thêm/chỉnh trong `src/app/api/call/route.ts`.
- `supabase/schema.sql` có sức chứa kho và bảng lịch sử vàng cho database tạo mới.
- Nếu Supabase đã được tạo từ schema cũ, trước khi deploy code mới hãy chạy một lần `supabase/core-data-migration.sql` trong SQL Editor. Migration này thêm `inventory_capacity`, `player_gold_log`, bảng request và hàm giao dịch Gacha.
- Build local chạy thành công ngày 2026-12-11 sau các thay đổi API. Chưa xác nhận migration trên Supabase production hoặc deploy Vercel cho các thay đổi mới nhất.
- Chưa commit/push các thay đổi hiện tại; coder/người dùng sẽ chủ động đồng bộ bằng GitHub Desktop.

## Chưa chuyển / cần làm tiếp

- Dùng vật phẩm tiêu hao và các thay đổi chỉ số lâu dài (IV, đan, Ability, tiến hóa, học chiêu).
- Các mode chiến đấu / thưởng riêng: Đấu trường, Phiêu lưu, Chiến thuật, Tháp thủ, Global Champion, Raid, Phòng tập, Trung tâm và đấu trực tiếp nhiều người.
- Giao diện đã có thể hiện tab của các mode; sự hiện diện của tab không có nghĩa API/progress đã được chuyển.
- Workspace đang có thay đổi chưa commit ở các file `minimongame/` cho Đấu trực tiếp; giữ nguyên và xem đây là frontend nguồn dùng chung khi push.
- Cơ chế tải asset đang chưa đầy đủ; tạm hoãn theo quyết định hiện tại.
- Kiểm tra từng luồng trên preview Vercel sau khi migration chạy và code được deploy.

## Nhật ký thay đổi

| Ngày | Thay đổi | File / khu vực | Kiểm tra / trạng thái |
|---|---|---|---|
| 2026-12-11 | Thêm API dữ liệu nền, huấn luyện và tiến hóa: lưu đội, mua/thả, vật phẩm, biệt danh, mở rộng kho, lịch sử vàng, học chiêu, đổi IV, tiến hóa và dùng vật phẩm | `src/app/api/call/route.ts`, `src/lib/google-sheets.ts`, `supabase/schema.sql`, `supabase/core-data-migration.sql` | `npm run build` thành công; cần chạy migration cho Supabase hiện tại; chưa deploy |
| 2026-12-11 | Chuyển Gacha với config/pool từ Google Sheets, quay IV + Ability và trừ vé/thêm Minimon chống lặp bằng Supabase RPC | `src/app/api/call/route.ts`, `src/lib/google-sheets.ts`, `supabase/schema.sql`, `supabase/core-data-migration.sql` | Build thành công; migration cần chạy; chưa kiểm tra trên Supabase/Vercel thật |
| 2026-12-11 | Bổ sung đọc ActionType/ActionSpeed/ActionRadius và cấu hình nhịp đánh cho giao diện Đấu trực tiếp dùng chung | `src/lib/google-sheets.ts`, `/api/call` bootstrap | Build thành công; multiplayer online chưa chuyển |
| 2026-12-11 | Chuyển API Dungeon; đọc Config trực tiếp từ Google Sheets và lưu run/thưởng vào Supabase | `src/app/api/call/route.ts`, `src/lib/google-sheets.ts` | Build thành công; production chưa xác minh |
| 2026-12-10 | Tạo nền Vercel, Supabase Auth/DB và Google Sheets reader trực tiếp | `src/`, `supabase/`, `scripts/` | Đăng nhập/build đã được khởi tạo ở các lượt trước; theo dõi lỗi production riêng |
| 2026-12-11 | Catalog Move Vercel đọc metadata thi triển 1vs1 và bootstrap nhận cooldown riêng từ Config sheet | `src/lib/google-sheets.ts`, `src/app/api/call/route.ts`, frontend dùng chung trong `minimongame/` | Chưa chạy build hoặc kiểm tra preview/deploy |

## Quy trình trước mỗi mode mới

1. Liệt kê các lệnh `api('...')` mà mode gọi trong `minimongame/js_*.html`.
2. Chuyển các lệnh đó sang `vercel-app/src/app/api/`; dữ liệu tài khoản / tiến trình ghi Supabase, catalog đọc Google Sheets.
3. Nếu cần cột/bảng mới, thêm schema cho database mới và file migration riêng cho database đã tồn tại.
4. Chạy `npm run build`; đây là kiểm tra build/type, chưa thay cho kiểm tra luồng game thực tế.
5. Cập nhật file này và `SERVER_DIFFERENCES.md`; ghi rõ đã chạy migration, push, deploy, preview/production tới đâu.
