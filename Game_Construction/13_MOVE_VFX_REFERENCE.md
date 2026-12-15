# MINIMON BATTLE — MOVE VFX REFERENCE

- **Tài liệu:** Tổng quan các cơ chế VFX của Move trong GAS
- **Phiên bản:** 1.1
- **Ngày cập nhật:** 15/12/2026
- **Nguồn code đối chiếu:** nhánh `main`, commit `9ec1cc0bef5329d5924fd7948c59f916dc29475e`
- **Phạm vi:** VFX vị trí cũ, VFX Flow và VFX Timeline.
- **Tài liệu chuyên sâu:** `Move_VFX_Timeline.md`

> Tài liệu mô tả hiện trạng code tại thời điểm đối chiếu. Không mặc định Vercel hoặc mọi chế độ chơi có cùng hành vi. Phần mở rộng chưa có trong parser được ghi rõ là đề xuất.

## 1. Tổng quan

Trong hệ thống Move hiện tại có ba cơ chế VFX cần phân biệt:

| Cơ chế | Trường dữ liệu | Bản chất | Công dụng |
|---|---|---|---|
| VFX vị trí cũ | `VfxCast`, `VfxProj`, `VfxHit` và các ID sprite cũ | Gán hiệu ứng vào các điểm/vị trí cố định | Hiệu ứng lúc niệm, hình đạn, hiệu ứng trúng |
| VFX Flow | `VfxFlow` | Chuỗi giai đoạn theo sự kiện | Điều phối hiệu ứng theo các sự kiện cast, phóng đạn, trúng/hụt, trạng thái |
| VFX Timeline | `VfxMode`, `VfxTl` | Timeline theo tick | Bố trí các lớp hình theo thời gian và đồng bộ mốc gameplay |

Các cơ chế này không phải các trường khác tên của cùng một hệ thống. Khi cấu hình một Move cần chọn đúng cơ chế, không mặc định chúng sẽ cộng dồn.

## 2. Các trường VFX trong Google Sheet Move

| Trường | Vai trò |
|---|---|
| `VfxCast` | Mã VFX tại người tung chiêu trong cơ chế vị trí cũ |
| `VfxProj` | Mã VFX của hình đạn trong cơ chế vị trí cũ |
| `VfxHit` | Mã VFX tại mục tiêu/lúc trúng trong cơ chế vị trí cũ |
| `CastFxId` | ID sprite riêng cho hiệu ứng Cast cũ |
| `ProjFxId` | ID sprite riêng cho hiệu ứng Projectile cũ |
| `FxSheetId` | ID sprite sheet riêng cho hiệu ứng Hit cũ |
| `FxFrames`, `FxFrameW`, `FxFrameH` | Thông tin frame của sprite sheet cũ |
| `VfxFlow` | Chuỗi cấu hình VFX Flow |
| `VfxMode` | Chọn chế độ VFX; giá trị `tl` hoặc `timeline` được chuẩn hóa thành `tl` |
| `VfxTl` | Chuỗi cấu hình VFX Timeline |

Backend đọc dữ liệu theo tên tiêu đề cột; vị trí trong `MOVE_LEGACY` là dự phòng khi thiếu tiêu đề. Backend lọc ký tự và giới hạn độ dài chuỗi, nhưng việc lọc này không bảo đảm cú pháp Timeline/Flow hợp lệ. Parser client mới phân tích cấu trúc.

## 3. VFX vị trí cũ

Cơ chế cũ gán hình vào ba vị trí/sự kiện:

- `VfxCast`: tại Minimon tung chiêu.
- `VfxProj`: trên hình đạn/đường bay.
- `VfxHit`: tại mục tiêu hoặc thời điểm trúng.

Nguồn hình có thể là sprite riêng theo Move (`CastFxId`, `ProjFxId`, `FxSheetId`) hoặc mã thư viện VFX. Nếu cùng một vị trí có cả ID sprite cũ và mã thư viện, ID sprite cũ được ưu tiên.

Thư viện atlas dùng `Config.VfxSheetId` và bảng `VFX_GEO` trong `js_movefx.html`; parser cũng hỗ trợ Asset ID. Một số cú pháp mã thư viện:

| Cú pháp | Ý nghĩa |
|---|---|
| `A02` | Chạy toàn bộ frame |
| `A02.3` | Chỉ frame 3 |
| `A02.2-5` | Chạy frame 2 đến 5 |
| `A02.5-2` | Chạy ngược frame 5 về 2 |
| `A02.1-8/s1.4` | Scale 1,4 lần |
| `A28.1-8/f10` | 10 frame/giây |
| `A38.6/r` | Xoay theo hướng bay |
| `A01.4/a90` | Xoay cố định 90 độ |

Cơ chế này phù hợp với hiệu ứng đơn giản theo vị trí, nhưng không có cấu trúc timeline nhiều lớp và mốc tick chi tiết như Timeline.

## 4. VFX Flow

`VfxFlow` là chuỗi giai đoạn được điều phối theo sự kiện thực của engine. Dấu `>` nối các giai đoạn tuần tự; dấu `&` ghép các mục chạy đồng thời trong một giai đoạn.

Các vai đã có trong parser Flow:

| Vai | Ý nghĩa |
|---|---|
| `C` | Hiệu ứng niệm tại người tung |
| `P` | Đạn thật, gắn với projectile của engine |
| `V` | Đạn/hình bay ảo, chỉ để nhìn, không va chạm hoặc gây sát thương |
| `H` | Hiệu ứng trúng tại mục tiêu |
| `M` | Hiệu ứng trúng có hướng |
| `S` | Hiệu ứng trạng thái, chờ trạng thái gameplay thực sự được áp dụng |
| `E` | Hiệu ứng kết thúc |
| `W` | Lớp phủ thời tiết toàn sân trong Flow |

Flow là lớp trình bày, không tự gây sát thương hoặc tự áp dụng trạng thái. Nó dựa trên đồng hồ trận `B.t` và các sự kiện lifecycle của engine. Phạm vi hỗ trợ theo từng mode cần được kiểm tra theo đường khởi tạo trận; không suy rộng chỉ từ parser.

Lưu ý: `W` trong Flow hiện có nghĩa là **thời tiết**. Lớp `H` — Projectile Ground Trail được đề xuất cho Timeline sẽ khác `H` — Hit của Flow; hai vai cùng chữ nhưng thuộc hai ngôn ngữ cấu hình độc lập.

## 5. VFX Timeline

### 5.1. Cách kích hoạt

- `VfxMode = tl` chọn VFX Timeline.
- Backend cũng chấp nhận `timeline` và chuẩn hóa về `tl`.
- `VfxTl` chứa cấu hình các lớp hình và mốc tick.
- Timeline chỉ được khởi tạo khi điều kiện `B.fok` của engine được thỏa mãn.

### 5.2. Bản chất

Timeline bố trí các lớp hình theo tick của thời gian cast. Timeline dùng `B.t`, không dùng `setTimeout`. Thời gian cast lấy từ `CastTime`; khi bật Timeline mà không có `CastTime`, code đặt mặc định 1 giây. Thời gian được chia thành 10 tick.

Timeline là lớp trình bày, nhưng có các mốc `Dame` và `Effect` để đồng bộ thời điểm engine gây sát thương và áp dụng hiệu ứng. Chi tiết cú pháp, lớp C/P/T/G, giới hạn parser và đề xuất lớp H — Projectile Ground Trail nằm trong `Move_VFX_Timeline.md`.

### 5.3. Thứ tự ưu tiên với Flow

Trong luồng cast đã đối chiếu ở `js_battle.html`:

1. Nếu `tlDef(mv)` có dữ liệu hợp lệ, engine khởi tạo Timeline.
2. Flow chỉ được khởi tạo khi không có Timeline: `!TL && flowDef(mv)`.
3. Vì vậy, nếu một Move có cả `VfxMode=tl` và `VfxFlow`, Timeline được ưu tiên; Flow không chạy cùng lượt cast đó.

Không điền đồng thời hai cấu hình với giả định chúng sẽ ghép thành một hiệu ứng duy nhất.

## 6. Quy tắc làm việc khi cấu hình Move

1. Xác định Move đang dùng cơ chế VFX nào.
2. Nếu chọn Timeline, đặt `VfxMode=tl` và xây dựng nội dung trong `VfxTl`.
3. Chỉ sử dụng cú pháp đã được xác nhận trong parser hiện tại.
4. Phân biệt rõ lớp hình ảnh với logic gameplay: hình projectile không tự tạo đạn gameplay; lớp nền không tự tạo vùng sát thương.
5. Nếu đề xuất thêm vai/lớp mới, ghi là đề xuất chờ thiết kế và triển khai; không đưa vào dữ liệu Move như thể parser đã hỗ trợ.
6. Thực hiện từng Move: cấu hình dữ liệu, chuẩn bị asset và viết `MoTa` sau khi hiệu ứng đã được thống nhất.
7. Không đánh dấu đã kiểm thử nếu chưa chạy thử trong môi trường tương ứng.

## 7. Nguồn code đã đối chiếu

| File | Nội dung |
|---|---|
| `minimongame/Code.js` | Khai báo cột, đọc và chuẩn hóa dữ liệu Move |
| `minimongame/js_core.html` | Nạp dữ liệu Move sang client |
| `minimongame/js_movefx.html` | Parser/thực thi VFX cũ và Flow |
| `minimongame/js_timeline.html` | Parser và bộ chạy Timeline |
| `minimongame/js_battle.html` | Chọn Timeline/Flow trong luồng cast |
| `minimongame/js_draw.html` | Các pass vẽ lớp Timeline |

Nguồn đối chiếu là commit `9ec1cc0bef5329d5924fd7948c59f916dc29475e` trên `main`. Tài liệu không khẳng định implementation Vercel tương đương GAS.
