# HPBAR – Thanh máu chuẩn UI (giao diện dùng chung)

Cập nhật lần cuối: 2026-12-12 · Task: MIN-004 (tạm thời, chờ chủ dự án xác nhận ID)

File nguồn: `minimongame/js_hpbar.html` (global `HpBar`). Nằm trong frontend nguồn chung, nên **cả Apps Script lẫn build Vercel đều dùng**. Không sửa `vercel-app/public/game.html`; sửa nguồn rồi build lại.

## Phạm vi áp dụng

| Chế độ | Áp dụng | Nơi gọi |
|---|---|---|
| Phiêu lưu | Có, cả thanh mình và đối thủ | `js_rpg.html`: `rgBar()`, `rgSetInfo()` |
| Đấu trực tiếp 1vs1 | Có. Thanh mình đổi màu theo %; thanh đối thủ giữ màu đỏ riêng, căn phải | `js_action.html`: `hud()`, `begin()`, hằng `HPO` |
| Đấu trường, Raid, Dungeon, Endless, Global Champion, Chiến thuật, Tháp thủ | **Không** (nhiều đơn vị, thanh máu vẽ trên canvas trong `js_draw.html`) | — |

Chỉ dùng module này cho chế độ có đúng 1 Minimon của người chơi và thanh máu là phần tử DOM. Không gắn vào thanh máu canvas dùng chung.

## Cơ chế

| # | Cơ chế | Cách thực hiện |
|---|---|---|
| 1 | Tụt từ từ | `shown = lerp(shown, hp, 6·dt)` (hệ số kẹp ≤ 1) |
| 2 | Vệt máu vừa mất | Đứng yên 0,45s, sau đó `lost = lerp(lost, shown, 5·dt)`; trúng đòn mới thì đợi lại |
| 3 | Rung và nháy | Rung 12px trong 0,2s (giảm dần) + nháy sáng (`brightness`) |
| 4 | Đấm nảy | `scale.y` = 1,3 rồi lò xo về 1,0 (hơi lún dưới 1 rồi ổn định) |
| 5 | Số sát thương | `-dmg` bay ra từ mép thanh |
| 6 | Đổi màu | Theo phần trăm đang hiển thị: trên 0,6 xanh; trên 0,3 vàng; còn lại đỏ |
| 7 | Hồi máu | `+heal` và 7 tia sáng ở mép thanh; vệt máu bị xóa ngay |
| 8 | Lớp máu phụ (Armor) | Lớp giáp (`armorHp`) là dải mỏng màu `#5ad1ff`, không che HP: nằm phía trên thanh (canvas) hoặc 38% trên của thanh (DOM); sát thương trừ vào Armor trước rồi mới trừ vào HP |
| 9 | Miễn nhiễm sát thương | Tạo viền màu bo quanh thanh máu (`shield`: `#68d8ff`, `mirror`: `#d6f0ff`, `hidden`: `#b39ddb`); khi bị tấn công không giảm máu, thanh máu rung nhẹ (`HpBar.block`, canvas: `u.immuneShakeT`) |
| 10 | Vạch chia | Mỗi đoạn = 25 HP, gấp đôi (50, 100, 200...) cho đến khi còn tối đa 8 đoạn |

Điều chỉnh thêm (ngoài mô tả gốc):
- Đòn dưới 10% máu tối đa rung, nảy, nháy nhẹ hơn theo tỉ lệ, tối thiểu 40%.
- Thay đổi dưới 0,5 HP chỉ tụt mượt, không có hiệu ứng.
- `prefers-reduced-motion`: bỏ rung, nảy, nháy và tia sáng; vẫn giữ tụt mượt và chữ nổi.
- Số HP viết bằng chữ (ví dụ `HP 50/100`) vẫn hiện **giá trị thật ngay lập tức**, không đếm lùi theo thanh.

## API

```js
HpBar.set(fill, hp, maxhp, opts)    // gọi mỗi khi HP đổi; gọi lặp mỗi frame cũng được
HpBar.reset(fill, hp, maxhp, opts)  // đặt thẳng, không hiệu ứng (đơn vị mới / vào trận mới)
HpBar.cfg                           // toàn bộ thông số chỉnh tay
```

`opts`: `color` (đổi màu theo %), `right` (thanh căn phải), `dir` (-1 chữ bay lên, 1 bay xuống), `text` (hiện số), `snap` (đặt thẳng như `reset`), `armor` (lượng giáp), `immune` (màu viền, `''` = tắt).

`HpBar.block(fill)`: rung nhẹ khi bị đánh lúc đang miễn nhiễm.

Hợp đồng DOM:
- `fill` là thẻ `<i>` nằm trong thanh nền; thanh nền = cha của `fill`; khung chứa = cha của thanh nền.
- Module tự thêm class `hpb-track`, `hpb-fill`, một phần tử `hpb-l` cho vệt máu, và đặt khung chứa `position:relative` nếu đang là `static`.
- Trạng thái gắn vào chính thẻ `fill`. Nếu giao diện dựng lại DOM, trạng thái cũ tự bỏ và lần `set` đầu của thẻ mới đặt thẳng giá trị, không hiệu ứng.
- Vòng lặp `requestAnimationFrame` chỉ chạy khi có thanh đang chuyển động, tự dừng khi yên.

## Quy tắc khi dùng cho chế độ mới

1. Khi **đổi sang đơn vị mới** (đối thủ mới, trận mới) phải dùng `reset` hoặc `set(..., {snap:true})`, nếu không sẽ thấy hiệu ứng hồi máu giả.
2. Không để CSS cũ có `transition: width` trên `fill`; module đã ghi đè `transition:none` cho `.hpb-track>i.hpb-fill`.
3. Muốn màu thanh riêng (như đối thủ 1vs1) thì để `color:false` và để CSS cũ quyết định màu.
4. Giữ ES5, không dùng chuỗi `<?` trong file (Apps Script HtmlService), không dùng `</script>` bên trong chuỗi.
5. Thêm tham số mới vào `HpBar.cfg`; không hard-code số trong chế độ gọi.

## Cách kiểm tra đã dùng

- `node --check` cho `js_hpbar`, `js_action`, `js_rpg`.
- Chạy module bằng jsdom với đồng hồ khung hình giả (31 kiểm tra: tụt từ từ, vệt máu đợi 0,45s, biên độ rung ≤ 12px, scale.y đỉnh ≈ 1,29, ngưỡng màu, hồi máu, snap, căn phải, giảm chuyển động, thanh bị gỡ khỏi DOM, giới hạn chữ nổi). Kết quả 31/31 PASS. Script test không nằm trong repository.
- **Chưa kiểm tra** vị trí và cảm giác hiệu ứng trên màn hình thật (jsdom không có layout).
