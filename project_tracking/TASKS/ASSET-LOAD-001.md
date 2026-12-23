# ASSET-LOAD-001 — Chưa đủ asset thì chưa cho chơi

- **Trạng thái:** In Review (đã code, chưa kiểm thử trên GAS/Vercel thật)
- **Người giao:** Chủ dự án (22/12/2026)
- **AI thực hiện:** Claude
- **Branch:** `feature/asset-loading-gate` (từ `main` 043d792)
- **Runtime:** client `minimongame/` dùng chung GAS và Vercel

## Mục tiêu
Cơ chế tải asset tối ưu; chặn trải nghiệm chạy khi asset chưa có; đề xuất animation loading còn thiếu.

## Đã làm
- `js_assetgate.html` (mới): đợi sprite, VFX chiêu/trạng thái, nền, ô đất, asset Adv*; thanh tiến độ thật; lỗi thì tự thử lại 1 lần, sau đó Thử lại / Thoát. Admin có nút chơi với hình dự phòng.
- Đấu trường/Endless, Phiêu lưu, Chiến thuật, Tháp thủ, Global Champion, Đấu trực tiếp, Dungeon, cảnh Raid gọi cổng này.
- `loadChain`: nguồn cuối có hạn (tối thiểu 30 giây), không còn chờ vô tận.
- Preconnect GitHub/LH3; tải nền đội hình sau khi vào game.
- Animation ưu tiên 1 (Owner yêu cầu 23/12): ô chờ lấp lánh rồi hiện dần cho avatar/vật phẩm; màn VS khi tìm đối thủ ở Global Champion và Đấu trực tiếp (lộ đối thủ 0,7 giây trước khi vào trận).
- Animation ưu tiên 2, 3 (Owner yêu cầu 23/12): slime + mẹo ở màn chờ; Gacha/tiến hóa chờ ảnh mới; chuyển tầng Phiêu lưu/Dungeon; cổng quái + tiến độ khi gọi wave Tháp thủ; trứng lắc ở Gallery/Phòng tập. Đã có trên `main` (74a19a6).
- Không đổi luật chơi, dữ liệu, server. Dungeon chọn sẵn 3 loài quái xuất hiện thêm ở đầu tầng (vẫn ngẫu nhiên như cũ).

## Kiểm thử
| Lớp | Kết quả | Ghi chú |
|---|---|---|
| Kịch bản Chromium `tests/assetgate/AssetGate.ui.cjs` | Passed 21/21 (đã cập nhật theo hành vi 23/12) | Backend demo / API giả, ảnh giả chậm và lỗi |
| `tests/*.selftest.cjs`, `tests/raid/*` | 12 Passed, 3 Failed | RaidCatalog, RaidE2E, RaidEngine (parity GAS/Vercel) lỗi y hệt trên `main` 043d792 sạch |
| Build Vercel `build-client.mjs` | Passed | |
| Raid khi ảnh chậm, quái mới giữa RPG/TD/Dungeon | Not Run | |
| GAS thật, Vercel thật, điện thoại | Not Run | |

## Giới hạn / việc cần Owner
- Chép lên Apps Script phải **thêm file mới** `js_assetgate`.
- Một link asset hỏng sẽ chặn chế độ dùng nó (đúng yêu cầu); màn lỗi hiện mã hình cho Admin.
- Âm thanh, Phòng tập và Gallery chưa qua cổng. Gacha/tiến hóa chờ ảnh nhưng cho xem luôn nếu lỗi.
- Lỗi có sẵn trên `main` với backend demo: Phiêu lưu báo `reading 'n'` trong `rgBadges` (ngoài phạm vi, chưa sửa).
- Đã merge vào `main` theo yêu cầu Owner (23/12/2026). Claude chưa deploy; chưa có kết quả thử trên GAS/Vercel thật.

## Cập nhật 24/12/2026
- `main` (23/12, dc2ba85..39b01e2) đổi Đấu trường/Endless: tải theo đợt, ảnh lỗi thì vào trận bằng hình dự phòng (`skipOnError`, `noExit`). Đấu trường không còn chặn khi ảnh lỗi.
- Owner xác nhận 24/12: giữ cách tải nhanh, không chặn của commit mới nhất. Kịch bản test Đấu trường/Endless đã sửa theo hành vi này.
- 6 test `tests/raid/*` Failed trên `main` sạch (RaidCatalog, RaidCombatWiring, RaidE2E, RaidEngine, RaidIndependence, RaidSettlement).
- Sửa cảnh cầu thang hở mép dưới: ở nhánh, chưa merge.

## 24/12/2026 - Ảnh lỗi vẫn vào (mọi chế độ)
- Owner chốt: "nếu báo lỗi thì vẫn vào", và cho merge vào main.
- `AssetGate.run`: `skipOnError` mặc định bật; ảnh còn đang tải thì vẫn chờ.
- Cảnh Raid: chỉ chờ ảnh đang tải, ảnh lỗi thì vẽ màu thay.
- Sửa lỗi: ảnh khối 3D (iso) lỗi bị tải lại liên tục nên ván Chiến thuật bị kẹt ở màn chờ.
- Kiểm thử: AssetGate.ui.cjs 26/26, RaidStage.ui.cjs 23/23, build-client OK. Chưa thử trên Apps Script, Vercel thật, điện thoại.
