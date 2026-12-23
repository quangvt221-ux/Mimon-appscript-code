# Move VFX — Canonical Specification

# MINIMON BATTLE — MOVE VFX REFERENCE

- **Tài liệu:** Tổng quan các cơ chế VFX của Move trong GAS
- **Phiên bản:** 1.1
- **Ngày cập nhật:** 15/12/2026
- **Nguồn code đối chiếu:** nhánh `main`, commit `9ec1cc0bef5329d5924fd7948c59f916dc29475e`
- **Phạm vi:** VFX vị trí cũ, VFX Flow và VFX Timeline.
- **Tài liệu chuyên sâu:** `project_knowledge/07_MOVE_VFX_SPEC.md`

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

Timeline là lớp trình bày, nhưng có các mốc `Dame` và `Effect` để đồng bộ thời điểm engine gây sát thương và áp dụng hiệu ứng. Chi tiết cú pháp, lớp C/P/T/G, giới hạn parser và đề xuất lớp H — Projectile Ground Trail nằm trong `project_knowledge/07_MOVE_VFX_SPEC.md`.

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


---

# MINIMON BATTLE — MOVE VFX TIMELINE

- **Tài liệu:** Đặc tả cấu hình và phát triển VFX Timeline cho Move
- **Phiên bản:** 1.1
- **Ngày:** 19/12/2026 (v1.0: 15/12/2026)
- **Phạm vi:** Google Sheet `Move`, cột `VfxMode` và `VfxTl`; chuẩn bị asset và mô tả Move.
- **Code tham chiếu:** GAS, commit `9ec1cc0bef5329d5924fd7948c59f916dc29475e`
- **Trạng thái:** C/P/R/T/G/L đã có trong parser hiện tại. Đề xuất H (vệt/sàn lưu lại dọc đường bay) đã được triển khai dưới tên lớp **L** (mục 6). Re phát lại P/R/T/L (mục 4A). Chưa chạy thử trên game thật cùng asset thật.

> Đây là tài liệu phát triển theo từng Move. Không tự sửa code hoặc mở rộng cú pháp trong Sheet trước khi phần mở rộng được xác nhận và triển khai.

## 1. Nguyên tắc sử dụng Timeline

Để một Move dùng Timeline:

- Đặt `VfxMode = tl`.
- Viết cấu hình các lớp và mốc thời gian vào `VfxTl`.
- `VfxMode=timeline` cũng được backend chấp nhận và chuẩn hóa thành `tl`, nhưng nên dùng thống nhất giá trị `tl` trong Sheet.
- Timeline hợp lệ được ưu tiên hơn Flow trong cùng lượt cast. Khi Timeline được khởi tạo, Flow không được khởi tạo cho lượt cast đó.

Timeline là hệ thống trình bày hình ảnh theo thời gian trận `B.t`, không dùng `setTimeout`. Nó không tự quyết định mục tiêu trúng hoặc tự tính sát thương; riêng các mốc `Dame` và `Effect` có chức năng đồng bộ thời điểm thực thi gameplay.

## 2. Đồng hồ Timeline và CastTime

- `CastTime` là thời gian cast được dùng làm cơ sở cho Timeline.
- Khi bật Timeline nhưng không có `CastTime`, code hiện tại mặc định thời gian cast là 1 giây.
- Thời gian cast được chia thành 10 tick.
- Một tick tương ứng `CastTime / 10`.
- Các lớp có thể có cửa sổ chạy riêng, ví dụ tick 1 đến tick 8.
- Cửa sổ lớp hiện có thể kéo dài tối đa đến tick 30, trong khi mốc gameplay `Dame` và `Effect` không vượt quá tick 10.

Ví dụ: nếu `CastTime=2` giây thì 1 tick tương ứng 0,2 giây. Mốc tick 6 tương ứng 1,2 giây tính từ thời điểm bắt đầu cast theo đồng hồ Timeline.

## 3. Các lớp Timeline hiện được parser hỗ trợ

### 3.1. C — Caster

- Hiển thị hiệu ứng tại Minimon tung chiêu.
- Bám theo vị trí người tung.
- Thường dùng cho tụ năng lượng, hào quang, động tác phát lực hoặc hiệu ứng xuất hiện quanh người tung.

### 3.2. P — Projectile

- Hiển thị hình projectile bay từ người tung đến từng mục tiêu.
- Đây là lớp hình ảnh của projectile trong Timeline; không tự tạo projectile gameplay.
- Có thể dùng modifier xoay theo hướng bay như `/r`.
- Khi Move có nhiều mục tiêu, lớp P được dựng theo từng mục tiêu theo logic Timeline hiện tại.

### 3.3. T — Target

- Hiển thị hiệu ứng tại từng mục tiêu.
- Thường dùng cho va chạm, nổ, tia chớp, vòng sáng hoặc hiệu ứng xuất hiện trên cơ thể mục tiêu.
- Đây là hình ảnh, không tự quyết định mục tiêu có trúng hay không.

### 3.4. G — Ground

- Hiển thị hiệu ứng nền mặt đất.
- Theo code hiện tại, tâm lớp G đặt tại người tung và được vẽ ở pass dưới Minimon.
- Phù hợp với vòng ma pháp, vùng năng lượng, dấu ấn mặt đất hoặc hiệu ứng phủ nền quanh người tung.
- G không tự tạo vùng sát thương hoặc vùng chọn mục tiêu gameplay.

### 3.5. R — Route Trail

- Vệt đường bay: vẽ 4 bản nhỏ dần (cỡ khoảng 56 px) đuổi theo sau đầu projectile dọc đường từ người tung đến từng mục tiêu.
- Đầu của R chạy hết quãng đường đúng trong cửa sổ tick của chính nó; vệt không nằm lại trên sàn.
- Chỉ là hình ảnh. Muốn vệt kéo dài liên tục từ người tung tới mục tiêu thì dùng L (mục 3.6).

### 3.6. L — Lane (dải kéo giãn từ người tung tới mục tiêu)

- Một khung hình dải ngang, kéo giãn theo khoảng cách từ người tung đến từng mục tiêu, xoay theo đường nối hai bên (không cần `/r`).
- Vẽ ở pass nền, dưới Minimon, nằm trên mặt đất; không ép dẹt như G.
- Nếu Timeline có lớp P: dải chỉ dài tới chỗ đầu đạn P đang ở (đuôi dài ra theo P, không bao giờ vượt trước P) rồi giữ nguyên đủ chiều dài đến hết cửa sổ tick của L, mờ dần ở cuối cửa sổ. Khi có nhiều lớp P thì bám theo lớp P đầu tiên trong chuỗi.
- Nếu không có lớp P: dải dài đủ ngay từ đầu cửa sổ.
- `/s` đổi độ dày dải, không đổi chiều dài (chiều dài luôn bằng khoảng cách tới mục tiêu). Cần frame dạng dải ngang (rộng hơn cao).
- Chỉ là hình ảnh: không tạo hitbox, sát thương hay vùng cản. Không vẽ khi người tung tự nhắm vào chính mình.

## 4. Các mốc đồng bộ gameplay

| Mốc | Ý nghĩa |
|---|---|
| `Dame=(n)` | Engine thực hiện mốc gây sát thương tại tick n |
| `Effect=(n)` | Engine thực hiện mốc áp dụng hiệu ứng/trạng thái tại tick n |

Quy tắc đã thấy trong code:

1. Nếu có `Dame`, tick Dame được dùng làm mốc tung đòn.
2. Nếu không có Dame nhưng có Effect, tick Effect được dùng làm mốc tung chiêu.
3. Nếu không có cả hai, mốc tung chiêu mặc định là tick 10.
4. Nếu Effect nằm sau Dame, phần áp dụng hiệu ứng được trì hoãn theo chênh lệch tick.
5. Nếu người tung bị ngắt/hạ trước mốc gameplay tương ứng, Timeline bị hủy theo vòng đời cast.

Không nhầm hiệu ứng hình ảnh T/G với các mốc gameplay Dame/Effect.

## 4A. Re (đòn thêm) và Timeline

Mỗi lần engine đánh thêm theo Re (nhịp 0,25 giây như cũ), Timeline phát lại thêm một lượt gồm các lớp **P, R, T và L** tại mục tiêu đó; mỗi lần Re có đường đạn P riêng bay từ người tung. Lượt phát lại bắt đầu từ tick sớm nhất trong các lớp P/R/T/L; lớp C và G không lặp lại.

Hệ quả cần lưu ý khi thiết kế:
- Mọi lớp T trong chuỗi (kể cả T ở tick muộn) đều được phát lại ở mỗi lần Re, nên hiệu ứng trúng sẽ dày lên khi Re nhiều.
- Một lượt phát dài theo cửa sổ tick × `CastTime/10` (có thể lâu hơn 0,25 giây) nên nhiều lượt chồng nhau; giới hạn 14 lượt cùng lúc (`TL_MAXPLAY`). Muốn đạn nhanh hơn thì giảm `CastTime`.
- Từ v1.1 Re phát lại cả P/R/L; trước đó chỉ phát lại lớp T.

## 5. Cú pháp cấu hình

Các mục được ngăn cách bằng dấu chấm phẩy `;`.

Cấu trúc khái quát:

```text
C=VFX_CODE(start-end);P=VFX_CODE(start-end);T=VFX_CODE(start-end);G=VFX_CODE(start-end);Dame=(tick);Effect=(tick)
```

Một mục lớp gồm:
- Vai lớp: C, P, R, T, G hoặc L theo parser hiện tại. Có thể khai báo nhiều dòng cùng một vai (ví dụ nhiều `T=` với các cửa sổ tick khác nhau để ghép một chuỗi khung tĩnh).
- Mã VFX: mã atlas hoặc Asset ID theo cú pháp parser VFX.
- Cửa sổ tick: `(bắt_đầu-kết_thúc)`.
- Modifier: các modifier mã VFX hợp lệ như `/r`, `/loop`, `/f10`, `/s1.2`.

Modifier dùng chung cho mọi lớp (cú pháp Asset):

| Modifier | Tác dụng |
|---|---|
| `/r` | xoay hình theo hướng bay (P, R); với L luôn tự xoay theo đường nối nên không cần |
| `/s1.5` | tỉ lệ kích thước (mặc định 1,25). Với L: độ dày dải |
| `/sp` | tự xoay tròn |
| `/a90` | xoay lệch góc cố định (độ), ví dụ `/a180` khi hình bay ngược |
| `/o0.5` | độ mờ |
| `/f20` | tốc độ khung hình (khung/giây) |
| `/ox10`, `/oy-5` | dịch vị trí theo trục của hình |
| `/z` | thứ tự lớp vẽ |
| `/loop`, `/once` | lặp luân phiên các khung đã chọn theo fps trong cửa sổ, hoặc chỉ chạy một lượt |

Muốn P có các khung luân phiên (animation xoay vòng) thì dùng `/loop`, ví dụ `P=F002:2-3.2/r/loop/f20(2-8)`. Không có `/loop` thì các khung đã chọn chạy một lượt chia đều trong cửa sổ.

Ví dụ cú pháp có trong chú thích code:

```text
C=F107:1-10.1(0-2);P=F107:1-10.2/r(1-8);T=F107:1-10.3(6-9);G=F107:1-10.4/loop(8-12);Dame=(6);Effect=(7)
```

Diễn giải:
- C xuất hiện sớm trong lúc cast.
- P bay trong khoảng tick 1–8.
- T xuất hiện trên mục tiêu trong khoảng tick 6–9.
- G chạy lặp trên nền trong khoảng tick 8–12.
- Engine gây sát thương ở tick 6.
- Engine áp dụng hiệu ứng ở tick 7.

Đây là ví dụ minh họa cú pháp từ code, không phải cấu hình mặc định cho mọi Move.

## 6. Đề xuất mở rộng lớp H — Projectile Ground Trail

<badge color="success">Đã triển khai ngày 19/12/2026 dưới tên lớp L (xem mục 3.6)</badge>

> Đề xuất dưới đây giữ nguyên làm lịch sử thiết kế. Khi triển khai chọn ký tự `L` thay cho `H` để không trùng với `H` (Hit) của Flow. Các điểm đã chốt: đường thẳng caster–target; sprite kéo giãn và xoay theo đường nối; dài ra theo đầu đạn P và giữ đến hết cửa sổ; vẽ dưới Minimon; một dải cho mỗi mục tiêu; không tạo gameplay. Còn mở: hành vi khi cast bị ngắt (dải theo vòng đời lượt Timeline như các lớp khác: lớp chưa chạy bị hủy, lớp đang chạy mờ dần).

### 6.1. Mục tiêu

Bổ sung lớp `H` cho Timeline để tạo **vệt/sàn năng lượng lưu lại trên mặt đất dọc theo đường bay của projectile**, nối từ vị trí người tung đến vị trí mục tiêu.

Lớp này gần với G ở chỗ được vẽ ở mặt phẳng nền, nhưng khác G về hình học và cách định vị:

| Tiêu chí | G — Ground hiện tại | H — Ground Trail đề xuất |
|---|---|---|
| Hình học | Vùng/hiệu ứng nền có tâm tại người tung | Dải/vệt kéo dài theo đường từ người tung đến mục tiêu |
| Định vị | Một tâm và vùng phủ | Hai đầu mút hoặc một đường path |
| Quan hệ với projectile | Không bắt buộc gắn với đường bay | Gắn với tuyến đường bay của projectile |
| Thời gian | Theo cửa sổ tick được khai báo | Theo cửa sổ tick; cần giữ lại sau khi projectile đi qua |
| Pass vẽ | Dưới Minimon | Đề xuất vẽ cùng pass nền, dưới Minimon |
| Gameplay | Chỉ hình ảnh | Chỉ hình ảnh; không tạo hitbox, sát thương hoặc vùng cản |

### 6.2. Hành vi hình ảnh mong muốn

1. Khi projectile bắt đầu di chuyển, H bắt đầu hình thành dọc theo tuyến đường từ caster đến target.
2. H nối hai đầu tuyến đường bay, không chỉ vẽ một vòng tròn tại caster.
3. Phần vệt phía sau projectile được giữ lại sau khi projectile đi qua, tạo cảm giác năng lượng/đường cháy/vệt băng còn nằm trên sàn.
4. Vệt tồn tại đến hết cửa sổ tick đã cấu hình hoặc đến thời điểm kết thúc được thiết kế.
5. Với nhiều mục tiêu, cần xác định H được tạo riêng theo từng tuyến caster–target hay chỉ theo một tuyến. Đề xuất mặc định: một W cho mỗi mục tiêu thực tế của projectile.
6. H là hình ảnh thuần. Không tự tạo vùng sát thương, hiệu ứng chậm, va chạm hay địa hình gameplay.

### 6.3. Phân biệt H Timeline với H Flow

Trong parser Flow hiện tại, `W` đã được dùng cho hiệu ứng thời tiết toàn sân. Đề xuất H ở tài liệu này thuộc parser Timeline, mang nghĩa Projectile Ground Trail. Trong Flow, `H` hiện là hiệu ứng trúng tại mục tiêu.

Hai vai có thể cùng ký tự vì nằm trong hai ngôn ngữ cấu hình khác nhau, nhưng đây là nguy cơ gây nhầm lẫn khi đọc Sheet và tài liệu. Trước khi triển khai cần quyết định:
- Giữ ký tự `H` trong Timeline và ghi rõ namespace là Timeline; hoặc
- Chọn một ký tự khác để tránh trùng nghĩa với W của Flow.

Chưa thay đổi parser hoặc dữ liệu Move ở giai đoạn này.

### 6.4. Những điểm kỹ thuật cần chốt trước khi code

- **Đường nối:** đường thẳng caster–target hay theo đúng quỹ đạo projectile nếu projectile có đường cong.
- **Hình dạng:** dải có chiều rộng, chuỗi decal lặp, hay sprite kéo giãn.
- **Hướng/biến dạng:** sprite có cần xoay theo vector đường bay và co giãn theo khoảng cách hay không.
- **Thời điểm tạo:** xuất hiện đồng thời khi projectile bay, hay xuất hiện dần phía sau projectile.
- **Thời gian lưu:** giữ đến cuối cửa sổ H, hay có thời gian fade riêng.
- **Đa mục tiêu:** tạo một vệt cho từng mục tiêu hay một vùng chung.
- **Layering:** xác nhận W nằm dưới Minimon và dưới các lớp projectile/target.
- **Hủy cast/miss:** vệt đã tạo có tiếp tục tồn tại hay bị xóa khi cast bị hủy/hụt.
- **Giới hạn parser:** độ dài cấu hình, số lớp H tối đa và giới hạn tick.
- **Tương thích mode:** xác minh từng mode có khởi tạo Timeline và render pass tương ứng.

### 6.5. Nguyên tắc dữ liệu dự kiến

Chưa chốt cú pháp cuối cùng. Không tự ý nhập W vào Sheet trước khi parser hỗ trợ.

Một cấu trúc ý tưởng có thể giữ cùng dạng cửa sổ tick như các lớp khác:

```text
H=VFX_CODE(start-end)
```

Tuy nhiên, cú pháp trên chưa đủ để mô tả đầy đủ hai đầu mút, đường cong, độ rộng và thời gian lưu. Cần chốt mô hình dữ liệu trước khi đưa vào parser.

## 7. Giới hạn parser Timeline hiện tại

Theo code đã đối chiếu:

- Vai được nhận diện: C, P, R, T, G, L.
- Lớp L thay cho H Ground Trail đề xuất. `H` của Flow là vai Hit, thuộc ngôn ngữ cấu hình khác; parser Timeline không nhận `H`.
- `Dame` và `Effect` bị giới hạn tối đa tick 10.
- Cửa sổ lớp phải có kết thúc lớn hơn bắt đầu và không vượt quá `TL_MAXTICK=30`.
- Số lượt hiển thị đồng thời có giới hạn `TL_MAXPLAY=14`.
- Lớp G và L được vẽ ở pass dưới Minimon; C/P/R/T ở pass trên.
- Mỗi khai báo lớp có thể lặp lại cùng vai; không có giới hạn riêng cho số dòng ngoài độ dài tối đa của `VfxTl` (600 ký tự).
- Lỗi cấu hình hoặc tải ảnh cần được bỏ qua an toàn, không làm hỏng gameplay.

Các giới hạn trên mô tả code tại commit tham chiếu; cần rà lại trước khi thay đổi parser.

## 8. Quy trình phát triển từng Move

Mỗi Move được xử lý theo thứ tự:

1. **Đọc dữ liệu:** lấy đúng dòng Move, MoveGuide và các trường liên quan.
2. **Chọn ý đồ hình ảnh:** mô tả diễn biến từ lúc cast đến khi kết thúc.
3. **Lập timeline:** xác định C/P/R/T/G/L và các mốc Dame/Effect.
4. **Chốt cấu hình:** thống nhất `CastTime`, `VfxMode=tl`, `VfxTl` và các mã asset.
5. **Chuẩn bị asset:** xác định frame, kích thước, hướng, màu, layer và thời lượng.
6. **Cập nhật Sheet:** ghi cấu hình đã duyệt vào đúng Move.
7. **Viết `MoTa`:** mô tả đúng cơ chế Move và hiệu ứng đã thống nhất; không biến hiệu ứng hình ảnh thành tác dụng gameplay.
8. **Kiểm tra:** kiểm tra cú pháp, xem trước asset và thử trong mode thực tế. Ghi rõ môi trường và kết quả.

Không cập nhật hàng loạt nhiều Move trước khi hoàn tất một Move mẫu và thống nhất quy chuẩn.

## 9. Checklist cho mỗi Move

- [ ] Đã xác định đúng Move ID và tên.
- [ ] Đã đọc Power, Accuracy, Category, Range, Cooldown, PP, Effect, Target và CastTime.
- [ ] Đã xác nhận Move có dùng Timeline.
- [ ] Đã phân biệt hiệu ứng hình ảnh và tác dụng gameplay.
- [ ] Các lớp C/P/R/T/G/L có cửa sổ tick hợp lệ.
- [ ] Mốc Dame/Effect đúng với thời điểm gameplay mong muốn.
- [ ] Mã VFX và Asset ID tồn tại.
- [ ] Nếu dùng L: frame là dải ngang; đã xác nhận L không vượt trước P và hướng đúng (`/a180` nếu ngược).
- [ ] Nếu Move có Re: đã cân nhắc các lớp P/R/T/L lặp ở mỗi lần Re.
- [ ] Đã kiểm tra trường hợp nhiều mục tiêu, miss và cast bị ngắt nếu có liên quan.
- [ ] `MoTa` khớp với dữ liệu và hành vi thực tế.
- [ ] Đã ghi trạng thái kiểm thử; không đánh dấu tested khi chưa chạy.

## 10. Nhật ký phiên bản

| Phiên bản | Nội dung |
|---|---|
| 1.0 | Tạo đặc tả nền cho Timeline; tách rõ hiện trạng C/P/T/G và đề xuất H — Projectile Ground Trail. |
| 1.1 | Ghi nhận lớp R; thêm lớp L (triển khai đề xuất H, dài ra theo đầu đạn P); Re phát lại P/R/T/L; bảng modifier (`/loop`, `/f`, `/a`, `/s`...); ví dụ Ice Blade (SM003). Chưa chạy thử trên game thật. |


## 11. Ví dụ áp dụng — Wet Ball (MV037)

**Dữ liệu gốc đọc từ Google Sheet `Minimon` → tab `Move`:**

| Trường | Giá trị hiện tại |
|---|---|
| ID / Tên | `MV037` / `Wet Ball` |
| Hệ / Power / Accuracy | Water / 60 / 90 |
| Category / Range / Target | Physical / 10 / Single |
| Cooldown / PP / Priority | 10 / 15 / 0 |
| Effect | `spe-2%50` — giảm 2 bậc SPE với tỷ lệ 50% theo MoveGuide |
| MoTa | `Bóng nước khổng lồ` |
| VfxFlow hiện tại | `M=F108:1-6.7` |
| VfxHit hiện tại | `F108:1-6.7` |
| VfxMode / VfxTl | Đang trống |

**Asset F108** trong tab `Asset`: 6 cột × 9 hàng, 54 frame, mỗi frame 128×128, 12 FPS. Mô tả các hàng: 1 Cast; 2 Projectile core; 3 Projectile trail; 4 Impact S; 5 Impact H; 6 Slash; 7 Punch; 8 Heal; 9 Drain.

**Hướng hình ảnh đề xuất để làm mẫu:** bóng nước được tạo ở phía người tung, bay thành một quả cầu nước rõ hình, để lại vệt nước dọc đường bay, sau đó vỡ thành splash khi chạm mục tiêu. Vệt H Ground Trail là lớp mới cần triển khai parser; không được ghi vào Sheet ở trạng thái hiện tại.

**Bản nháp Timeline để thảo luận (chưa ghi vào Sheet, chưa chạy được vì H Ground Trail chưa có trong parser):**

```text
C=F108:1-6.1(0-2);P=F108:1-6.2/r(2-8);H=F108:1-6.3(2-9);T=F108:1-6.5(8-10);Dame=(8);Effect=(8)
```

- C dùng hàng 1 — Cast.
- P dùng hàng 2 — Projectile core.
- H dự kiến dùng hàng 3 — Projectile trail, nhưng cần code xử lý như vệt nền nối caster–target và lưu lại sau projectile.
- T dùng hàng 5 — Impact H.
- Dame/Effect đang đặt cùng tick 8 như phương án nháp; cần xác nhận theo thời lượng cast thực tế và cảm giác đòn đánh.

**Lưu ý:** Hàng 3 trong Asset F108 được mô tả là Projectile trail; mô tả này chưa chứng minh sprite có thể kéo giãn/ghép thành dải sàn. Cần xem trực tiếp asset trước khi chốt dùng cho H Ground Trail. Hàng 7 đang được cấu hình ở Flow/legacy hiện tại với ý nghĩa Punch, không nên tự động giữ lại khi chuyển Timeline.

## 12. Ví dụ áp dụng — Ice Blade (SM003), asset F002

Asset `F002` (vfx002): 6 cột × 7 hàng. Hàng 1 nắm đấm theo hệ, 2 đạn tím, 3 lốc xoáy, 4 sóng nước, 5 gai băng, 6 hố đen, 7 trụ ánh sáng. Ý đồ: vệt nước kéo dài từ người tung tới mục tiêu đến hết tick 9, gai băng mọc tại mục tiêu.

```text
P=F002:6.4/r(0-6);L=F002:6.4(0-9);T=F002:1-6.5/s2(6-9);Dame=(5)
```

- P: khung nước (hàng 4, cột 6) bay từ người tung đến mục tiêu trong tick 0–6.
- L: dải nước cùng khung, dài ra theo đầu P rồi giữ đến tick 9, nằm dưới Minimon.
- T: gai băng (hàng 5) mọc tại mục tiêu tick 6–9, phóng to gấp đôi.
- Dame ở tick 5 (trước khi P tới mục tiêu ở tick 6; chỉnh nếu muốn sát thương trùng lúc gai mọc).

Trạng thái: bản nháp, chưa ghi vào Sheet, chưa chạy thử với ảnh thật. Kiểm tra bằng Node với giả lập vẽ: L không vượt trước P, mờ dần cuối cửa sổ, biến mất sau tick 9.
