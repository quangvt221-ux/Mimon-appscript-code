# MINIMON BATTLE — HƯỚNG DẪN SỬ DỤNG VÀ CẬP NHẬT TÀI LIỆU MOVE EFFECT

- **Tài liệu:** Hướng dẫn tra cứu, bổ sung và kiểm chứng mã `Move.Effect`
- **Phiên bản:** 1.1
- **Phạm vi:** Hiệu ứng tăng/giảm chỉ số và nhóm trạng thái phòng thủ/sát thương liên quan (Shield, Reflect).
- **Tài liệu đi kèm:** `12B_MOVE_EFFECT_CATALOG.md`

## 1. Mục đích và cách sử dụng

Bộ tài liệu Move Effect được tách thành hai phần:

| File | Dùng để làm gì? | Đối tượng sử dụng |
|---|---|---|
| `12A_MOVE_EFFECT_GUIDE.md` | Hướng dẫn cấu trúc, cách đọc, quy ước xác minh và cách cập nhật | Người phát triển, người kiểm tra và AI cộng tác |
| `12B_MOVE_EFFECT_CATALOG.md` | Tra cứu ý nghĩa, cú pháp, công thức, giới hạn, ví dụ và phạm vi hỗ trợ của từng mã Effect | Người thiết kế game, người quản trị dữ liệu, người đọc tài liệu và người phát triển |

Người chỉ cần tra cứu cách một hiệu ứng hoạt động có thể đọc trực tiếp file Catalog. Không cần đọc hướng dẫn kỹ thuật này trước.

## 2. Nguyên tắc nguồn thông tin

Khi bổ sung hoặc sửa nội dung, phải phân biệt rõ:

1. **MoveGuide:** Quy tắc/cú pháp được ghi trong Google Sheet `MoveGuide`.
2. **Move:** Các chuỗi Effect thực tế đang được sử dụng trong Google Sheet `Move`.
3. **Code:** Hành vi thực tế được triển khai trong mã nguồn.
4. **Quyết định thiết kế:** Quy tắc đã được chủ dự án xác nhận.
5. **Kiểm thử:** Kết quả thực sự đã chạy, kèm môi trường và bằng chứng.

Không tự coi các nguồn trên là tương đương. Nếu chúng khác nhau, ghi rõ điểm khác biệt và trạng thái cần xác minh; không âm thầm sửa cho khớp.

## 3. Quy ước trạng thái

| Trạng thái | Ý nghĩa |
|---|---|
| `CONFIRMED` | Có nội dung rõ ràng trong tài liệu thiết kế hoặc quyết định đã được xác nhận. Phải ghi nguồn. |
| `IMPLEMENTED` | Đã tìm thấy đường triển khai trong code. Không đồng nghĩa đã kiểm thử gameplay. |
| `UNIT-TESTED` | Có unit test thực sự chạy và có kết quả. Ghi số lượng test hoặc đường dẫn bằng chứng nếu có. |
| `GALLERY-TESTED` | Đã thử trong Gallery/môi trường xem trước. Không thay thế gameplay test. |
| `GAMEPLAY-TESTED` | Đã kiểm tra trong trận thực tế của đúng chế độ. Ghi mode, phiên bản và kết quả. |
| `NEEDS TRACE` | Đã thấy một phần code nhưng chưa lần đủ đường thực thi. |
| `UNKNOWN` | Chưa có đủ bằng chứng để kết luận. |
| `NOT IMPLEMENTED` | Đã xác minh code chưa triển khai chức năng trong phạm vi được nêu. |
| `NOT APPLICABLE` | Hiệu ứng không áp dụng cho chế độ đó theo thiết kế đã xác nhận. |

Không dùng `IMPLEMENTED` thay cho `TESTED`. Không dùng kết quả Gallery để kết luận gameplay đã đạt.

## 4. Cấu trúc bắt buộc cho mỗi mã Effect

Mỗi mã trong Catalog cần có các nội dung sau:

1. **Tên dễ hiểu:** Tên tiếng Việt và tên/viết tắt tiếng Anh nếu có.
2. **Mã và cú pháp:** Viết đúng chính tả, phân biệt chữ hoa/thường nếu parser có quy định.
3. **Ý nghĩa:** Giải thích ngắn gọn mã làm gì trong trận đấu.
4. **Cách tính:** Công thức, đơn vị và ví dụ số cụ thể.
5. **Giới hạn:** Min/max, giới hạn cộng dồn, số tầng hoặc trần hiệu ứng.
6. **Thời hạn:** Mặc định, cách ghi thời hạn, điều kiện hết hạn và làm mới.
7. **Đối tượng/phạm vi:** Người tung, mục tiêu, đồng minh, tất cả đơn vị hoặc phạm vi khác.
8. **Tương tác:** Các Effect, trạng thái, Ability hoặc cơ chế có liên quan.
9. **Khác biệt theo chế độ:** Nêu rõ Arena, 1vs1, Champion, RPG, Static/TS, TD, Dungeon, Gallery và Vercel khi có bằng chứng.
10. **Ví dụ:** Ví dụ cú pháp và diễn giải bằng ngôn ngữ thông thường.
11. **Lưu ý cho người thiết kế:** Trường hợp dễ dùng sai hoặc cần cân nhắc khi tạo Move.
12. **Nguồn và trạng thái:** Sheet, file code, commit/SHA, test hoặc quyết định làm căn cứ.

Không để công thức hoặc thuật ngữ nội bộ đứng riêng mà thiếu lời giải thích dễ hiểu cho người đọc thông thường.

## 5. Quy tắc trình bày để người đọc dễ tra cứu

- Viết tên hiệu ứng bằng tiếng Việt trước; mã kỹ thuật đặt trong dấu code.
- Mỗi mã Effect có một mục riêng, cùng một bố cục để dễ so sánh.
- Giải thích ý nghĩa trước, công thức kỹ thuật sau.
- Khi có công thức, phải có ít nhất một ví dụ tính ra kết quả.
- Phân biệt rõ **bậc**, **điểm cộng trực tiếp**, **phần trăm**, **giây**, **lượt** và **tỷ lệ kích hoạt**.
- Dùng bảng cho nội dung so sánh; dùng đoạn văn ngắn để giải thích cơ chế.
- Các chế độ chưa xác minh phải ghi `Chưa xác minh`, không để ô trống khiến người đọc hiểu nhầm là có hỗ trợ.
- Không đưa thông tin nội bộ không cần thiết vào phần giải thích dành cho người đọc; tên hàm/file code đặt trong phần nguồn kỹ thuật.

## 6. Quy trình cập nhật khi thêm hiệu ứng

1. Đọc dòng tương ứng trong `MoveGuide`.
2. Lọc toàn bộ các dòng `Move` đang sử dụng mã đó và các biến thể cú pháp.
3. Tìm parser để xác định mã được nhận diện và chuẩn hóa như thế nào.
4. Tìm hàm áp dụng hiệu ứng và hàm tính toán có liên quan.
5. Truy vết từng chế độ; không suy rộng từ engine dùng chung nếu chưa xác minh đường gọi.
6. Kiểm tra GAS và Vercel riêng biệt.
7. Ghi nhận test hiện có; nếu chưa chạy thì đánh dấu `NOT RUN`/`UNKNOWN`.
8. Cập nhật Catalog và nhật ký phiên bản.
9. Nếu phát hiện khác biệt giữa MoveGuide, Move và code, ghi thành mục cần xử lý; không tự sửa dữ liệu hoặc code.

## 7. Quy tắc phân biệt các khái niệm

| Khái niệm | Cách hiểu |
|---|---|
| Bậc hiệu ứng | Mức tăng/giảm theo nấc, ví dụ `atk+2`. |
| Điểm cộng trực tiếp | Giá trị cộng thẳng vào chỉ số hoặc đại lượng được mô tả, ví dụ `crit+10p`. |
| Tỷ lệ kích hoạt | Xác suất hiệu ứng được áp dụng, thường thể hiện bằng `%`. |
| Thời hạn | Thời gian hiệu ứng tồn tại; đơn vị có thể là giây hoặc lượt tùy chế độ. |
| Cộng dồn | Nhiều lần áp dụng làm tăng cường độ/tầng hiệu ứng. |
| Làm mới thời hạn | Áp dụng lại làm thay đổi thời gian tồn tại nhưng không nhất thiết tăng cường độ. |
| Phạm vi mục tiêu | Ai nhận hiệu ứng: bản thân, mục tiêu, đồng minh, tất cả hoặc nhóm khác. |

## 8. Phạm vi danh mục

Catalog được mở rộng từng nhóm để tránh trộn lẫn các cơ chế khác nhau. Nhóm hiện tại là tăng/giảm chỉ số:

- `atk` — Tấn công vật lý
- `def` — Phòng thủ vật lý
- `satk` — Tấn công đặc biệt
- `sdef` — Phòng thủ đặc biệt
- `spe` — Tốc độ
- `acc` — Chính xác
- `eva` — Né tránh
- `crit` — Tỷ lệ chí mạng

Danh sách trên là phạm vi của đợt tài liệu hiện tại, không khẳng định đây là toàn bộ mã Effect của game.

## 9. Nguồn dữ liệu và lịch sử

Nguồn ban đầu của Catalog hiện tại gồm Google Sheet `Minimon` (`MoveGuide`, `Move`) và repository `quangvt221-ux/Mimon-appscript-code`. Các SHA, file và giới hạn xác minh cụ thể được ghi trong Catalog.

Khi cập nhật dữ liệu, phải ghi ngày đối chiếu mới và commit/SHA tương ứng. Không coi thông tin cũ là bằng chứng cho phiên bản code mới nếu chưa rà soát lại.


## 10. Nhóm trạng thái phòng thủ và phản sát thương

Từ phiên bản 1.1, tài liệu Move Effect mở rộng thêm hai cơ chế có ảnh hưởng trực tiếp đến Damage System:

- `shield`: trạng thái chặn toàn bộ sát thương trong thời hạn.
- `reflect`: trạng thái phản lại một tỷ lệ sát thương nhận vào, tạo một Fixed Damage Request riêng.

Khi cập nhật các mã này, phải đối chiếu đồng thời:
1. Cú pháp trong MoveGuide và các chuỗi Move thực tế.
2. Parser trong `js_status.html` (Arena/1vs1/Champion) và `Rpgengine.js` / `js_rpgengine.html` (RPG và engine dùng chung).
3. Đường Damage trong Tactical/TD và Dungeon.
4. Quyết định Owner tại `DAMAGE_SYSTEM_DECISIONS.md` và contract tại `DAMAGE_SYSTEM_CORE_CONTRACT.md`.

### Quy tắc đã được Owner phê duyệt

- Shield là trạng thái chặn toàn phần, không phải lớp Armor, không có Shield HP và không bị tiêu hao sau mỗi hit.
- `shield&5` hoặc `shield@self&5` biểu thị thời hạn 5 giây. Adapter từng Mode phải quy đổi thời gian đúng; không tự chuyển thành 5 lượt.
- Khi Shield đang hoạt động, mọi Damage Request đều bị chặn, kể cả Fixed/True Damage và sát thương tự gây. Không trừ HP, không đi tiếp sang Armor và không chạy hiệu ứng phụ phụ thuộc HP Lost.
- Reflect Basis là Damage sau Shield, trước Armor. Nếu Shield chặn đòn gốc thì Reflect Basis bằng 0.
- Reflect tạo Fixed Damage Request; Fixed Damage không được Reflect tiếp. Request Reflect vẫn phải chịu Shield của mục tiêu nhận.

### Quy tắc ghi nhận trạng thái

Luôn phân biệt:
- `CONFIRMED`: quyết định thiết kế đã được Owner chốt.
- `IMPLEMENTED`: đã tìm thấy code thực thi; chưa đồng nghĩa đã đúng với quyết định mới.
- `TESTED`: chỉ ghi khi có bằng chứng test thực sự chạy.

Nếu code hiện tại chưa khớp quy tắc mới, Catalog phải mô tả rõ phần đã triển khai và phần còn cần chuẩn hóa; không sửa mô tả thành IMPLEMENTED chỉ vì thiết kế đã được duyệt.


## 11. Quyết định bổ sung — Effect trừ HP trực tiếp (`hp-`, `hpo-`)

Quy tắc đã được Owner xác nhận:

- `hp-N`: trừ N% **HP tối đa** của đơn vị nhận hiệu ứng.
- `hpo-N`: trừ N% **HP hiện tại** của đơn vị nhận hiệu ứng.
- Cả hai có thể làm HP về 0 và kết liễu đơn vị.
- Nếu đơn vị nhận hiệu ứng chính là người tung chiêu (`t === a`), hiệu ứng xuyên qua Shield của bản thân.
- Nếu đơn vị nhận là mục tiêu khác, kể cả đối phương hoặc đồng minh, Shield đang hoạt động sẽ chặn hiệu ứng.
- Cả hai bỏ qua Armor và trừ trực tiếp HP; không phải Damage Request thông thường trong Damage System.
- Không được đánh đồng hai mã với `fix`, True Damage hoặc sát thương Base Damage.

Phạm vi triển khai hiện tại: Arena/1vs1/Champion qua `js_status.html`. Các engine RPG, TD, Dungeon và Vercel cần được rà soát/cập nhật riêng; không suy rộng trạng thái triển khai.


## 12. Quan hệ giữa Move Effect và Base Damage

- Với Move gây sát thương theo nhánh Normal/True, `Power` là đầu vào của Base Damage theo công thức Damage Core; không nhân Power lần thứ hai trong Move Modifier.
- Các hiệu ứng tăng/giảm sát thương thuộc Move Modifier phải được resolve riêng và truyền đúng tầng Effect Order; không tự thay thế hoặc tính lại Base Damage.
- True Damage ratio từ Move và Ability được cộng theo quyết định Damage System; tổng tối đa 100%. True component được tính riêng với D = 1 và bỏ qua Effect 1–8.
- Normal áp dụng Effect 1–8; sau đó cộng True component và áp dụng Effect 9. Fixed Damage áp dụng Effect 1–9; không gọi Base Damage Function.
- Chỉ làm tròn Damage cuối cùng một lần ngay trước HP subtraction; không làm tròn riêng Base Damage hoặc các component giữa pipeline.
- Damage Request phải có đúng một target. Adapter resolve Immunity/Negation và Sharing trước; Core nhận kết quả Immunity/Negation, sau đó mới chạy Shield preflight. Shield chặn thì dừng ngay.
- Sau Shield, các Defense handler mặc định chạy theo thứ tự Armor → Damage Reduction → Damage Cap → Endure/Survival → Conversion → Reflection. Handler cụ thể do Adapter từng Mode cung cấp; không tự gán hành vi khi chưa có đặc tả.
- Damage Event payload được tạo riêng; thứ tự event và sequence phải theo quyết định ORD-04 do Owner duyệt, không suy ra từ thứ tự gọi hàm.
- Damage Core có thể trả kết quả thuần đến bước HP accounting; Adapter mới là nơi commit HP, dispatch events và thực thi nested requests.
- Damage Core đã được nạp vào browser source qua `js_damagecore.html`; việc nạp source không đồng nghĩa Mode đã gọi pipeline mới.
- Đây là quy tắc phối hợp giữa Move Effect layer và Damage Core, không tạo cú pháp Move Effect mới. Runtime từng Mode chỉ được đánh dấu IMPLEMENTED sau khi Adapter thực sự nối pipeline.


## 13. True Damage ratio — Move/Ability

- Move syntax: `true30` or `true[30]` adds 30 percentage points to the True Damage ratio of that hit. The bracket form is an alias; existing Move Effect suffix conditions/chance may follow it.
- Ability syntax: `true: +30` adds 30 percentage points to the owner's outgoing hit ratio. Ability `true` is an outgoing modifier, not an incoming `dmgin` modifier.
- Move and Ability ratios add together; the final ratio is capped at 100%.
- This is per-hit damage metadata, not a persistent status, HP change, or timed effect. It does not apply through `applyFx` as a target status.
- Normal component uses selected DEF/SDEF and Effect 1–8. True component is calculated separately with D = 1, skips Effect 1–8, and still receives Effect 9.
- Arena source adapter now reads Move/Ability true ratio and passes it to Damage Core. Other Modes are not yet wired.
- Arena `CONFUSED` and `RECOIL` Fixed Damage requests now use Damage Core when the originating Move category supplies PHY/SPE. Reflect/Thorn and environmental DoT/Weather/Clone remain pending mapping/integration.


## 14. Arena Fixed Damage source mapping — approved convention

- Arena DoT (Burn, Blind, Poison), Weather Damage and Clone Explosion use `Damage Mode = FIXED` with `DamageType = TRUE`. The fixed amount is not converted into a Base Damage or split into Normal/True components; TRUE is the source's DamageType classification only.
- These requests still use Fixed Damage Effect Order 1–9, then Defense Order (including Shield and Armor).
- Reflect/Thorn are separate Fixed Damage Requests and inherit the original hit's DamageType when it is PHY or SPE.
- If the original hit's DamageType is TRUE, Reflect/Thorn remain on the legacy adapter for now. Do not infer a new DamageType or relabel Reflect/Thorn as TRUE.
- This convention is implemented in Arena source on `migration/damage-system-core`; browser gameplay validation remains pending.

- Arena hazard outside the shrinking storm ring is also routed as a separate `FIXED` Damage Request with `DamageType = TRUE` and `DamageSource = MODE_RULE`; it is not a direct HP subtraction.


## 17. Clarification — Shield và hồi HP

Shield chặn sát thương, không chặn hồi phục. Vì vậy `hp+` (hồi theo HP hiện tại) vẫn hồi HP cho đồng minh đang có Shield. Các hiệu ứng trừ HP `hp-`/`hpo-` lên đơn vị khác vẫn bị Shield chặn theo quy tắc đã duyệt; tự áp dụng lên bản thân tiếp tục xuyên Shield.
