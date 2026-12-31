# So sánh Apps Script và Vercel

Cập nhật lần cuối: 2026-12-11

Tài liệu này là bản tóm tắt chung để hai người cùng phát triển không nhầm backend, dữ liệu người chơi và cách deploy.

## Kiến trúc hiện tại

| Phần | Google Apps Script | Vercel |
|---|---|---|
| Frontend | Render từ `minimongame/Index.html` và các file `minimongame/*.html` | Build tạo `vercel-app/public/game.html` từ cùng nguồn `minimongame/`; `/` chuyển tới `/game.html` |
| Backend | Các file `minimongame/*.gs` và một số file `.js` chạy trong Apps Script | Next.js API trong `vercel-app/src/app/api/` |
| Catalog Minimon / chiêu / màn / cấu hình | Đọc từ Google Sheet game | Đọc trực tiếp cùng Google Sheet bằng service account chỉ đọc; cache khoảng 5 phút |
| Người chơi | Google Sheet riêng của Apps Script (`PlayerInfo`) | Supabase riêng; người chơi Vercel bắt đầu bằng dữ liệu mới, không đồng bộ từ `PlayerInfo` |
| Dungeon runs | Sheet `DungeonRun` trong hệ player của Apps Script | Bảng `dungeon_runs` trong Supabase |
| Deploy | Deploy Web App Apps Script riêng | GitHub push kích hoạt Vercel riêng |

**Điểm cần nhớ:** giao diện HTML hiện có chung nguồn, nhưng hai backend và hai kho dữ liệu người chơi độc lập. Build Vercel lấy giao diện từ `minimongame/`; chỉnh file HTML ở đó có thể ảnh hưởng cả hai phiên bản sau lần deploy tương ứng. Sửa backend Apps Script không tự chuyển sang Vercel và ngược lại.

## Trạng thái các tính năng

| Tính năng | Apps Script | Vercel |
|---|---|---|
| Đăng ký / đăng nhập | Backend Apps Script hiện có | Đăng nhập ID + mật khẩu bằng Supabase |
| Bootstrap, tải profile / kho | Apps Script | Đã có bootstrap từ Supabase + Google Sheets catalog |
| Đội hình | Apps Script | Đã có API lưu đội hình vào `player_team` |
| Mua / thả Minimon | Apps Script | Đã có API cơ bản; cùng cập nhật vàng và kho Supabase |
| Mua vật phẩm / vật phẩm cầm | Apps Script | Đã có API mua vật phẩm và gắn/gỡ vật phẩm cầm |
| Mở rộng kho / biệt danh / lịch sử vàng | Apps Script | Đã có API; lịch sử ghi vào `player_gold_log` |
| Gacha | `Gacha.js` | Đã có `gachaStatus` / `gachaRoll`; trừ vé và thêm Minimon qua giao dịch Supabase có chống gửi lặp theo mã yêu cầu |
| Đấu trực tiếp | Giao diện và xử lý trận client; workspace hiện có thay đổi chưa commit về ActionType/tốc độ/vùng đánh | Build dùng chung giao diện; Vercel đọc các trường chiêu/config này từ Google Sheets; chưa phải đấu online giữa hai người |
| Dungeon | Backend `Dungeon.gs`; giới hạn ngày lấy từ Config sheet | API `dungeonInfo`, `dungeonStart`, `dungeonFinish`; dùng cùng Config sheet và lưu run / vàng vào Supabase |
| Đấu trường | `Stages.js`: kiểm tra đội/buff, ghi lượt, dưỡng sức và tính thưởng khi kết thúc | Đã có `startStage` / `finishStage`, run và thưởng lưu trong Supabase; cần chạy migration cập nhật và xác nhận trận thực tế trên preview |
| Endless Đấu trường | `Endless.js`: cooldown, cấp phát lượt, kiểm tra số wave/quái và thưởng cuối run | Đã có `endlessInfo`, `startEndless`, `finishEndless`; cooldown/kỷ lục và run ghi Supabase; cần migration và xác nhận thực tế |
| Global Champion | `GlobalChampion.js`: pool chung, buff, trận thách đấu, thưởng theo giờ | Đã chuyển API pool, start/finish trận pool hoặc NPC, cooldown, BUFF dùng một lần, thưởng tích lũy theo giờ và gỡ pool/nhận thưởng. Pool Vercel độc lập với pool trong PlayerInfo của Apps Script; cần chạy migration và kiểm tra luồng trên preview |
| Raid | `Raid.js` + `Raidengine.js`: mô phỏng seed, sự kiện nền, gọi về, claim XP/vàng/vật phẩm và cap ngày | Đã chuyển `raidInfo`, `raidStart`, `raidRecall`, `raidClaim`; Raid data đọc từ cùng các sheet game. Run và claim lưu ở Supabase, có cap đồ theo ngày và chống claim lặp. Engine được chép sang `vercel-app/src/lib/raid-engine.js`, cần đồng bộ thay đổi luật giữa hai bản; chưa migration/test preview |
| Phòng tập | `TrainingRoom.js`: phòng, cấp/nội thất, Minimon vào/ra, thu hoạch, Robot chạy nền | Đã chuyển trạng thái/mua/nâng cấp/nội thất, vào/ra, thu hoạch XP/vàng/vật phẩm, hồi HP/PP/nghỉ, Robot ngoại tuyến và buff nội thất dùng một lần ở Đấu trường. Dùng buff trong Phiêu lưu còn lại. Cần chạy migration cập nhật trước deploy |
| Quản lý / huấn luyện Minimon | Apps Script | Vercel đã có đội hình, mua/thả, biệt danh, gắn vật phẩm, học chiêu, đổi IV, tiến hóa và dùng vật phẩm tiêu hao |
| Các mode khác | Có mã nguồn trong project Apps Script; trạng thái vận hành theo bản deploy Apps Script | Giao diện có thể xuất hiện nhưng backend của nhiều mode chưa chuyển, sẽ báo chưa hỗ trợ |
| Asset | Đọc theo logic Apps Script | Đang dùng catalog chung; cơ chế load asset Vercel còn phần cần hoàn thiện |

### Đấu trực tiếp 1vs1
Mỗi tài khoản có tối đa 5 lượt, hồi 1 lượt sau mỗi 2 giờ; Apps Script lưu trên sheet người chơi, Vercel lưu trong Supabase. Mức Common/Rare/Ultra/Legend tương ứng Dễ/Vừa/Khó/Khủng bố; thắng lần lượt nhận 20/50/100/150 vàng. Đối thủ được ghép ngẫu nhiên theo rarity.

- Logic trận chạy tại trình duyệt trong nguồn `minimongame/`; cả Apps Script và build Vercel dùng chung frontend này.
- Cả hai bên khoá Minimon 24 giờ sau trận và hoàn lượt khi hòa. Apps Script lưu khoá ở sheet `ActionLock`; Vercel suy ra từ `action_battles` (không cần migration mới). Trận hòa được lưu trên Vercel là `quit`.
- Chống gửi lặp khi bắt đầu trận: Vercel dùng cột `request_id`; Apps Script dùng `CacheService` trong 10 phút.
- Thông số thi triển chiêu nằm trong các cột `ActionType`, `ActionSpeed`, `ActionRadius` của tab `Move`; cooldown trận lấy `ActionTackleSec` và `ActionMoveCdMul` từ `Config`.
- Vercel bootstrap cần chuyển tiếp các key Config đó từ catalog Google Sheets; không lưu các giá trị này theo người chơi.
- Xem [10_MOVE_ACTION_GUIDE.md](../project_knowledge/10_MOVE_ACTION_GUIDE.md) để biết enum và hành vi chi tiết.

## Quy tắc phối hợp giữa hai coder

1. Trước khi sửa, đọc file này và hai nhật ký tiến độ bên cạnh.
2. Thay đổi giao diện trong `minimongame/Index.html`, `minimongame/css.html`, `minimongame/js_*.html` là thay đổi nguồn frontend chung. Báo người còn lại trước khi sửa cùng khu vực.
3. Thay đổi Apps Script backend chỉ ở `minimongame/*.gs` và các file server `.js`; không giả định Vercel sẽ nhận được thay đổi đó.
4. Thay đổi Vercel backend chỉ ở `vercel-app/src/` và `vercel-app/supabase/`; không chép ngược sang Apps Script trừ khi chủ động đồng bộ luật.
5. Catalog / luật cấu hình dùng chung nên đặt ở Google Sheet game nếu phù hợp. Ghi tên key mới và default vào nhật ký Vercel + Apps Script.
6. `vercel-app/public/game.html` là file build sinh ra. Sửa file nguồn trong `minimongame/`, không sửa trực tiếp file build.
7. Cập nhật nhật ký server tương ứng sau mỗi thay đổi: ngày, file, hành vi, trạng thái kiểm tra, migration cần chạy và deploy đã làm hay chưa.
8. Không đưa khóa Supabase service role, private key Google, mật khẩu hay token vào các file Markdown / Git.

## Trước khi đánh dấu một mode là đã chuyển

- API của Vercel không còn trả “chưa được chuyển” cho luồng chính của mode.
- Tiến trình, phần thưởng và vật phẩm được ghi vào Supabase, không gọi nhầm Apps Script.
- Config / catalog lấy đúng nguồn chung đã thống nhất.
- Đã kiểm tra trên build Vercel preview hoặc local; ghi rõ nếu chưa kiểm tra trên production.
- Cập nhật trạng thái trong cả nhật ký Vercel và bảng trên.
