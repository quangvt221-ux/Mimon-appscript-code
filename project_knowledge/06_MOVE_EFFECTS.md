# Move Effect — Canonical Reference

# MINIMON BATTLE — HƯỚNG DẪN SỬ DỤNG VÀ CẬP NHẬT TÀI LIỆU MOVE EFFECT

- **Tài liệu:** Hướng dẫn tra cứu, bổ sung và kiểm chứng mã `Move.Effect`
- **Phiên bản:** 1.1
- **Phạm vi:** Hiệu ứng tăng/giảm chỉ số và nhóm trạng thái phòng thủ/sát thương liên quan (Shield, Reflect).
- **Tài liệu đi kèm:** `project_knowledge/06_MOVE_EFFECTS.md`

## 1. Mục đích và cách sử dụng

Bộ tài liệu Move Effect được tách thành hai phần:

| File | Dùng để làm gì? | Đối tượng sử dụng |
|---|---|---|
| `project_knowledge/06_MOVE_EFFECTS.md` | Hướng dẫn cấu trúc, cách đọc, quy ước xác minh và cách cập nhật | Người phát triển, người kiểm tra và AI cộng tác |
| `project_knowledge/06_MOVE_EFFECTS.md` | Tra cứu ý nghĩa, cú pháp, công thức, giới hạn, ví dụ và phạm vi hỗ trợ của từng mã Effect | Người thiết kế game, người quản trị dữ liệu, người đọc tài liệu và người phát triển |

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
4. Quyết định Owner tại `project_knowledge/09_DAMAGE_SYSTEM_CONTRACT.md` và contract tại `project_knowledge/09_DAMAGE_SYSTEM_CONTRACT.md`.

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


---

# MINIMON BATTLE — MOVE EFFECT CATALOG
## Nhóm 01: Hiệu ứng tăng/giảm chỉ số, trạng thái phòng thủ và trừ HP

- **Phiên bản:** 1.1 — Bổ sung đặc tả Shield và Reflect theo quyết định Damage System
- **Ngày đối chiếu nguồn:** 15/12/2026
- **Nguồn:** Google Sheet `Minimon` (`MoveGuide`, `Move`) và repository `quangvt221-ux/Mimon-appscript-code`
- **Phạm vi:** `atk`, `def`, `satk`, `sdef`, `spe`, `acc`, `eva`, `crit`, `shield`, `reflect`
- **Tài liệu hướng dẫn:** `project_knowledge/06_MOVE_EFFECTS.md`

> Đây là tài liệu tra cứu dành cho cả người thiết kế game và người phát triển. Phần “Hiểu nhanh” giải thích hiệu ứng bằng ngôn ngữ thông thường; phần kỹ thuật cung cấp cú pháp, công thức và nguồn đối chiếu. Các kết luận chỉ áp dụng trong phạm vi code/nguồn đã kiểm tra.

## 1. Hiểu nhanh về nhóm tăng/giảm chỉ số

Nhóm Effect này thay đổi khả năng chiến đấu của Minimon. Có hai cách thay đổi:

- **Tăng/giảm theo bậc:** Ví dụ `atk+2` là tăng 2 bậc tấn công. Bậc càng cao thì hiệu quả càng lớn; bậc âm làm chỉ số yếu đi.
- **Cộng/trừ điểm trực tiếp:** Có chữ `p`, ví dụ `crit+10p`. Đây không phải tăng 10 bậc; nó cộng trực tiếp 10 điểm vào đại lượng được tính.

| Mã | Tên dễ hiểu | Tác dụng chính |
|---|---|---|
| `atk` | Tấn công vật lý | Tăng/giảm sức mạnh đòn Physical |
| `def` | Phòng thủ vật lý | Tăng/giảm khả năng chống đòn Physical |
| `satk` | Tấn công đặc biệt | Tăng/giảm sức mạnh đòn Special |
| `sdef` | Phòng thủ đặc biệt | Tăng/giảm khả năng chống đòn Special |
| `spe` | Tốc độ | Ảnh hưởng chỉ số tốc độ trong trận |
| `acc` | Chính xác | Ảnh hưởng khả năng đánh trúng |
| `eva` | Né tránh | Ảnh hưởng khả năng tránh đòn |
| `crit` | Chí mạng | Ảnh hưởng tỷ lệ gây đòn chí mạng |

## 2. Cách đọc cú pháp

Cú pháp tổng quát được parser RPG ghi nhận:

```text
<mã_chỉ_số>[+|-]<giá_trị>[p][@đích][%tỉ_lệ][&thời_hạn][#thứ_tự]
```

Các thành phần có thể kết hợp theo quy tắc parser. Ví dụ:

| Chuỗi Effect | Diễn giải |
|---|---|
| `atk+2@self&10` | Tăng 2 bậc ATK cho bản thân trong thời hạn 10 theo quy ước của chế độ |
| `def-1@target&0` | Giảm 1 bậc DEF của mục tiêu; `&0` có ý nghĩa theo vòng đời của chế độ |
| `acc-1%50&5` | Có 50% tỷ lệ áp dụng giảm 1 bậc ACC; thời hạn 5 theo quy ước của chế độ |
| `crit+10p@self` | Cộng trực tiếp 10 điểm vào thành phần điểm của CRIT |
| `atk+2@self;def+1@self` | Áp dụng hai hiệu ứng chỉ số trong cùng chuỗi |

**Các đích thường gặp trong MoveGuide:** `@self` (bản thân), `@target` (mục tiêu), `@ali` (đồng minh), `@all` (tất cả đơn vị trong phạm vi engine). Số lượng mục tiêu thực tế còn phụ thuộc `Move.Target` và engine của chế độ.

**Lưu ý quan trọng:** `&10` không được hiểu mặc định là 10 giây ở mọi chế độ. Arena và RPG hiện có quy ước thời hạn khác nhau; xem mục 4.

## 3. Cách tính các chỉ số theo bậc

### 3.1. ATK, DEF, SATK, SDEF và SPE

Năm chỉ số này dùng hệ số theo bậc:

\[
M(n)=\begin{cases}(2+n)/2,&n\geq0\\2/(2+|n|),&n<0\end{cases}
\]

| Bậc | Hệ số chỉ số | Cách hiểu |
|---:|---:|---|
| +1 | 1,5× | Chỉ số hiệu dụng bằng 150% |
| +2 | 2× | Bằng 200% |
| +3 | 2,5× | Bằng 250% |
| +4 | 3× | Bằng 300% |
| +5 | 3,5× | Bằng 350% |
| +6 | 4× | Bằng 400% |
| -1 | 0,667× | Còn khoảng 66,7% |
| -2 | 0,5× | Còn 50% |
| -3 | 0,4× | Còn 40% |
| -4 | 0,333× | Còn khoảng 33,3% |
| -5 | 0,286× | Còn khoảng 28,6% |
| -6 | 0,25× | Còn 25% |

Giới hạn bậc được code Arena và RPG đặt là **-6 đến +6**.

**Ví dụ:** Một Minimon có ATK gốc 100. Khi được tăng `atk+2`, hệ số là 2×, nên ATK hiệu dụng là 200 (chưa tính các điểm `p` hoặc hiệu ứng khác).

Công thức chỉ số hiệu dụng theo code:

```text
(Chỉ số gốc + điểm p) × hệ số bậc
```

ATK/DEF áp dụng cho đòn Physical; SATK/SDEF áp dụng cho đòn Special.

### 3.2. ACC và EVA

ACC và EVA phối hợp với nhau. Khi một Minimon tấn công, engine lấy bậc ACC của người đánh trừ bậc EVA của mục tiêu:

```text
Bậc hiệu dụng = ACC người đánh - EVA mục tiêu
```

Kết quả được giới hạn trong khoảng -6 đến +6, sau đó đổi thành hệ số:

\[
A(s)=\begin{cases}(3+s)/3,&s\geq0\\3/(3+|s|),&s<0\end{cases}
\]

| Chênh lệch ACC - EVA | Hệ số |
|---:|---:|
| +1 | 1,333× |
| +2 | 1,667× |
| +3 | 2× |
| +4 | 2,333× |
| +5 | 2,667× |
| +6 | 3× |
| 0 | 1× |
| -1 | 0,75× |
| -2 | 0,60× |
| -3 | 0,50× |
| -4 | 0,429× |
| -5 | 0,375× |
| -6 | 0,333× |

**Ví dụ:** Người đánh có ACC +2, mục tiêu có EVA +1 thì chênh lệch là +1, hệ số chính xác là 1,333×. Nếu ACC +1 nhưng mục tiêu EVA +3 thì chênh lệch -2, hệ số là 0,6×.

Xác suất trúng cuối cùng còn chịu ảnh hưởng bởi Accuracy gốc của chiêu, điểm `p`, Ability, trạng thái như tê liệt và một số bonus riêng. Vì vậy hệ số trên không phải xác suất trúng trực tiếp.

### 3.3. CRIT

CRIT có cách tính riêng, không dùng hệ số ATK/DEF:

- Bậc âm được xem như 0 khi tính tỷ lệ chí mạng.
- Mỗi bậc dương tăng 10 điểm phần trăm.
- Bậc +6 đóng góp tối đa +60 điểm phần trăm.
- `crit+10p` cộng trực tiếp 10 điểm phần trăm.
- Chỉ số CRIT gốc của Minimon và bonus `movecrit` của chiêu cũng tham gia phép tính.
- Tỷ lệ cuối cùng được giới hạn trong 0–100%.

| Bậc CRIT | Phần trăm cộng từ bậc |
|---:|---:|
| 0 hoặc âm | 0% |
| +1 | +10% |
| +2 | +20% |
| +3 | +30% |
| +4 | +40% |
| +5 | +50% |
| +6 | +60% |

**Ví dụ:** `crit+2` đóng góp +20 điểm phần trăm; `crit+10p` đóng góp thêm 10 điểm phần trăm. Các thành phần khác vẫn được cộng theo công thức engine.

Theo MoveGuide, đòn chí mạng gây sát thương ×1,5.

## 4. Thời hạn và cách duy trì hiệu ứng

| Nội dung | Arena — theo `js_status.html` | RPG — theo `js_rpgengine.html` |
|---|---|---|
| Thời hạn mặc định của bậc stat | 10 giây (`FX_CFG.stageTime`) | 4 lượt (`RPG_FX.stageTurns`) |
| `&0` | Giữ đến hết trận | Giữ đến hết lượt phiêu lưu |
| Áp dụng lại cùng chỉ số | Cộng/trừ bậc tiếp, giới hạn ±6 | Cộng/trừ bậc tiếp, giới hạn ±6 |
| Làm mới thời hạn | Giữ thời hạn lớn hơn giữa hiệu ứng đang còn và mới | Giữ thời hạn lớn hơn giữa hiệu ứng đang có và mới |
| Khi hết thời hạn | Xóa bậc và điểm `p` của chỉ số đó | Hiệu ứng không vĩnh viễn bị xóa theo vòng đời trận/tầng |
| Boss | Code Arena có hệ số giảm tỷ lệ và thời hạn cho stat/status | Chưa xác nhận có cùng quy tắc Boss như Arena |

Không chuyển đổi mặc định giữa giây và lượt. Các con số ở hai cột là quy tắc riêng của từng engine, không phải hai cách hiển thị của cùng một đơn vị.

## 5. Danh mục chi tiết từng mã

### STAT-01 — `atk`: Tăng/Giảm tấn công vật lý

**Hiểu nhanh:** Làm đòn đánh Physical mạnh hơn hoặc yếu hơn. Không làm tăng sức mạnh của đòn Special.

| Cách viết | Ý nghĩa |
|---|---|
| `atk+1` | Tăng 1 bậc ATK |
| `atk+3` | Tăng 3 bậc ATK |
| `atk-2` | Giảm 2 bậc ATK |
| `atk+10p` | Cộng trực tiếp 10 điểm ATK |

- **Công thức:** Theo hệ số bậc ở mục 3.1; điểm `p` được cộng vào chỉ số gốc trước khi nhân hệ số.
- **Giới hạn:** Bậc -6 đến +6. Chưa thấy giới hạn riêng cho giá trị `p` trong các hàm đã kiểm tra; chỉ số hiệu dụng có sàn tối thiểu 1.
- **Thời hạn:** Arena mặc định 10 giây; RPG mặc định 4 lượt. `&0` có ý nghĩa riêng theo chế độ.
- **Tương tác:** Burn làm ATK hiệu dụng giảm thêm 50% trong thời gian bỏng theo code Arena và RPG. Đây là tác động riêng của trạng thái Burn, không phải thay đổi bậc ATK.
- **Phạm vi:** Phụ thuộc đích `@self`, `@target`, `@ali`, `@all` và cấu hình mục tiêu của Move.
- **Tình trạng:** MoveGuide có mô tả; đã thấy triển khai trong Arena và RPG. TD/Static cần truy vết thêm; Vercel chưa xác minh.

### STAT-02 — `def`: Tăng/Giảm phòng thủ vật lý

**Hiểu nhanh:** Tăng DEF giúp chống đỡ đòn Physical tốt hơn; giảm DEF khiến Minimon dễ chịu sát thương Physical hơn.

| Cách viết | Ý nghĩa |
|---|---|
| `def+1` | Tăng 1 bậc DEF |
| `def+3` | Tăng 3 bậc DEF |
| `def-2` | Giảm 2 bậc DEF |
| `def+10p` | Cộng trực tiếp 10 điểm DEF |

- **Công thức:** Theo mục 3.1.
- **Giới hạn:** Bậc -6 đến +6.
- **Thời hạn:** Arena mặc định 10 giây; RPG mặc định 4 lượt.
- **Tương tác:** MoveGuide có cú pháp `#pre` để áp dụng trước khi tính sát thương trong Arena; không suy rộng quy tắc này sang mode khác.
- **Tình trạng:** MoveGuide có mô tả; đã thấy triển khai trong Arena và RPG. Các mode khác cần xác minh.

### STAT-03 — `satk`: Tăng/Giảm tấn công đặc biệt

**Hiểu nhanh:** Làm đòn đánh Special mạnh hơn hoặc yếu hơn. Không thay thế ATK của đòn Physical.

| Cách viết | Ý nghĩa |
|---|---|
| `satk+1` | Tăng 1 bậc SATK |
| `satk+2` | Tăng 2 bậc SATK |
| `satk-1` | Giảm 1 bậc SATK |
| `satk+10p` | Cộng trực tiếp 10 điểm SATK |

- **Công thức:** Theo mục 3.1.
- **Giới hạn:** Bậc -6 đến +6.
- **Thời hạn:** Arena mặc định 10 giây; RPG mặc định 4 lượt.
- **Tương tác:** SATK được dùng cho đòn Special.
- **Tình trạng:** MoveGuide có mô tả; đã thấy triển khai trong Arena và RPG. Các mode khác cần xác minh.

### STAT-04 — `sdef`: Tăng/Giảm phòng thủ đặc biệt

**Hiểu nhanh:** Tăng SDEF giúp chống đỡ đòn Special tốt hơn; giảm SDEF khiến Minimon dễ chịu sát thương Special hơn.

| Cách viết | Ý nghĩa |
|---|---|
| `sdef+1` | Tăng 1 bậc SDEF |
| `sdef+2` | Tăng 2 bậc SDEF |
| `sdef-2` | Giảm 2 bậc SDEF |
| `sdef+10p` | Cộng trực tiếp 10 điểm SDEF |

- **Công thức:** Theo mục 3.1.
- **Giới hạn:** Bậc -6 đến +6.
- **Thời hạn:** Arena mặc định 10 giây; RPG mặc định 4 lượt.
- **Tương tác:** SDEF được dùng để phòng thủ trước đòn Special.
- **Tình trạng:** MoveGuide có mô tả; đã thấy triển khai trong Arena và RPG. Các mode khác cần xác minh.

### STAT-05 — `spe`: Tăng/Giảm tốc độ

**Hiểu nhanh:** Thay đổi chỉ số tốc độ của Minimon, qua đó ảnh hưởng việc xác định thứ tự hành động theo quy tắc của chế độ.

| Cách viết | Ý nghĩa |
|---|---|
| `spe+1` | Tăng 1 bậc SPE |
| `spe+2` | Tăng 2 bậc SPE |
| `spe-1` | Giảm 1 bậc SPE |
| `spe+10p` | Cộng trực tiếp 10 điểm SPE |

- **Công thức:** Theo mục 3.1.
- **Giới hạn:** Bậc -6 đến +6.
- **Thời hạn:** Arena mặc định 10 giây; RPG mặc định 4 lượt.
- **Tương tác:** Trong RPG, trạng thái Slow còn có hệ số riêng; trạng thái bị push có thể khiến SPE hiệu dụng được xử lý là 0 trong thời gian push. Không đồng nhất `spe-1` với trạng thái `slow`.
- **Tình trạng:** MoveGuide có mô tả; đã thấy triển khai trong Arena và RPG. Các mode khác cần xác minh.

### STAT-06 — `acc`: Tăng/Giảm độ chính xác

**Hiểu nhanh:** ACC của người tấn công phối hợp với EVA của mục tiêu để xác định khả năng đánh trúng.

| Cách viết | Ý nghĩa |
|---|---|
| `acc+1` | Tăng 1 bậc ACC |
| `acc-1` | Giảm 1 bậc ACC |
| `acc+10p` | Cộng trực tiếp 10 điểm ACC |

- **Công thức:** Theo mục 3.2. Điểm `p` được cộng trực tiếp vào phép tính xác suất trúng.
- **Giới hạn:** Bậc ACC và chênh lệch ACC–EVA được kẹp trong ±6.
- **Thời hạn:** Arena mặc định 10 giây; RPG mặc định 4 lượt.
- **Tương tác:** Có Ability điều chỉnh độ chính xác của người đánh/đối tượng nhận đòn; trạng thái tê liệt làm giảm hệ số chính xác theo code. Một số cơ chế khác như Size Shift có bonus trúng riêng.
- **Tình trạng:** MoveGuide có mô tả; đã thấy triển khai trong Arena và RPG. Các mode khác cần xác minh.

### STAT-07 — `eva`: Tăng/Giảm né tránh

**Hiểu nhanh:** EVA làm thay đổi khả năng tránh đòn của Minimon. Khi đối thủ có ACC cao hơn, lợi thế né tránh có thể bị triệt tiêu một phần hoặc toàn bộ.

| Cách viết | Ý nghĩa |
|---|---|
| `eva+1` | Tăng 1 bậc EVA |
| `eva+2` | Tăng 2 bậc EVA |
| `eva-1` | Giảm 1 bậc EVA |
| `eva+10p` | Cộng trực tiếp 10 điểm EVA |

- **Công thức:** Theo mục 3.2; EVA được trừ khỏi bậc ACC của người tấn công.
- **Giới hạn:** Bậc EVA và chênh lệch ACC–EVA được kẹp trong ±6.
- **Thời hạn:** Arena mặc định 10 giây; RPG mặc định 4 lượt.
- **Tương tác:** Không đồng nhất EVA với Size Shift. Theo code Arena, Size Shift điều chỉnh hit bonus riêng, không sửa bậc EVA.
- **Tình trạng:** MoveGuide có mô tả; đã thấy triển khai trong Arena và RPG. Các mode khác cần xác minh.

### STAT-08 — `crit`: Tăng/Giảm tỷ lệ chí mạng

**Hiểu nhanh:** Tăng CRIT làm tăng cơ hội gây đòn chí mạng. Trong quy tắc được ghi ở MoveGuide, đòn chí mạng gây sát thương ×1,5.

| Cách viết | Ý nghĩa |
|---|---|
| `crit+1` | Tăng 1 bậc, đóng góp +10 điểm phần trăm |
| `crit+3` | Tăng 3 bậc, đóng góp +30 điểm phần trăm |
| `crit+6` | Tăng 6 bậc, đóng góp +60 điểm phần trăm |
| `crit-1` | Lưu bậc âm; khi tính tỷ lệ, code kẹp bậc về 0 |
| `crit+10p` | Cộng trực tiếp 10 điểm phần trăm vào tỷ lệ CRIT |

- **Công thức:** Theo mục 3.3; tổng tỷ lệ cuối cùng kẹp 0–100%.
- **Giới hạn:** Bậc lưu trong khoảng ±6; bậc dùng tính CRIT được kẹp 0–6.
- **Thời hạn:** Arena mặc định 10 giây; RPG mặc định 4 lượt.
- **Tương tác:** `movecrit` là bonus riêng của chiêu, không phải mã stat `crit`.
- **Lưu ý:** `crit-1` hiện không làm tỷ lệ CRIT thấp hơn mức bậc 0 theo công thức đã thấy; cần xác nhận đây có phải chủ ý thiết kế không.
- **Tình trạng:** MoveGuide có mô tả; đã thấy triển khai trong Arena và RPG. Các mode khác cần xác minh.

## 6. Khác biệt theo chế độ — trạng thái xác minh

| Chế độ | Bằng chứng hiện có | Trạng thái |
|---|---|---|
| Arena | `js_status.html`: parser, áp dụng stat, tính bậc, ACC/EVA và CRIT | `IMPLEMENTED` |
| 1vs1 | Có dấu hiệu dùng chung một số engine với Arena; chưa truy hết route khởi tạo trận | `NEEDS TRACE` |
| Global Champion | Chưa truy hết route khởi tạo và cấu hình trong lần rà này | `NEEDS TRACE` |
| RPG / Phiêu lưu | `js_rpgengine.html`, `Rpgengine.js`: parser và xử lý stat, ACC/EVA, CRIT | `IMPLEMENTED` |
| Static / TS | Có code xử lý lưới/TS trong RPG engine; chưa lần hết đường áp dụng cho từng thao tác | `PARTIAL — NEEDS TRACE` |
| TD | `js_tdengine.html` có tham chiếu `RPG_FX`; chưa chứng minh đủ đường parse → chọn mục tiêu → apply stat | `PARTIAL — NEEDS TRACE` |
| Dungeon | Chưa xác minh engine/đường chạy riêng | `UNKNOWN` |
| Gallery / mô phỏng | Có mô phỏng dùng engine Arena; không thay thế kiểm thử gameplay | `SIMULATION ONLY` |
| Vercel | Chưa đối chiếu implementation tương ứng | `UNKNOWN` |

## 7. Các Move đang sử dụng nhóm chỉ số

Bảng dưới đây là dữ liệu lọc từ Google Sheet `Move`, giữ chuỗi Effect tại thời điểm đối chiếu. Đây là ví dụ sử dụng thực tế trong dữ liệu, không phải kết quả kiểm thử.

| Move ID | Tên | Effect |
|---|---|---|
| MV076 | Powder Beam | `acc-6&5` |
| MV085 | String Shot | `spe-1&30` |
| MV086 | Sticky Web | `spe-3&5` |
| MV186 | Moth Hum | `Hurt50@target~bug~normal; atk-2@target&15` |
| MV058 | Gamble | `ko30; atk-3@self&0; satk-3@self&0` |
| MV119 | Backstab | `behind; def-3@target#pre` |
| MV151 | Hole Swam | `blind; spe-6byrecharge; spe-6byflinch; spe-6byblind%50` |
| MV152 | Blackhole | `spe-1@all; flinch%30@all; confuse%30@target@ali` |
| SM008 | All Readed | `slow&20; spe-2&22; atk-3&10; satk-2&10` |
| MV181 | Black Voice | `Hurt30@target~dark~normal; sleep%10; def+1@self&0; sdef+1@self&0` |
| MV183 | Burst Speaker | `eva+3@self&20; sdef+2@self&10` |
| MV025 | Dragon Dance | `atk+3@self&20` |
| MV072 | Drake Smoke | `clean@self; acc+3@target@self@ali` |
| MV185 | Dragon Roar | `Hurt50@target~dragon~normal; def-2@target&15` |
| MV043 | Mega Canon | `push; Paralysis%50; SAtk-2@self&15` |
| MV083 | Charge | `heal10@self; sdef+3@self&5; satk+1@self&3` |
| MV039 | Charm | `atk-1` |
| MV040 | FairyDust | `acc-2%40` |
| MV143 | Play Rough | `atk-1%30` |
| MV162 | Horn Mist | `atk-5&5, satk-5&5` |
| MV020 | Focus | `crit+3@self&0; crit+10p@self` |
| MV061 | Crazy Drum | `hpo50@self; atk+6@self&0` |
| MV138 | Brick Break | `def-1%40&0` |
| MV167 | Fire Tail | `move2@self; spe+1@self; hurt30@target~Fire` |
| MV174 | Circle Flame | `burn%60; eva-1` |
| MV075 | Torrano | `slow&5; satk-3&8; confuse@self%50` |
| MV079 | Tailwind | `clean@self@ali; spe+2@self@ali&15` |
| MV089 | Air Punch | `acc-1&20` |
| MV176 | Acelerust | `spe+4&7` |
| MV106 | Soul Awake | `acc-6@self&30#before` |
| MV169 | Halloween | `blind@target; def+3@self; sdef+3@self` |
| MV032 | Wood Shield | `def+1@self&0; shield@self&2` |
| MV034 | Petal Rain | `acc-2&15` |
| MV103 | Flowerlight | `acc-1&8` |
| MV127 | Bark Fortress | `armor15-6; def+1@self&10; recharge2` |
| MV157 | In and Out | `eva+3@self&6; recharge&6; hp-50@target` |
| MV166 | Wood Slam | `def+1@self&30` |
| MV015 | Sand Attack | `acc-1&0` |
| MV067 | Mug Bullet | `acc-1%20` |
| MV128 | Mud Shot | `acc-1%30` |
| MV017 | Ice Fang | `spe-2&20; freeze%10` |
| MV132 | Icy Wind | `spe-2&10` |
| MV168 | Slide Frost | `move2@target; spe+2@target; acc-3@target&13; hurt30@target~Ice` |
| MV010 | Harden | `def+1@self&0` |
| MV013 | Muscle | `atk+1@self` |
| MV014 | Leer | `def-1&0` |
| MV038 | Growl | `atk-1` |
| MV051 | Mega Punch | `confuse%10; paralysis%10; def-1%10&0` |
| MV154 | Meme | `atk-6@self&0; satk-6@self&0; atk-3@ali&20; satk-3@ali&20; atk-4@target&20; satk-4@target&20` |
| MV159 | Minimal | `eva+2@self&0; hurt20@self&0` |
| MV161 | Hurryup | `crit+2&10; spe+1&0` |
| MV170 | Gift Card | `crit+6@15; hp-10@self` |
| MV192 | Super Small | `size-50@self&15; eva+3@self&5` |
| MV139 | Acid Spray | `sdef-1%50&0` |
| MV065 | Cloudy Cloak | `eva+5@self&10; Hurt80@Self&10` |
| MV093 | Trafic Slam | `spe+2&8` |
| MV158 | Pround | `shield@self&5; heal10; sdef+1@self&0` |
| MV004 | Bubble | `spe-1` |
| MV037 | Wet Ball | `spe-2%50` |
| SM009 | Horse Jutsu | `spe+3@self&5; acc-2@target&10` |
| MV193 | Minus You | `atk-1@target&0; satk-1@target&0` |
| MV194 | Surplus | `atk+1@self&0; satk+1@self&0` |
| MV195 | Half All | `atk-6@all&10; satk-6@all&10` |
| MV199 | Moss | `eva+1&0; hurt-50&15~water` |
| MV200 | Flying Rock | `acc+6&5#after` |

> Danh sách trên được lọc theo chuỗi Effect của Sheet. Một số chuỗi có alias, chữ hoa/thường, điều kiện hoặc cú pháp cũ; cần kiểm parser trước khi dùng làm mẫu tạo Move mới.

## 8. Điểm cần xác minh

| ID | Nội dung | Vì sao cần xác minh |
|---|---|---|
| OPEN-STAT-01 | Giới hạn đầu vào cho điểm `p` | Đã thấy cộng trực tiếp vào `stg[k].p`; chưa thấy clamp riêng cho `p` trong các hàm đã kiểm tra. |
| OPEN-STAT-02 | Quy tắc thời hạn khi áp lại hiệu ứng có thời hạn khác nhau | Arena và RPG cùng giữ thời hạn lớn hơn nhưng đơn vị thời gian khác nhau. |
| OPEN-STAT-03 | Ý đồ thiết kế của `crit-1` | Code kẹp bậc CRIT về 0 khi tính tỷ lệ, nên bậc âm không làm giảm tỷ lệ dưới mức bậc 0. |
| OPEN-STAT-04 | Hỗ trợ 1vs1, Champion, Static/TS, TD, Dungeon và Vercel | Chưa truy vết đầy đủ route/call path từng chế độ. |
| OPEN-STAT-05 | `#pre` trong RPG/Static/TD | MoveGuide giới hạn #pre ở Arena; cần xác minh thứ tự thực thi ở các engine khác. |

## 9. Checklist kiểm thử

- [ ] Parser nhận đủ 8 mã stat.
- [ ] Không ghi số thì mặc định +1 bậc.
- [ ] Kiểm tra bậc ±1, ±3, ±6 và giới hạn khi cộng dồn.
- [ ] `p` cộng điểm trực tiếp, không bị hiểu thành bậc.
- [ ] ACC và EVA được tính theo chênh lệch hai phía.
- [ ] CRIT bậc âm và +6 hoạt động đúng quy tắc đã ghi.
- [ ] Kiểm tra `@self`, `@target`, `@ali`, `@all`.
- [ ] Kiểm tra `%` thành công/thất bại và trường hợp Boss nếu mode có Boss.
- [ ] Kiểm tra thời hạn mặc định, `&0`, hết hạn và áp lại hiệu ứng.
- [ ] Kiểm tra miễn nhiễm stat-down và Ability trigger `statdrop`.
- [ ] Kiểm tra Burn giảm ATK Physical nhưng không sửa bậc ATK đang lưu.
- [ ] Kiểm tra `#pre` riêng từng mode.
- [ ] Chạy riêng Arena, 1vs1, Champion, RPG, Static/TS, TD, Dungeon và Vercel; lưu bằng chứng.

## 10. Nguồn kỹ thuật đã đối chiếu

| Nguồn | Nội dung | Ghi chú |
|---|---|---|
| Google Sheet `Minimon` → `MoveGuide` | 85 dòng | Có cú pháp, giải thích, quy tắc chung và ví dụ; dòng đầu ghi nguồn chuẩn `js_status.html`, cập nhật 02/12/2026. |
| Google Sheet `Minimon` → `Move` | 210 dòng | Dữ liệu Move dùng để lọc các Effect trong mục 7. |
| `minimongame/js_status.html` | Parser và engine hiệu ứng thời gian thực | SHA: `8d1b529f4a12c9a9e946f6223791e3504691722b`. |
| `minimongame/js_rpgengine.html` | Parser và xử lý hiệu ứng theo lượt; có phần xử lý lưới/Static | SHA: `bdad48191aff9c2b30cd146ec4e93d95ad810ff6`. |
| `minimongame/js_tdengine.html` | Tham chiếu `RPG_FX` | SHA: `2177048bf03a1ae2aecc44070fad829c1f3e20c8`; chưa đủ để kết luận TD hỗ trợ đầy đủ. |
| `minimongame/Rpgengine.js` | Engine RPG độc lập | SHA: `9c444b348fbdc6f2d49b55332d3dcae8923e3525`; quy tắc stat có cấu trúc tương tự `js_rpgengine.html`. |

**Chưa xác minh:** Implementation Vercel và mức tương đương GAS/Vercel. Không suy ra Vercel hỗ trợ chỉ từ code GAS.

## 11. Nhật ký cập nhật

| Phiên bản | Nội dung |
|---|---|
| 1.0 | Tách phần hướng dẫn và phần danh mục chi tiết từ tài liệu Move Effect v3.1; trình bày lại phần danh mục theo hướng người thiết kế và người đọc game có thể tra cứu. |


---

## 12. Nhóm trạng thái phòng thủ và phản sát thương

### DEF-01 — `shield`: Khiên chặn toàn bộ sát thương

**Hiểu nhanh:** Khiên tạo một trạng thái bảo vệ trong một khoảng thời gian. Trong thời gian đó, mọi sát thương nhận vào bị chặn hoàn toàn. Khiên không phải một thanh HP và không bị vỡ do nhận đòn.

**Cú pháp Move Effect**

| Cú pháp | Ý nghĩa |
|---|---|
| `shield` | Bật Shield với thời hạn mặc định của Mode |
| `shield@self&5` | Bật Shield cho bản thân trong 5 giây |
| `shield@ali&5` | Bật Shield cho đồng minh theo phạm vi được engine hỗ trợ trong 5 giây |
| `shield@target&5` | Áp dụng Shield cho mục tiêu nếu Move/engine cho phép |

- **Đích mặc định:** `self`.
- **Thời hạn:** `&x` là x giây theo quyết định thiết kế mới. Không được hiểu là x lượt. `&0` tiếp tục tuân theo quy tắc vĩnh viễn/hết trận riêng của parser nếu Move sử dụng.
- **Hiệu lực đã được Owner chốt:** Chặn mọi Damage Request, bất kể Damage Type hay Damage Source; bao gồm Move Attack, Fixed Damage, True Damage, DoT, Weather, Reflect, Thorn, Recoil, Confusion tự đánh và sát thương môi trường. Bao gồm cả sát thương tự gây.
- **Khi chặn:** HP Lost = 0; không đi tiếp qua Armor; không phát sinh Reflect/Thorn hoặc hiệu ứng phụ cần Damage thực tế/HP Lost. Shield không tiêu hao và không bị phá bởi hit.
- **Không phải Damage:** Các khoản trừ HP được phân loại là chi phí HP, không phải Damage Request, cần được phân loại riêng; không tự động đưa qua Shield.
- **Sự kiện:** `SHIELD_ACTIVATED`, `SHIELD_BLOCKED_DAMAGE`, `SHIELD_EXPIRED`. Không dùng `SHIELD_BROKEN` khi hết thời hạn.
- **Giới hạn triển khai:** Code hiện tại chưa đồng nhất. Arena có thời hạn status theo giây; RPG parser hiện ép Shield về 1 lượt; Dungeon hiện tiêu thụ Shield sau một hit. Vì vậy không ghi nhận cơ chế mới là đã triển khai hoàn chỉnh.

**Ví dụ:** `shield@self&5` — Minimon tự kích hoạt khiên trong 5 giây. Nếu trúng một đòn trong khoảng thời gian này, toàn bộ sát thương bị chặn; khiên vẫn còn hiệu lực cho các đòn tiếp theo cho đến khi hết 5 giây.

### DEF-02 — `reflect`: Phản sát thương

**Hiểu nhanh:** Khi đang có Reflect, Minimon phản lại một tỷ lệ sát thương của đòn vừa nhận cho bên tấn công. Phần phản lại được xử lý như một Damage Request mới, không phải một phần tiếp tục của đòn gốc.

**Cú pháp đã được parser ghi nhận**

| Cú pháp | Ý nghĩa |
|---|---|
| `reflect` | Reflect theo tỷ lệ mặc định 10%, thời hạn mặc định của Mode |
| `reflect&5` | Reflect mặc định trong 5 giây |
| `reflect5-30` | Thời hạn 5 giây, phản 30% |
| `reflect5-30-p` | Thời hạn 5 giây, phản 30% đối với Physical |
| `reflect5-30-s` | Thời hạn 5 giây, phản 30% đối với Special |
| `reflect5-30-p@self` | Tương tự, chỉ định rõ người nhận trạng thái là bản thân |

- **Đích mặc định:** `self`.
- **Tham số:** `reflect[x]-[y]-[P/S]`: x là thời hạn giây, y là tỷ lệ phần trăm; P/S là bộ lọc loại đòn Physical/Special. Có thể dùng `&x` để chỉ thời hạn theo cú pháp chung.
- **Reflect Basis đã được Owner chốt:** sát thương sau Shield, trước Armor. Nếu Shield chặn đòn gốc thì Reflect không kích hoạt.
- **Loại sát thương phản lại:** Fixed Damage, không gọi Base Damage Function và không phải True Damage.
- **Chống lặp:** Fixed Damage không được Reflect tiếp; Reflect Request không kích hoạt Reflect đệ quy.
- **Phòng thủ của người nhận:** Reflect Request vẫn đi qua Shield/Defense của người bị phản. Nếu người đó đang có Shield, sát thương phản lại bị chặn.
- **Tình trạng code hiện tại:** Arena đang lấy raw damage trước Armor; RPG/Tactical và Dungeon có đường lấy damage sau Armor. Một số đường Reflect đang trừ HP trực tiếp, chưa đi qua một Damage Request độc lập và chưa đồng nhất kiểm tra Shield. Cần chuẩn hóa bằng Damage Core/Adapter.
- **Không đồng nhất Reflect với Thorn:** Cả hai có thể phản sát thương nhưng phải giữ loại hiệu ứng, tỷ lệ và điều kiện riêng; quyết định Fixed Damage/không Reflect tiếp được áp dụng cho Reflect.

**Ví dụ:** `reflect5-30-p@self` — trong 5 giây, bản thân phản lại 30% Reflect Basis của các đòn Physical hợp lệ. Nếu Shield chặn đòn thì không có phản sát thương. Nếu người tấn công đang có Shield, Fixed Damage phản lại cũng bị chặn.

### 12.3. Bảng trạng thái triển khai

| Mode / code path | Shield cũ | Reflect cũ | Việc cần chuẩn hóa |
|---|---|---|---|
| Arena / 1vs1 — `js_status.html`, `js_battle.html` | Có gate chặn đòn; một số đường HP loss khác chưa qua gate | Dùng raw damage trước Armor nhưng trừ HP trực tiếp | Một gate chung cho mọi Damage Source; Reflect thành Fixed Damage Request |
| RPG — `Rpgengine.js`, `js_rpgengine.html` | `rpgTurns()` ép Shield thành 1 lượt | `rpgThorn_()` nhận lượng sau Armor và trừ HP trực tiếp | Thời hạn giây; Shield gate toàn nguồn; Reflect basis trước Armor và request mới |
| Tactical / TD — `Tsengine.js`, `Tdenegine.js` | Kế thừa một phần logic RPG/Tactical | Dùng `rpgThorn_()` | Đồng bộ với RPG và kiểm tra từng nguồn Damage |
| Dungeon — `js_dungeon.html` | Shield bị xóa sau một hit | Reflect dựa trên damage sau Armor, trừ HP trực tiếp | Shield có thời hạn; Reflect Fixed Request và Shield ở phía người nhận |

**Nguồn code đối chiếu trên branch `migration/damage-system-core`:**
- `minimongame/js_status.html` — parser `fxParse`, `FX_CFG.status`, `applyFx`, status DoT và các đường damage trực tiếp.
- `minimongame/js_battle.html` — `hit()`, raw damage, Armor và Reflect.
- `minimongame/Rpgengine.js` — `rpgParseFx()`, `rpgTurns()`, `rpgApplyOne()`, `rpgDeal_()`, `rpgThorn_()`.
- `minimongame/Tsengine.js` — `tsHit_()`, gọi pipeline RPG/Tactical.
- `minimongame/js_dungeon.html` — `ehit()`, Shield one-hit, Armor và Reflect.

**Trạng thái:** Quy tắc thiết kế `CONFIRMED`; một phần cơ chế cũ `IMPLEMENTED`; chuẩn hóa gameplay theo quy tắc mới `NOT IMPLEMENTED`. Đã tạo foundation `minimongame/DamageCore.js` (Shield gate/Reflect intent), helper smoke test `UNIT-TESTED` 9/9 PASS, nhưng chưa nối vào Mode Adapter; gameplay test `NOT RUN`.


---

## 13. Nhóm hiệu ứng trừ HP trực tiếp

### HP-01 — `hp-N`: Trừ theo HP tối đa

**Hiểu nhanh:** Trừ một tỷ lệ phần trăm tính trên HP tối đa của đơn vị nhận hiệu ứng, không phải HP hiện tại.

- **Cú pháp:** `hp-50@target` = trừ 50% HP tối đa của mục tiêu.
- **Công thức:** `HP Lost = round(MaxHP × N / 100)`.
- Có thể làm HP về 0 và kết liễu đơn vị.
- Nếu tự áp dụng lên bản thân (`@self`), hiệu ứng xuyên qua Shield của bản thân.
- Nếu áp dụng lên đơn vị khác, dù là đối phương hay đồng minh, Shield đang hoạt động chặn hiệu ứng.
- Bỏ qua Armor và trừ trực tiếp HP.
- `hp+N` vẫn là nhánh hồi HP theo hành vi hiện tại; quy tắc mới ở đây áp dụng cho nhánh `hp-N`.

### HP-02 — `hpo-N`: Trừ theo HP hiện tại

**Hiểu nhanh:** Trừ một tỷ lệ phần trăm tính trên lượng HP hiện tại tại thời điểm hiệu ứng được áp dụng.

- **Cú pháp:** `hpo-50@target` = trừ 50% HP hiện tại của mục tiêu. Dữ liệu cũ dạng `hpo50` vẫn được parser hiểu là trừ 50% HP hiện tại.
- **Công thức:** `HP Lost = round(CurrentHP × N / 100)`, giới hạn tối đa bằng HP hiện tại.
- Có thể làm HP về 0 và kết liễu đơn vị.
- Nếu tự áp dụng lên bản thân (`@self`), hiệu ứng xuyên qua Shield của bản thân.
- Nếu áp dụng lên đơn vị khác, dù là đối phương hay đồng minh, Shield đang hoạt động chặn hiệu ứng.
- Bỏ qua Armor và trừ trực tiếp HP.

### Phân biệt và phạm vi triển khai

| Tiêu chí | `hp-N` | `hpo-N` |
|---|---|---|
| Cơ sở tính | HP tối đa | HP hiện tại |
| Có thể kết liễu | Có | Có |
| Shield bản thân khi tự áp dụng | Xuyên qua | Xuyên qua |
| Shield đối phương/đồng minh | Bị chặn | Bị chặn |
| Armor | Bỏ qua | Bỏ qua |
| Phân loại | HP trực tiếp, không qua Damage Request thông thường | HP trực tiếp, không qua Damage Request thông thường |

**Lưu ý:** Đây là quy tắc thiết kế đã được Owner xác nhận. Code Arena/1vs1/Champion vừa được cập nhật trong `minimongame/js_status.html`; chưa có gameplay test. RPG, TD, Dungeon và Vercel chưa được cập nhật hoặc xác minh theo quy tắc này.


---

## 14. Quy tắc phối hợp Move Effect với Base Damage

Mục này không bổ sung cú pháp mới; nó quy định cách các Effect của Move được chuyển sang Damage Core.

1. `Power` của Move được đưa vào Base Damage theo công thức Pokémon Gen V. Không nhân Power lần thứ hai trong Move Modifier.
2. Các hiệu ứng làm thay đổi lượng sát thương phải được resolve thành multiplier/flag thuộc đúng Effect Order; không tự viết lại Base Damage.
3. `true[x]` từ Move và Ability cộng trực tiếp, tổng tối đa 100%. Phần Normal dùng DEF/SDEF đã chọn; phần True được tính riêng với D = 1 và bỏ qua Effect 1–8.
4. Normal áp dụng Effect 1–8, sau đó cộng True component và áp dụng Effect 9. True-only bỏ qua Effect 1–8 và vẫn áp dụng Effect 9.
5. Fixed Damage (`fix[x]`) không gọi Base Damage Function nhưng áp dụng Effect 1–9. Không đồng nhất Fixed Damage với True Damage.
6. `hp-N` và `hpo-N` tiếp tục là HP trực tiếp theo mục 13; không chuyển chúng thành Base Damage, Fixed Damage hoặc True Damage.
7. Chỉ làm tròn Damage cuối cùng một lần ngay trước HP subtraction; giữ số thập phân ở Base Damage và các component.
8. Mỗi Damage Request chỉ có một target. Adapter resolve Immunity/Negation và Sharing trước; Damage Core xử lý Immunity/Negation preflight rồi mới chạy Shield. Shield chặn thì không chạy Effect Order hoặc Armor.
9. Kết quả `CALCULATED` từ Damage Core là kết quả trung gian trước Armor/Defense; không được coi là HP Lost hoặc damage cuối cùng.
10. Sau Shield, Adapter cung cấp handler cho Armor → Damage Reduction → Damage Cap → Endure/Survival → Conversion → Reflection. Core chỉ điều phối thứ tự và kiểm tra output; không tự suy ra state transition riêng của từng Mode.
11. Event payload có thể được tạo bằng Damage Core, nhưng Adapter phải cấp sequence và dispatch theo ORD-04 đã được Owner chốt; không tự đặt thứ tự event.
12. Kết quả end-to-end từ Damage Core là kết quả tính toán thuần. Adapter phải commit HP, xử lý KO, dispatch events và xử lý nested requests theo các quy tắc ORD đã được Owner chốt.
13. Browser source đã nạp Damage Core; chỉ ghi nhận một Mode là IMPLEMENTED khi Adapter Mode đó thực sự gọi Core và các bài test gameplay tương ứng đã đạt.

**Trạng thái:** Quy tắc thiết kế CONFIRMED theo Damage System contract. Helper Base Damage, Effect Order và finalization đã có trong DamageCore.js 0.3.0; chưa nối vào Mode runtime, chưa có gameplay test.


---

## 15. True Damage ratio — `true[x]`

| Layer | Syntax | Meaning |
|---|---|---|
| Move Effect | `true30` or `true[30]` | Convert 30 percentage points of this hit into the True component. |
| Ability Effect | `true: +30` | Add 30 percentage points to outgoing hit's True ratio. |

- The Move and Ability values add; cap the combined ratio at 100%.
- This token is calculation metadata for the current hit. It is not applied as a status and has no duration/target scope.
- The True component uses D = 1, bypasses Effect 1–8, and still receives Effect 9. The Normal component follows the normal Effect Order.
- Fixed Damage does not split into Normal/True components; it remains Damage Mode FIXED and applies Effect 1–9.
- **Implementation status:** parser and Arena calculation adapter are wired on `migration/damage-system-core`; runtime validation is pending. Arena Confusion/Recoil, Reflect/Thorn for original PHY/SPE hits, DoT, Weather, Clone Explosion and storm-ring Environment are routed through typed Fixed Damage Core requests. Reflect/Thorn from original TRUE hits remain legacy pending a separate mapping decision. Other Modes are not wired yet.


---

## 16. Arena Fixed Damage source mapping

| Source | Damage Mode | DamageType | Notes |
|---|---|---|---|
| Burn / Blind / Poison DoT | FIXED | TRUE | Fixed amount; not TRUE_ONLY and not Base Damage. |
| Weather Damage | FIXED | TRUE | Fixed amount; uses Effect 1–9 and Defense. |
| Clone Explosion | FIXED | TRUE | Fixed amount; uses Effect 1–9 and Defense. |
| Arena storm-ring hazard | FIXED | TRUE | Source MODE_RULE; Shield/Armor apply. |
| Reflect / Thorn | FIXED | Inherit PHY/SPE from original hit | If original hit is TRUE, remains legacy pending a separate mapping rule. |

All listed typed Fixed Damage requests pass through Arena Shield and Armor via Damage Core. Fixed Damage does not recursively trigger Reflect/Thorn. This is the approved implementation convention; runtime validation is pending.


## 13. Clarification — Shield và HP recovery

- `hp+` là hồi phục, không phải sát thương; Shield không chặn hiệu ứng này.
- `hp-`/`hpo-` là hiệu ứng mất HP trực tiếp và vẫn tuân theo quy tắc Shield đã duyệt: tự áp dụng lên bản thân được xuyên Shield; áp dụng lên đơn vị khác bị Shield chặn.


---

## 17. MoveEffect liên quan trực tiếp đến Damage System — bản tổng hợp 16/12/2026

Mục này gom các cơ chế đã có quyết định hoặc code liên quan đến Damage System. Đây là **bản đồ cơ chế và trạng thái**, không phải xác nhận tất cả mode đã triển khai đồng nhất. Khi có khác biệt giữa mode, giữ rõ khác biệt cho đến khi task mode xử lý.

### 17.1. `hp-N` — trừ theo HP tối đa

- Ví dụ: `hp-50@target`.
- Damage không gọi Base Damage, không phải Fixed Damage và không phải True Damage; đây là direct HP effect.
- HP Lost = round(MaxHP × N / 100), giới hạn theo HP hiện tại.
- Có thể gây KO; bỏ qua Armor.
- Tự áp dụng lên bản thân xuyên Shield; áp dụng lên đơn vị khác bị Shield chặn.
- `hp+N` là hồi phục, không phải direct HP loss.

### 17.2. `hpo-N` — trừ theo HP hiện tại

- Ví dụ mới: `hpo-50@target`; dữ liệu cũ `hpo50` được parser đọc như hpo hiện tại.
- HP Lost = round(CurrentHP × N / 100), giới hạn theo HP hiện tại.
- Có thể gây KO; bỏ qua Armor.
- Quy tắc Shield giống `hp-N`: self-cost xuyên Shield; tác động lên unit khác bị Shield chặn.
- **Không ghi mã này là `hp0`** nếu chưa có token `hp0` riêng trong parser/MoveGuide. Tên được xác minh trong tài liệu/code hiện tại là `hpo`.

### 17.3. `reflect` — phản sát thương

- Cú pháp được parser ghi nhận: `reflect`, `reflect&5`, `reflect5-30`, `reflect5-30-p`, `reflect5-30-s`.
- Mặc định: 10%; mặc định duration theo cấu hình status của engine. Tham số P/S giới hạn loại đòn Physical/Special.
- Reflect Basis theo quyết định Owner: damage sau Shield, trước Armor.
- Nếu đòn gốc bị Shield chặn, Reflect Basis bằng 0.
- Phản sát thương là một Fixed Damage Request mới; không gọi Base Damage; không phải True Damage.
- Request phản phải đi qua Shield/Defense của người nhận. Fixed Damage/Reflect không kích hoạt Reflect tiếp.
- Damage Core có helper tạo Reflect intent; Adapter phải gán DamageType theo mapping được duyệt và gửi request qua defense của bên nhận.

### 17.4. `thorn[x]` — gai phản sát thương

- Cú pháp: `thorn`, `thorn30` hoặc `thorn[x]` theo parser/MoveGuide; mặc định 30%, thời hạn mặc định 10 giây trong cấu hình Arena đã đối chiếu.
- `thornP` chỉ phản Physical; `thornS` chỉ phản Special.
- Thorn là status riêng, không đồng nhất với Reflect. Giữ riêng tỷ lệ, bộ lọc category và feedback/source.
- Code Arena lấy damage trước Armor từ kết quả Damage Core cho Reflect/Thorn; RPG/Tactical dùng `rpgThorn_()` với lượng damage đã gây mất HP sau Armor. Dungeon có đường xử lý riêng. Chưa được tuyên bố đồng nhất basis trên mọi mode.
- Trong Arena, Fixed Damage không kích hoạt Thorn/Reflect tiếp; typed Thorn/Reflect từ hit PHY/SPE được chuyển thành Fixed Damage qua adapter. Hit gốc TRUE vẫn còn đường legacy theo code map.
- Cần kiểm thử riêng trường hợp hit bị Shield, hit bị Armor hấp thụ một phần/toàn bộ, attacker KO, target KO, P/S filter, nested FIFO và attribution.

### 17.5. `shield` — khiên

- Ví dụ: `shield@self&5`.
- Theo quyết định Owner, Shield chặn Damage Request trước Effect Order và Armor; không tiêu hao theo hit.
- Bao gồm Move Damage, Fixed Damage, True Damage, DoT, Weather, Reflect, Thorn, Recoil, Confusion và environment damage khi các nguồn đó đã được chuyển thành Damage Request.
- Direct HP effects có quy tắc riêng: self `hp-/hpo-` xuyên Shield; tác động lên unit khác bị Shield chặn. `hp+` không bị chặn.
- Code cũ khác nhau giữa Arena/RPG/Dungeon; cần xác minh adapter và gameplay từng mode.

### 17.6. `armor[x]-[y]` — giáp hấp thụ

- Armor là lớp hấp thụ damage riêng, không phải DEF/SDEF và không phải Shield.
- Damage Core điều phối Armor qua Defense handler; state Armor vẫn do adapter/mode sở hữu.
- Cần xác minh duration, stacking, cap, depletion, refresh, event và batch behavior theo từng mode trước khi dùng như một luật toàn game.

### 17.7. `true[x]` — tỷ lệ True Damage của hit

- Ví dụ: `true30` hoặc `true[30]`; Ability `true: +30`.
- Move và Ability cộng tỷ lệ, tối đa 100%.
- True component dùng D=1, bỏ qua Effect 1–8, vẫn nhận Effect 9.
- Đây là metadata của hit hiện tại, không phải status có duration.

### 17.8. `fix[x]` — Fixed Damage

- Fixed Damage không gọi Base Damage Function; áp dụng Effect 1–9 theo contract.
- Không đồng nhất FIXED mode với DamageType TRUE. Nguồn fixed phải có DamageType/source mapping rõ ràng.
- Không được Reflect/Thorn đệ quy.

### 17.9. Nhóm MoveEffect đã có tài liệu riêng

- **Stat stages:** `atk`, `def`, `satk`, `sdef`, `spe`, `acc`, `eva`, `crit` — các mục 1–8 ở catalog.
- **Clone:** xem `12_MOVE_EFFECT_REFERENCE.md` và MoveEffect guide; hỗ trợ theo mode phải đối chiếu source, không mặc định toàn game.
- **Size Shift:** xem `12_MOVE_EFFECT_REFERENCE.md`; giữ riêng logic kích thước/hitbox/hit bonus.
- **Summon:** xem `12_MOVE_EFFECT_REFERENCE.md`; scope đã duyệt trước đây là Arena, 1vs1, Global Champion; mode khác không tự động được hỗ trợ.
- Các trạng thái khác (Burn, Poison, Blind, Freeze, Slow, Para, Sleep, Confuse, Flinch, Push, Taunt, Mirror, Recoil, Drain, Heal...) cần được rà theo parser và engine cụ thể khi xử lý task mode.
- Tài liệu status và đánh giá theo chế độ: `12_STATUS_EFFECTS.md`.

### 17.10. Trạng thái kiểm chứng tổng hợp

| Cơ chế | Đặc tả / quyết định | Code có bằng chứng | Tích hợp đồng nhất mọi mode |
|---|---|---|---|
| hp-/hpo- | CONFIRMED | Arena/1vs1/Champion được cập nhật; RPG có hpo path riêng; mode khác cần trace | NO |
| Shield | CONFIRMED | Có các đường cũ và Core gate/adapter Arena | NO |
| Reflect | CONFIRMED | Arena adapter và legacy path khác mode | NO |
| Thorn | Có parser/status và xử lý riêng | Arena/RPG/Dungeon có code path riêng | NO |
| Armor | Có code/handler | Engine-specific state | NO |
| True ratio | CONFIRMED | Parser + Arena adapter source | NO |
| Fixed Damage | CONFIRMED | Arena typed Fixed adapter; các mode khác cần trace | NO |
| Clone / Size Shift / Summon | Có tài liệu và quyết định riêng | Phụ thuộc mode | NO — cần matrix |

**Quy tắc cập nhật:** mỗi thay đổi mới phải ghi rõ source file/function, mode, runtime, trạng thái test. Không đổi `NOT RUN` thành `PASS` chỉ vì code đã merge.
