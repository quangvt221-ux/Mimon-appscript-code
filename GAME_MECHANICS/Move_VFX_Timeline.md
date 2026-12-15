# MINIMON BATTLE — MOVE VFX TIMELINE

- **Tài liệu:** Đặc tả cấu hình và phát triển VFX Timeline cho Move
- **Phiên bản:** 1.0 — bản đặc tả nền
- **Ngày:** 15/12/2026
- **Phạm vi:** Google Sheet `Move`, cột `VfxMode` và `VfxTl`; chuẩn bị asset và mô tả Move.
- **Code tham chiếu:** GAS, commit `9ec1cc0bef5329d5924fd7948c59f916dc29475e`
- **Trạng thái:** C/P/T/G đã có trong parser hiện tại; H (đường/sàn lưu lại của projectile) là đề xuất mới, chưa được code hỗ trợ.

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

## 5. Cú pháp cấu hình

Các mục được ngăn cách bằng dấu chấm phẩy `;`.

Cấu trúc khái quát:

```text
C=VFX_CODE(start-end);P=VFX_CODE(start-end);T=VFX_CODE(start-end);G=VFX_CODE(start-end);Dame=(tick);Effect=(tick)
```

Một mục lớp gồm:
- Vai lớp: C, P, T hoặc G theo parser hiện tại.
- Mã VFX: mã atlas hoặc Asset ID theo cú pháp parser VFX.
- Cửa sổ tick: `(bắt_đầu-kết_thúc)`.
- Modifier: các modifier mã VFX hợp lệ như `/r`, `/loop`, `/f10`, `/s1.2`.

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

<badge color="warning">Đề xuất — chưa được triển khai</badge>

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

- Vai được nhận diện: C, P, T, G.
- Chưa có vai H cho Ground Trail trong parser Timeline. `H` của Flow là vai Hit, thuộc ngôn ngữ cấu hình khác.
- `Dame` và `Effect` bị giới hạn tối đa tick 10.
- Cửa sổ lớp phải có kết thúc lớn hơn bắt đầu và không vượt quá `TL_MAXTICK=30`.
- Số lượt hiển thị đồng thời có giới hạn `TL_MAXPLAY=14`.
- Lớp G được vẽ ở pass dưới Minimon; C/P/T ở pass trên.
- Lỗi cấu hình hoặc tải ảnh cần được bỏ qua an toàn, không làm hỏng gameplay.

Các giới hạn trên mô tả code tại commit tham chiếu; cần rà lại trước khi thay đổi parser.

## 8. Quy trình phát triển từng Move

Mỗi Move được xử lý theo thứ tự:

1. **Đọc dữ liệu:** lấy đúng dòng Move, MoveGuide và các trường liên quan.
2. **Chọn ý đồ hình ảnh:** mô tả diễn biến từ lúc cast đến khi kết thúc.
3. **Lập timeline:** xác định C/P/T/G và các mốc Dame/Effect; H chỉ dùng sau khi được triển khai.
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
- [ ] Các lớp C/P/T/G có cửa sổ tick hợp lệ.
- [ ] Mốc Dame/Effect đúng với thời điểm gameplay mong muốn.
- [ ] Mã VFX và Asset ID tồn tại.
- [ ] Không dùng H Ground Trail khi parser chưa hỗ trợ.
- [ ] Đã kiểm tra trường hợp nhiều mục tiêu, miss và cast bị ngắt nếu có liên quan.
- [ ] `MoTa` khớp với dữ liệu và hành vi thực tế.
- [ ] Đã ghi trạng thái kiểm thử; không đánh dấu tested khi chưa chạy.

## 10. Nhật ký phiên bản

| Phiên bản | Nội dung |
|---|---|
| 1.0 | Tạo đặc tả nền cho Timeline; tách rõ hiện trạng C/P/T/G và đề xuất H — Projectile Ground Trail. |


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
