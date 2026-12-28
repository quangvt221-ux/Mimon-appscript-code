# Cấu hình thi triển chiêu cho Đấu trực tiếp (1vs1)

Đấu trực tiếp đang chạy mô phỏng phía trình duyệt, dùng engine chiến đấu chung. Người chơi Apps Script và Vercel dùng chung catalog Move từ Google Sheet; dữ liệu tài khoản và kho Minimon vẫn tách riêng.

## Cấu hình trong tab `Config`

| Key | Mặc định | Ý nghĩa |
|---|---:|---|
| `ActionMoveCdMul` | `0.35` | Nhân cooldown trong Đấu trực tiếp: `Move.Cooldown × hệ số × điều chỉnh theo SPE`. Giới hạn hợp lệ 0.1–1.0. |
| `ActionTackleSec` | `1.5` | Cooldown riêng cho đòn Đánh/Tackle của hai bên trong Đấu trực tiếp, giới hạn 1–2 giây. |

Hai key này chỉ áp dụng khi `B.act` đang hoạt động; các mode chiến đấu khác tiếp tục dùng `ArenaMoveCdMul`, `ArenaTackleSec` và `ArenaFoeTackleSec`.

## Metadata mới trong tab `Move`

| Cột | Giá trị | Ý nghĩa trong Đấu trực tiếp |
|---|---|---|
| `ActionType` | `aoe` | Đánh tất cả đối thủ trong tầm; có thể kết hợp `Target=AoE` để dùng logic diện rộng chuẩn. |
|  | `sure` | Tự chọn mục tiêu đang đấu và chắc chắn trúng, bỏ qua né và Accuracy. |
|  | `projectile` | Bắn theo hướng mục tiêu tại lúc phóng; có thể né. Tốc độ lấy từ `ActionSpeed`, mặc định 430 px/giây. |
|  | `position` | Niệm tại vị trí mục tiêu khi bắt đầu; mục tiêu có thể chạy/né khỏi vùng trước lúc nổ. |
|  | `melee` | Đòn cận chiến trong tầm; không bị né bằng Dash. |
|  | `special` | Dùng các hiệu ứng sẵn có như `hidden`, `move` và `push`. |
| `ActionSpeed` | số dương | Tốc độ bay px/giây cho `projectile`; để trống dùng tốc độ mặc định. |
| `ActionRadius` | số dương | Bán kính vùng nổ px cho `position`; để trống thì dùng 25% tầm chiêu, tối thiểu 36 px. |

## Giá trị đã đề xuất cho catalog Move

Ba cột đã được điền cho 191 move bằng công thức trong hàng đầu của mỗi cột metadata; công thức tự lan theo các dòng move hiện có và mới. Không nhập đè từng ô ở dưới nếu vẫn muốn giữ tự động phân loại. Kết quả hiện tại:

| `ActionType` | Số move | Quy tắc gán |
|---|---:|---|
| `melee` | 52 | Mặc định cho mục tiêu đơn có `Range < 30`; gồm các move tầm 0. |
| `aoe` | 40 | `Target=AoE`. |
| `projectile` | 55 | Move đơn có `Range >= 30`, trừ move được nhận diện là `special` hoặc `position`. |
| `position` | 1 | `CastTime >= 1`, `Range <= 60`, không có `ProjFxId`/`VfxProj`, không phải Self/AoE. Slow Cut dùng bán kính 50 px. |
| `special` | 14 | `Effect` có `hidden`, `push`, `behind` hoặc mã di chuyển dạng `move<number>`. |
| để trống | 29 | `Target=Self`; dùng nhánh hỗ trợ Self vốn có. |

Không tự gán `sure`: metadata hiện có không đủ bằng chứng để khẳng định move nào bỏ qua Accuracy và né. Chỉ dùng `sure` khi thiết kế gameplay xác nhận move đó chắc chắn trúng. Tốc độ đạn gán theo `Range`: đến 60 là 550 px/s, 61–150 là 430 px/s, trên 150 là 350 px/s. `ActionRadius` chỉ điền cho move `position`; các kiểu khác để trống.

Đây là phân loại khởi điểm dựa vào Target, Range, Effect, CastTime và VFX; hãy rà lại các move có mô tả đặc biệt trước khi đổi quy tắc hoặc thêm ngoại lệ. Các công thức được Sheet tính và API đọc dưới dạng giá trị đã tính; code nhận các chuỗi enum viết thường trong bảng trên.

## Luật trận 1vs1

- Mở trận mọi chiêu (cả hai bên) phải hồi trước.
- Sự kiện sân đấu như Champion: `GcPhaseSec` giây yên → `GcPhaseSec` giây sự kiện (bốc không lặp trong 7 sự kiện). Không kèm thời tiết, không dùng `GcDmgMul`.
- Lối đánh của bot theo `Range_basic`: `<=30` áp sát, `<100` rỉa, còn lại pháp sư. Quá 60 giây không gây sát thương thì rỉa / pháp sư chuyển sang áp sát.
- Minimon đã đấu bị khoá 24 giờ. Hòa được hoàn lượt (vẫn khoá).

## Điều khiển 1vs1

- Đang niệm hoặc tung chiêu thì không bị hủy bởi hướng di chuyển; hướng bàn phím được giữ và tiếp tục sau khi chiêu hoàn tất. Click di chuyển bị bỏ qua trong lúc đang niệm.
- Máy tính: WASD/mũi tên để di chuyển, click trái lên sân để chạy tới điểm đó, `U` bật/tắt `Auto Skill`, `K`/`L` dùng hai chiêu, `J` đánh thường, `Space` né.
- `Auto Skill` dùng chiêu đã hồi khi mục tiêu nằm trong tầm; với `melee`, `sure`, `position`, tự áp sát trước nếu ngoài tầm. Nếu cả hai chiêu đều sẵn sàng, ưu tiên ô chiêu thứ nhất.
- Khi người chơi yêu cầu một chiêu `melee`, `sure` hoặc `position` ngoài tầm, nhân vật khóa thao tác khác và tự đuổi theo mục tiêu. Đếm tối đa 3 giây; nếu vẫn chưa vào tầm, thao tác áp sát tự kết thúc, không tiêu hao cooldown chiêu. Có thể bấm lại để thử tiếp. Nếu vào tầm nhưng đang bị hiệu ứng chặn, vẫn chờ trong giới hạn 3 giây.
- Việc áp sát không thể hủy bằng di chuyển, né hoặc lệnh chiêu khác; nút thoát trận vẫn hoạt động. Cooldown chỉ bắt đầu khi thực sự tung chiêu trong tầm.

Để giữ tương thích, chiêu chưa có `ActionType` tiếp tục dùng luật cũ: `Target=AoE`, đạn theo `Range`, thời gian niệm theo `CastTime` và hiệu ứng theo `Effect`. `ActionType` không làm thay đổi mode khác.

## Files thực thi

- `minimongame/js_action.html`: input, né, bot, telegraph và đạn của trận 1vs1.
- `minimongame/js_battle.html`: nhánh hit/cast áp dụng `ActionType` cho **1vs1** (`B.act`).
- `minimongame/js_tsengine.html`, `minimongame/Tsengine.js`: xử lý `StaticRange` mới cho **Chiến thuật** (mode Static) và **Tháp thủ**. Dungeon (`js_dungeon.html`) không đọc `StaticRange`.
- `minimongame/Code.js`, `minimongame/Players.js`, `minimongame/SetupSheet.js`: đọc cột Move và cấu hình Apps Script.
- `vercel-app/src/lib/google-sheets.ts`, `vercel-app/src/app/api/call/route.ts`: đưa catalog/config chung vào frontend Vercel.

## `StaticRange` mới (Chiến thuật và Tháp thủ)

Cú pháp: `<Phạm vi><R>-<Đối tượng>` (nếu không có hậu tố thì mặc định là **Single**).

- **Phạm vi:** `A` (Hình thoi), `B` (Hình vuông), `C` (Dấu cộng), `D` (Nhân chéo), `E` (Viền vuông), `F` (Toàn bản đồ). *(Đã bỏ `G`)*
- **Đối tượng:**
  - `S`: Self (chỉ bản thân)
  - `D`: Double (mục tiêu chọn + 1 đối thủ ngẫu nhiên trong phạm vi; không tính lại độ chính xác cho mục tiêu thứ 2, bỏ qua mục tiêu đang ẩn thân, vẫn áp dụng khiên/mirror)
  - `O`: AoE (toàn bộ phạm vi)
  - `L`: Line (tâm ô cách tia thẳng `<= 1` ô mỗi bên, đi hết phạm vi)
  - `Q`: Beam (tâm ô cách tia thẳng `<= 2` ô mỗi bên; với `F` đi hết bản đồ; với `E` chỉ tác động các ô thuộc viền `E`)
  - `P` / `PP` / `PPP`: Splash hình thoi (`A1` / `A2` / `A3` quanh ô chọn)
  - `M` / `MM` / `MMM`: Megablast hình vuông (`B1` / `B2` / `B3` quanh ô chọn)
