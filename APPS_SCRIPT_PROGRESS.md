# Nhật ký dự án Google Apps Script

Cập nhật lần cuối: 2026-12-11

## Vai trò của bản Apps Script

- Đây là backend game Apps Script hiện tại, chạy các file server trong `minimongame/`.
- Catalog và Config đọc từ Google Sheet game. Dữ liệu tài khoản, kho và các hoạt động của bản Apps Script thuộc hệ PlayerInfo riêng.
- Bản này vẫn chạy độc lập. Thay đổi trong Supabase hoặc Vercel không tự thay đổi PlayerInfo.
- Frontend nguồn ở `minimongame/Index.html`, `minimongame/css.html` và các file `minimongame/js_*.html`. Vercel hiện build frontend từ chính nguồn này; xem `SERVER_DIFFERENCES.md` trước khi sửa giao diện.

## Đã có trong mã nguồn

- Các mode và màn quản lý được khai báo trong `Index.html`: Đấu trường, Phiêu lưu, Chiến thuật, Tháp thủ, Global Champion, Raid, Dungeon, Đấu trực tiếp, Gacha, cửa hàng, túi đồ, quản lý Minimon, Phòng tập, Trung tâm, Gallery và Admin.
- Dungeon có luật bắt đầu / kết thúc lượt phía server trong `Dungeon.gs`; thưởng xu được tính phía server.
- Dungeon lấy các giới hạn từ tab `Config`: `DungeonEnable`, `DungeonCoinFloor`, `DungeonCoinKill`, `DungeonDeathKeep`, `DungeonMinFloorSec`, `DungeonDayCap`, `DungeonDailyRunLimit`, `DungeonDailyMinimonLimit`, `DungeonMaxFloor`, `DungeonEnemyLvBase`, `DungeonEnemyLvStep`.
- `SetupSheet.js` khởi tạo một số key Config của Dungeon nếu chưa có; sửa Config hiện tại không nên ghi đè giá trị người chơi đã đặt.
- Giao diện Dungeon nằm ở `js_dungeon.html`; đã có nhãn hồi chiêu sẵn sàng / đang hồi và dòng chữ chiêu chạy ngang trong trận.
- Các thao tác người chơi trong backend Apps Script trải trên `Players.js`, `Inventory.js`, `Items.js` và các file mode tương ứng.

## Việc Apps Script đã thay đổi trong lượt chuyển Vercel gần đây

- Trong lượt chuyển API Gacha sang Vercel, không sửa `minimongame/`.
- Không thay đổi cấu trúc hoặc nội dung PlayerInfo trong quá trình đó.
- Workspace hiện có thay đổi chưa commit ở `Code.js`, `Players.js`, `SetupSheet.js`, `js_action.html`, `js_battle.html`, bổ sung thuộc tính chiêu/cấu hình chiến đấu cho mode Đấu trực tiếp. Các thay đổi này được giữ nguyên; chưa xác nhận đã deploy Apps Script.
- Vì Vercel build UI từ `minimongame/`, frontend mới ở các file này sẽ được đóng vào bản Vercel kế tiếp; backend Apps Script vẫn độc lập.
- Trước khi deploy Apps Script tiếp, kiểm tra `git diff -- minimongame/` để chắc các thay đổi đang chờ đều có chủ ý.

## Chưa đồng bộ từ Vercel sang Apps Script

- Cơ sở dữ liệu Supabase và người chơi đăng ký trên Vercel.
- API Vercel cho đội hình, cửa hàng, kho Minimon, lịch sử vàng và Dungeon.
- Vercel đọc Google Sheet trực tiếp bằng service account; Apps Script không phụ thuộc kết nối đó.
- Các lần sửa backend trong `vercel-app/src/` không tự cập nhật bất kỳ file `.gs` nào.

## Nhật ký thay đổi

| Ngày | Thay đổi | File / khu vực | Trạng thái |
|---|---|---|---|
| 2026-12-11 | Rà soát để chuyển các chức năng người chơi và Dungeon sang backend Vercel; không sửa backend Apps Script trong lượt này | `minimongame/` | Apps Script giữ độc lập; chưa deploy Apps Script mới |
| 2026-12-11 | Thêm cooldown riêng và metadata thi triển chiêu cho Đấu trực tiếp 1vs1; mở rộng Move sheet | `minimongame/js_action.html`, `js_battle.html`, `Code.js`, `Players.js`, `SetupSheet.js`, `MOVE_ACTION_GUIDE.md` | Chưa kiểm tra runtime hoặc deploy Apps Script |

## Quy trình khi sửa Apps Script

1. Xác định thay đổi là giao diện chung hay backend chỉ dành cho Apps Script.
2. Nếu sửa giao diện chung, ghi chú rằng build Vercel cũng lấy nguồn từ `minimongame/`; báo coder kia để tránh sửa đè.
3. Nếu sửa luật backend Apps Script, cập nhật nhật ký và ghi rõ Vercel chưa có luật đó cho tới khi được port.
4. Chỉ deploy Apps Script khi thay đổi thuộc bản Apps Script; Vercel deploy riêng qua GitHub.
