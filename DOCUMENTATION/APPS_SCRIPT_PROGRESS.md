# Nhật ký dự án Google Apps Script

Cập nhật lần cuối: 2026-12-12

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

## Cơ chế chơi: việc đã xử lý và audit

### Chiến đấu 1vs1

- Đã đưa nút **Bắt đầu trận** lên trên danh sách Minimon.
- Đã thêm tăng sát thương cho cả hai bên: còn 60 giây ×2, còn 30 giây ×5.
- Đã thêm vòng lửa thu hẹp trong 15 giây cuối; mỗi giây Minimon đứng ngoài vòng mất 1% máu tối đa.
- Mỗi Minimon bị khóa 24 giờ tính từ khi trận kết thúc (thắng, thua hoặc rút lui); danh sách khóa lưu trong tab `ActionLock` của PlayerInfo, icon bị mờ và không thể chọn/đấu lại. Trận bị bỏ dở quá 10 phút được chốt như rút lui và cũng khóa Minimon 24 giờ để tránh kẹt lượt.

### Dungeon

- Đã làm mờ và khóa chọn Minimon đang dùng ở mode khác (phòng huấn luyện, Global Champion, Raid, Phiêu lưu), đang xử lý, hoặc đã đi Dungeon hôm nay. Backend cũng chặn bắt đầu với Minimon đang Phiêu lưu.
- Đã thêm overlay tầm trên ô lưới: đòn thường viền đỏ, chiêu 1 xanh, chiêu 2 vàng; biểu tượng nút chiêu dùng màu xanh. Tầm hiển thị theo ô Manhattan như luật đánh hiện tại.
- Audit tab Move (191 dòng): 52 chiêu Status/Power 0 bị loại khỏi Dungeon (ví dụ String Shot, Sleep Powder, Dragon Dance); 28 chiêu AoE có sát thương chỉ đánh một mục tiêu (ví dụ Powder Beam, Sticky Web, Drake Smoke); 7 chiêu Double cũng bị xử lý như một mục tiêu (ví dụ Double Kick, Confusion). Có 182 chiêu có Effect nhưng Dungeon chưa áp dụng chuỗi hiệu ứng (status, hồi máu, buff/debuff, đẩy lùi, v.v.). 14 chiêu ActionType=special (ví dụ Bite Behind, Dark Pull, Backstab) và chiêu position Slow Cut chưa có cách thi triển riêng; projectile hiện chủ yếu dùng tầm đánh, chưa mô phỏng tốc độ bay của Move.
- Các mục trên mới xử lý khóa Minimon và hiển thị tầm. Phần triển khai hiệu ứng Move chưa nằm trong thay đổi này.

## Còn chờ quyết định / triển khai

- Phát triển từng nhóm hiệu ứng Move của Dungeon dựa trên audit trên; hiện chiêu gây sát thương cơ bản đã dùng Power, Accuracy, Category, Type, Range và Cooldown.

## Nhật ký thay đổi

| Ngày | Thay đổi | File / khu vực | Trạng thái |
|---|---|---|---|
| 2026-12-11 | Rà soát để chuyển các chức năng người chơi và Dungeon sang backend Vercel; không sửa backend Apps Script trong lượt này | `minimongame/` | Apps Script giữ độc lập; chưa deploy Apps Script mới |
| 2026-12-11 | Thêm cooldown riêng và metadata thi triển chiêu cho Đấu trực tiếp 1vs1; mở rộng Move sheet | `minimongame/js_action.html`, `js_battle.html`, `Code.js`, `Players.js`, `SetupSheet.js`, `MOVE_ACTION_GUIDE.md` | Chưa kiểm tra runtime hoặc deploy Apps Script |
| 2026-12-12 | Thanh máu chuẩn UI cho Phiêu lưu và Đấu trực tiếp 1vs1: tụt từ từ, vệt máu mất, rung + nháy, đấm nảy, số sát thương, đổi màu theo % (xanh >60%, vàng >30%, đỏ), hồi máu có tia sáng. Module mới dùng chung; **frontend nguồn chung nên Vercel cũng nhận sau lần build kế tiếp**. Không đổi luật, API hay dữ liệu | `minimongame/js_hpbar.html` (mới), `Index.html` (thêm include), `js_rpg.html` (`rgBar`, `rgSetInfo`), `js_action.html` (`hud`, `begin`) | Đã kiểm tra cú pháp bằng `node --check` và chạy module bằng jsdom (31/31). Chưa chạy trong game thật; chưa push/deploy Apps Script |
| 2026-12-12 | [TASK-02, Claude1] Màn hình tiến hóa dùng frame hàng 1 (front) của sprite sheet thay Icon; loài không có sheet hoặc sheet lỗi vẫn dùng Icon/chữ cái như cũ. Không đổi cơ chế tiến hóa, dữ liệu hay cấu trúc spritesheet. **Frontend nguồn chung nên Vercel cũng nhận sau lần build kế tiếp** | `minimongame/js_evo.html` | Test trình duyệt giả lập (code thật, dữ liệu/sprite giả) 21/21 PASS; chưa chạy trên Apps Script thật, chưa deploy; branch `ai/claude/TASK-02-evo-sprite` chưa commit/push |

## Quy trình khi sửa Apps Script

1. Xác định thay đổi là giao diện chung hay backend chỉ dành cho Apps Script.
2. Nếu sửa giao diện chung, ghi chú rằng build Vercel cũng lấy nguồn từ `minimongame/`; báo coder kia để tránh sửa đè.
3. Nếu sửa luật backend Apps Script, cập nhật nhật ký và ghi rõ Vercel chưa có luật đó cho tới khi được port.
4. Chỉ deploy Apps Script khi thay đổi thuộc bản Apps Script; Vercel deploy riêng qua GitHub.
