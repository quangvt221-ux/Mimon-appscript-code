# Nhật ký dự án Vercel

Cập nhật lần cuối: 2026-12-17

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
- Đấu trường: đã có `startStage` và `finishStage`; dữ liệu lượt, đội hình snapshot, buff, dưỡng sức, XP, vàng, kẹo lên cấp và vật phẩm rơi lưu ở Supabase. Chốt thưởng dùng RPC để giao dịch nguyên tử và trả lại cùng kết quả nếu request lặp. Cần chạy migration mới rồi mới kiểm tra trên preview.
- Endless: đã có `endlessInfo`, `startEndless`, `finishEndless`; dùng chung lượt battle Supabase, cooldown/kỷ lục riêng, giới hạn số wave/quái và chốt XP/vàng/nhiều vật phẩm rơi một lần. Cần chạy migration mới rồi kiểm tra preview.
- Global Champion: đã có `gcStatus`, `gcJoin`, `gcStart`, `gcFinish`, `gcWithdraw`; pool, lượt đấu, cooldown, buff và rút thưởng lưu ở Supabase. Chọn đối thủ pool hoặc NPC; chốt thưởng mỗi trận và tích lũy cho chủ pool theo giới hạn giờ. Rút pool hoàn BUFF chưa dùng và nhận vàng/XP trong giao dịch chống nhận lặp.
- Raid: đã có `raidInfo`, `raidStart`, `raidRecall`, `raidClaim`; engine tính sự kiện từ seed và dữ liệu 4 sheet Raid, run và giới hạn đồ rơi theo ngày lưu ở Supabase. Claim cập nhật vàng, vật phẩm, XP, level, hồi sức và trả cùng kết quả khi retry. Cần chạy migration và thử thực tế.
- Phòng tập: đã có `roomState`, `roomBuy`, `roomUpgrade`, `roomBuyFurn`, `roomEnter`, `roomLeave`, `roomPrepare`, `roomCollect`, `roomBuyRobot`, `roomSync`; phòng, thu hoạch, hồi phục, XP/vàng/vật phẩm và Robot lưu ở Supabase. Buff nội thất dùng ở Đấu trường; buff dành cho Phiêu lưu sẽ nối khi chuyển backend Phiêu lưu (`rpgStart`/`rpgAct`).
- Đấu trực tiếp hiện dùng giao diện client được sinh từ `minimongame/`; Vercel reader trả thêm `ActionType`, `ActionSpeed`, `ActionRadius`, `ActionTackleSec`, `ActionMoveCdMul` cho client. Đây chưa phải multiplayer online.
- Các lệnh khác tiếp tục trả thông báo chưa chuyển, không chuyển ngầm sang Apps Script.

## Trạng thái thay đổi hiện tại

- Các API dữ liệu nền và Dungeon vừa được thêm/chỉnh trong `src/app/api/call/route.ts`.
- `supabase/schema.sql` có sức chứa kho và bảng lịch sử vàng cho database tạo mới.
- Nếu Supabase đã được tạo từ schema cũ, trước khi deploy code mới hãy chạy `supabase/core-data-migration.sql` trong SQL Editor. Migration này thêm `inventory_capacity`, `xp_remainder`, lịch sử vàng, bảng request/Gacha và bảng/RPC cho Dungeon, Đấu trường, Endless, Global Champion, Raid, Phòng tập.
- Tính năng lượt chơi/thưởng vàng 1vs1 mới cần chạy thêm `supabase/action-battle-migration.sql` trong SQL Editor cho project Vercel hiện có.
- Build local chạy thành công ngày 2026-12-11 sau các thay đổi API. Chưa xác nhận migration trên Supabase production hoặc deploy Vercel cho các thay đổi mới nhất.
- Chưa commit/push các thay đổi hiện tại; coder/người dùng sẽ chủ động đồng bộ bằng GitHub Desktop.
- Đấu trường và Endless mới được kiểm tra build/type, chưa chạy migration trên Supabase và chưa chơi thử trên preview; level up có cùng công thức XP và điểm chỉ số ngẫu nhiên như Apps Script.

## Chưa chuyển / cần làm tiếp

- Dùng vật phẩm tiêu hao và các thay đổi chỉ số lâu dài (IV, đan, Ability, tiến hóa, học chiêu).
- Các mode chiến đấu / thưởng riêng chưa chuyển: Phiêu lưu, Chiến thuật, Tháp thủ, Trung tâm và đấu trực tiếp nhiều người. Phòng tập đã có vào/ra, thu hoạch, hồi phục, Robot chạy nền và buff nội thất cho Đấu trường; còn dùng buff nội thất trong Phiêu lưu.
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
| 2026-12-11 | Chuẩn bị catalog cho Đấu trường: đọc luật level đối thủ, nghỉ sau trận và thông số XP/vàng từ Config; bootstrap chuyển tiếp sang frontend | `src/lib/google-sheets.ts`, `src/app/api/call/route.ts` | Chưa chuyển API bắt đầu/kết thúc trận; chưa build |
| 2026-12-11 | Chuyển luồng Đấu trường: start kiểm tra đội/buff, lưu run và dưỡng sức; finish tính kill XP/vàng, ability bonus, level up, candy/drop và chốt idempotent trong Supabase | `src/app/api/call/route.ts`, `src/lib/google-sheets.ts`, `supabase/schema.sql`, `supabase/core-data-migration.sql`, `minimongame/js_battle.html` | `npm run build` thành công; cần chạy migration cập nhật và kiểm tra preview |
| 2026-12-11 | Chuyển Endless: đọc Config, cooldown và kỷ lục; lưu lượt cùng Arena, giới hạn báo cáo theo thời gian/wave và cấp thưởng/đồ rơi trong cùng giao dịch | `src/app/api/call/route.ts`, `src/lib/google-sheets.ts`, `supabase/schema.sql`, `supabase/core-data-migration.sql`, `minimongame/js_battle.html` | Build thành công; cần chạy migration cập nhật và kiểm tra preview |
| 2026-12-11 | Global Champion bước 1: đọc Config, hiển thị pool/buff/cooldown và đưa Minimon vào pool; trừ buff cùng lúc insert bằng Supabase RPC | `src/app/api/call/route.ts`, `src/lib/google-sheets.ts`, `supabase/schema.sql`, `supabase/core-data-migration.sql` | Build thành công; cần migration cập nhật |
| 2026-12-11 | Global Champion bước 2: bắt đầu trận pool/NPC, cooldown và đánh dấu BUFF đối thủ trong RPC; chốt kết quả, XP/vàng người đánh và thưởng tích lũy cho pool theo giới hạn giờ | `src/app/api/call/route.ts`, `supabase/schema.sql`, `supabase/core-data-migration.sql`, `minimongame/js_gc.html` | `npm run build` thành công; chưa test trong game; cần chạy migration cập nhật |
| 2026-12-11 | Global Champion bước 3: gỡ Minimon, hoàn BUFF chưa dùng, trả vàng/XP tích lũy, cập nhật level/chỉ số và candy; kết quả rút được lưu để retry không trả lặp. Sửa lời xác nhận rút pool cho khớp cách trả thưởng | `src/app/api/call/route.ts`, `supabase/schema.sql`, `supabase/core-data-migration.sql`, `minimongame/js_gc.html` | Build thành công; chưa chạy migration hoặc test trong game |
| 2026-12-11 | Chuyển Raid: thêm reader cho RaidConfig/RaidEvents/RaidItems/RaidEnemies, đọc và gọi engine deterministic; chuyển xem log, start/recall và claim. Run, vật phẩm giới hạn ngày, XP/level, hồi sức và payout idempotent trong Supabase | `src/app/api/call/route.ts`, `src/lib/google-sheets.ts`, `src/lib/raid-engine.js`, `supabase/schema.sql`, `supabase/core-data-migration.sql` | `npm run build` thành công; chưa chạy migration hoặc kiểm tra Raid trên preview; engine JS được chép từ `minimongame/Raidengine.js`, cần giữ đồng bộ khi sửa luật |
| 2026-12-11 | Phòng tập bước 1: đọc Config và mẫu phòng; tạo phòng đầu tiên, tải trạng thái, mua phòng, nâng cấp, mua nội thất; giao dịch vàng và lưu phòng qua RPC Supabase | `src/app/api/call/route.ts`, `src/lib/google-sheets.ts`, `supabase/schema.sql`, `supabase/core-data-migration.sql` | `npm run build` thành công; chưa có vào/ra và thu hoạch nên chưa dùng end-to-end; cần migration |
| 2026-12-11 | Phòng tập bước 2: thêm `roomEnter`/`roomLeave` qua RPC khóa người chơi; kiểm tra chủ sở hữu, ô phòng, Minimon đang bận và lưu mốc vận chuyển; API trả lại trạng thái phòng dùng giao diện hiện tại | `src/app/api/call/route.ts`, `supabase/schema.sql`, `supabase/core-data-migration.sql` | `npm run build` thành công; cần chạy migration cập nhật trước deploy; thu hoạch vẫn chưa chuyển end-to-end |
| 2026-12-11 | Phòng tập bước 3: `roomPrepare` chốt ngẫu nhiên XP/vàng/vật phẩm/buff nội thất và lưu một lần; `roomCollect` áp XP/lên cấp, chỉ số thưởng, vàng, đồ và buff trong cùng RPC Supabase. Đấu trường tiêu thụ lượt buff nội thất cùng lúc bắt đầu trận | `src/app/api/call/route.ts`, `supabase/schema.sql`, `supabase/core-data-migration.sql` | `npm run build` thành công; cần chạy migration cập nhật và kiểm tra preview; hồi HP/PP/nghỉ và Robot còn lại |
| 2026-12-11 | Phòng tập bước 4: thu hoạch tính thêm HP/PP được hồi nhờ tốc độ phòng và rút ngắn thời gian nghỉ; kết quả hồi phục lưu trong summary đã chốt, RPC nhận thưởng ghi vào state Minimon cùng XP/vàng/đồ | `src/app/api/call/route.ts`, `src/lib/google-sheets.ts`, `supabase/schema.sql`, `supabase/core-data-migration.sql` | `npm run build` thành công; migration cập nhật cần chạy; chưa kiểm tra SQL trên Supabase hoặc luồng preview |
| 2026-12-11 | Phòng tập bước 5: mua Robot và lưu sức đánh khi Minimon vào phòng; `roomSync` chốt sát thương ngoại tuyến, khi Robot vỡ trả vàng/XP theo đóng góp trong cùng RPC có kiểm tra mốc HP/thời gian để tránh trả trùng | `src/app/api/call/route.ts`, `supabase/schema.sql`, `supabase/core-data-migration.sql` | `npm run build` thành công; cần chạy migration cập nhật; chưa xác minh các RPC SQL hoặc game trên preview |
| 2026-12-10 | Tạo nền Vercel, Supabase Auth/DB và Google Sheets reader trực tiếp | `src/`, `supabase/`, `scripts/` | Đăng nhập/build đã được khởi tạo ở các lượt trước; theo dõi lỗi production riêng |
| 2026-12-11 | Catalog Move Vercel đọc metadata thi triển 1vs1 và bootstrap nhận cooldown riêng từ Config sheet | `src/lib/google-sheets.ts`, `src/app/api/call/route.ts`, frontend dùng chung trong `minimongame/` | Chưa chạy build hoặc kiểm tra preview/deploy |
| 2026-12-12 | [TASK-02, Claude1] Giao diện tiến hóa dùng frame hàng 1 của sprite sheet thay Icon (frontend dùng chung `minimongame/`; không đổi API `evolve`, Supabase hay catalog) | `minimongame/js_evo.html` (qua `scripts/build-client.mjs`) | Test trình duyệt giả lập 21/21 PASS; chưa chạy `npm run build`, chưa kiểm tra preview/production Vercel; chưa deploy |

## Nhật ký bổ sung 2026-12-17

| Ngày | Thay đổi | File / khu vực | Kiểm tra / trạng thái |
|---|---|---|---|
| 2026-12-17 | Hotfix Arena/RPG/Dungeon và UI: Arena fallback pool rarity + lưu/gợi ý đội; lock availability chỉ theo Training Room/Reward Hub; RPG pool Common→Rare→Ultra→Legend theo floor; khôi phục hướng xe, khói trailing phía sau; bỏ caption tải Phòng huấn luyện trùng; Dungeon bỏ khóa chéo RPG/Global Champion, phân biệt 3 kiểu attack range và animation reveal thưởng | `minimongame/js_battle.html`, `Stages.js`, `Rpgengine.js`, `js_manage.html`, `js_core.html`, `js_ui.html`, `js_room.html`, `js_dungeon.html`, `vercel-app/src/app/api/call/route.ts` | PR #55 squash-merged vào `main` (`c72e0cc`); Vercel Production deployment `dpl_AivwBvgGKsCLiqvRMh7213YpbfqJ` READY tại https://myminimon.vercel.app. Build/deploy PASS; gameplay QA NOT RUN, chờ Owner xác minh. Không có GAS deployment evidence. |

## Quy trình trước mỗi mode mới

1. Liệt kê các lệnh `api('...')` mà mode gọi trong `minimongame/js_*.html`.
2. Chuyển các lệnh đó sang `vercel-app/src/app/api/`; dữ liệu tài khoản / tiến trình ghi Supabase, catalog đọc Google Sheets.
3. Nếu cần cột/bảng mới, thêm schema cho database mới và file migration riêng cho database đã tồn tại.
4. Chạy `npm run build`; đây là kiểm tra build/type, chưa thay cho kiểm tra luồng game thực tế.
5. Cập nhật file này và `SERVER_DIFFERENCES.md`; ghi rõ đã chạy migration, push, deploy, preview/production tới đâu.
