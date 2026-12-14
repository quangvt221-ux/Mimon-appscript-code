# UI AVAILABILITY AUDIT — MINIMON BATTLE

**Ngày rà soát:** 2026-12-14  
**Phạm vi:** Source code trên nhánh `main`  
**Chuẩn áp dụng:** `UI_INTERACTION_AND_AVAILABILITY_RULES.md`  
**Trạng thái:** Audit source vòng 1; chưa nghiệm thu browser gameplay cho GAS và Vercel.

## 1. Kết luận

Các nguồn giao diện dùng chung của GAS và Vercel đã có nhiều điều kiện khóa từ trước, nhưng còn thiếu sự nhất quán giữa các mode. Một số nơi đã khóa ở backend nhưng UI vẫn để thao tác sáng; một số popup ẩn Minimon bận thay vì giữ lại dưới dạng mờ; một số nơi hiển thị lý do bằng chữ nhưng thiếu tooltip.

Vòng rà soát này đã sửa các gap xác định rõ trong source. Đây chưa phải bằng chứng cả hai runtime đã đạt chuẩn: Vercel Production được tự động build từ `main`, còn GAS phải publish phiên bản Apps Script riêng; cả hai đều cần browser QA.

## 2. Ma trận theo màn hình/mode

| Màn hình / mode | Điều kiện không khả dụng quan sát được | Trạng thái UI sau sửa / hiện trạng | Source chính |
|---|---|---|---|
| Phiêu lưu — chọn Minimon | Đang ở Phòng huấn luyện hoặc đang vận chuyển về; HP dưới ngưỡng vẫn theo luật RPG hiện hành | Minimon ở phòng được làm mờ; nút Vào disabled và có lý do. Điều kiện HP giữ nguyên. | `js_rpg.html` |
| Phiêu lưu — trong trận | PP/điều kiện trạng thái chiêu được `rpgBlock` kiểm tra | Nút chiêu disabled theo điều kiện engine hiện có; không bổ sung luật mới. | `js_rpg.html` |
| Phòng huấn luyện — popup chọn Minimon | Đang ở phòng/vận chuyển; đang trong lượt Phiêu lưu | Không ẩn khỏi danh sách; card mờ, không chọn được, hiển thị lý do. Handler vào phòng kiểm tra lại. | `js_room.html` |
| Global Champion — đưa Minimon vào pool | Đang xử lý; đang ở phòng; đã trong pool; còn thưởng chờ nhận | Card vẫn hiển thị, mờ và có lý do; kiểm tra lại lúc chọn và submit. | `js_gc.html` |
| Global Champion — chọn Minimon thách đấu | Đang xử lý; đang ở phòng; đã trong pool | Popup hiển thị card không khả dụng ở dạng mờ + lý do; kiểm tra lại trước khi start. | `js_gc.html` |
| Dungeon — chọn Minimon | Đã dùng Minimon trong ngày; đang xử lý; đang ở mode khác; đang Phiêu lưu | Đã có logic mờ/không chọn; bổ sung tooltip title/aria-label. Nút bắt đầu vẫn kiểm tra lượt ngày và trạng thái được chọn. | `js_dungeon.html` |
| Đấu trực tiếp 1vs1 — chọn Minimon | Cooldown cá nhân sau trận | Card disabled/mờ; bổ sung tooltip thời điểm có thể đấu lại. Lượt 1vs1 vẫn có điều kiện riêng ở nút bắt đầu. | `js_action.html` |
| Raid — chọn đội | Đang xử lý; đang ở Phòng huấn luyện/vận chuyển; còn thưởng chờ nhận tại Hub | Card disabled/mờ + tooltip; nút bắt đầu kiểm tra đủ số lượng và lý do khóa. Nếu thành viên đã chọn trở nên không khả dụng, vẫn cho bỏ chọn. | `js_raid.html` |
| Đấu trường — đội hình | Minimon đang ở Phòng huấn luyện/vận chuyển; Minimon đang đi Raid nếu trạng thái Raid đã tải ở client | Card đội và khay chọn được đánh dấu mờ + lý do. Nút Ra trận disabled nếu đội có thành viên bị khóa; backend vẫn xác thực. | `js_ui.html`, `Stages.js` |
| Endless Đấu trường | Cooldown của mode; điều kiện đội hình như Đấu trường | Nút Ra trận đồng bộ với cooldown; cũng bị khóa khi đội có thành viên đang ở Phòng tập/đang Raid (khi trạng thái Raid đã có ở client). | `js_ui.html`, `Endless.js` |
| Chiến thuật (TS) | Cooldown/vé của mode; các điều kiện hành động trong lượt | Nút vào mode đã có điều kiện cooldown/vé. Chiêu trong trận disabled khi bị `tsBlock`; Minimon chọn ở TS không bị khóa bởi HP, dưỡng sức hoặc Phòng tập theo thiết kế/logic hiện hành. Không thay đổi các quy tắc này. | `js_static.html`, `Tsengine.js` |
| Tháp thủ (TD) | Cooldown/vé của mode; thiếu TD khi nâng cấp tháp | Nút vào mode phụ thuộc cooldown/vé; nút nâng cấp bị khóa khi không đủ TD hoặc đã đạt cấp tối đa. Pool Minimon được chọn ngẫu nhiên, không có picker chọn Minimon cá nhân. | `js_td.html`, `Tdenegine.js` |
| Gacha | Đang tải trạng thái; đang quay; hết vé; kho Minimon đầy | Nút Quay disabled khi đang tải/đang xử lý, hết vé hoặc kho đầy. | `js_gacha.html` |
| Huấn luyện chiêu / IV | Move Pool chưa đủ level; thiếu xu; Minimon đang ở phòng hoặc đang Phiêu lưu | Move row và nút thay chiêu disabled + lý do khi thiếu level/xu; nút mở huấn luyện disabled khi Minimon bị khóa; submit kiểm tra lại. | `js_train.html`, `js_ui.html`, `Training.js` |
| Tiến hóa | Chưa đủ level; thiếu vật phẩm; đang ở phòng/Phiêu lưu; còn thưởng Hub; đang ở GC pool/Raid (nếu trạng thái đã tải) | Nút Tiến hóa disabled + lý do; nhánh thiếu item disabled + tooltip; submit kiểm tra lại. | `js_evo.html`, `Evolution.js` |
| Túi đồ — chọn Minimon dùng item | Không đủ điều kiện theo loại item: đang bận, HP đầy, không dưỡng sức, level tối đa, thiếu điều kiện IV/đan… | Danh sách đã tính `ok/note`; card không hợp lệ disabled và giờ có tooltip/aria-label từ note. | `js_bag.html` |
| Trận realtime — chiêu Minimon | Cooldown; bị câm; Minimon đã gục; chiêu đang được xếp hàng | Cooldown có overlay tiến độ và trạng thái mờ; tooltip hiển thị thời gian còn lại. Click trong lúc hồi vẫn được phép vì hành vi hiện có là xếp hàng, tự tung khi hồi xong. Bị câm/gục thì nút disabled; chiêu đã xếp có dấu hiệu riêng. | `js_battle.html`, `css.html` |
| Cửa hàng Minimon / vật phẩm | Thiếu xu; kho đầy; tổng giá theo số lượng vượt số dư | Nút mua Minimon, mua vật phẩm và mở rộng kho có kiểm tra số dư/kho ở client. Đây là trạng thái đã có trước vòng UI-01E, cần browser QA lại. | `js_ui.html` |
| Phòng tập — mua phòng/Robot/nội thất/nâng cấp | Thiếu xu; phòng đang bận hoặc thao tác đang chờ | Nút mua và nâng cấp đã đồng bộ số dư; tooltip lý do thiếu xu được giữ lại khi refresh trạng thái. Cần browser QA lại. | `js_room.html` |

### Ghi chú về điều kiện khóa

- “Đang dưỡng sức” không tự động đồng nghĩa “không được chọn”. Raid/Đấu trường hiện áp dụng hệ số chỉ số khi đang dưỡng sức; không đổi thành cấm tham gia.
- TS chủ động không xét HP, dưỡng sức và Phòng huấn luyện cho đội hình theo logic hiện hành; không thêm khóa mới.
- Một số trạng thái Raid/GC/Hub cần có dữ liệu mode tương ứng ở client để hiển thị lý do tức thời. Backend vẫn kiểm tra cuối cùng nếu client chưa có dữ liệu mới nhất.
- Với skill realtime, click khi hồi chiêu vẫn có hiệu lực xếp hàng. Giao diện thể hiện rõ đây là queue, không giả vờ chiêu đang sẵn sàng tung ngay.

## 3. Các commit triển khai trong vòng audit

| Nhóm | Commit |
|---|---|
| RPG — Minimon đang tập | `191e138` |
| Training Room picker | `79100df` |
| Global Champion join picker | `c60a422` |
| Dungeon / 1vs1 tooltip | `498b0c5`, `5887571` |
| Gacha no-ticket/full-inventory guard | `657308c` |
| Raid picker reason + start guard | `198ad4b`, `124baf8` |
| Arena / Endless team availability | `8ef01a9` |
| Training actions / detail buttons | `d947890`, `f2928c4` |
| Evolution availability | `45156d2`, `a0ebb3b` |
| Global Champion fight picker | `aa2bb90` |
| Bag item-target tooltip | `0c795c4` |
| Realtime battle skill cooldown / queue | `3a42c22`, `0591a25` |

## 4. Kết quả kiểm tra source/harness

| Kiểm tra | Kết quả |
|---|---:|
| JavaScript syntax của 13 script blocks trong 13 file liên quan | **13/13 PASS** |
| Helper harness: lý do khóa GC join/fight, Raid, Arena, Evolution | **20/20 PASS** |
| Realtime skill cooldown/queue UI harness | **6/6 PASS** |
| Training Room picker render harness (vòng trước) | **3/3 PASS** |
| GC/Dungeon reason harness (vòng trước) | **9/9 PASS** |

Các harness này chỉ xác minh các hàm/đầu ra UI có mục tiêu; không thay thế test tích hợp trong trình duyệt.

## 5. Việc chưa được nghiệm thu

- Chưa chạy browser gameplay test thực tế trên GAS.
- Chưa chạy browser gameplay test thực tế trên Vercel cho toàn bộ ma trận.
- GAS chưa được publish riêng; GitHub commit không tự thay đổi deployment Apps Script.
- Tooltip hover/focus và thao tác chạm trên thiết bị thật vẫn cần kiểm tra.
- Không coi Vercel build `READY` là gameplay `PASS`.

Theo dõi runtime QA tại GitHub Issue **UI-01G**. Chỉ đánh dấu toàn bộ UI-01 `DONE` sau khi cả GAS và Vercel được kiểm thử riêng.

## 6. Vòng rà soát bổ sung — 14/12/2026

### 6.1. Chuẩn hóa nguồn trạng thái bận

Đã phát hiện và sửa vấn đề trước đây nhiều loại khóa bị gộp chung vào `roomIids`, sau đó dữ liệu Phòng tập có thể ghi đè danh sách GC/Raid. Source hiện tách các danh sách:

- `trainingIids`: Minimon ở phòng hoặc đang vận chuyển.
- `gcIids`: Minimon trong pool Global Champion.
- `raidIids`: thành viên chuyến Raid chưa kết thúc/nhận kết quả.
- `hubIids`: Minimon có thưởng đang chờ nhận tại Trung tâm.
- `roomIids`: danh sách hợp nhất tương thích với những màn hình cũ.

GAS tạo các danh sách riêng trong bootstrap. Vercel lấy trạng thái từ `training_rooms`, `gc_pool`, `raid_runs` và `reward_hub`. Các màn hình Hub, GC, Raid và Phòng tập đồng bộ lại danh sách riêng khi trạng thái được tải/làm mới.

Helper `minimonBusyReasons()` trả về mọi lý do cùng lúc; `minimonBusyReason()` ghép các lý do thành nội dung dùng chung cho tooltip/nhãn. Điều này tránh chỉ hiển thị một nguyên nhân khi một Minimon đồng thời bị nhiều khóa.

### 6.2. Gap đã sửa thêm

| Khu vực | Gap bổ sung | Trạng thái source |
|---|---|---|
| Global Champion — Đưa vào pool | Nút xác nhận trước đây sáng ngay cả khi chưa chọn Minimon | Đã disabled mặc định; chỉ bật khi chọn Minimon hợp lệ; có dòng hướng dẫn trạng thái để xem được trên cảm ứng |
| Huấn luyện chiêu | Minimon có thể trở nên bận khi popup đang mở; hàng chiêu và nút thay chiêu chưa cập nhật theo trạng thái mới | Đã tính lại lý do khi render; khóa hàng chiêu, nút thay chiêu và nút đổi IV; kiểm tra lại lúc xác nhận |
| Đấu trường — Lưu đội hình | Nút lưu có thể sáng khi đội dự thảo còn Minimon bị khóa | Đã khóa nút lưu, hiển thị lý do và kiểm tra lại ngay trước khi gửi lưu |
| Battle — Lưu đội hình | Nút lưu ở màn tổng quan chưa phản ánh Minimon đang ở Phòng tập/Raid | Đã khóa và hiển thị lý do trong tóm tắt đội |
| Nhiều lý do không khả dụng | Tooltip cũ chỉ trả về nguyên nhân đầu tiên | Đã trả về tất cả nguyên nhân đang áp dụng |
| Quản lý Minimon — Dùng vật phẩm | Một số item có điều kiện RPG khác nhau; không thể dùng chung một khóa RPG cho mọi loại | Đã xác định khóa RPG theo nhóm item; trạng thái nghỉ vẫn theo luật hiện tại, không tự biến thành khóa toàn cục |

### 6.3. Guard phía máy chủ đã đối chiếu/củng cố

- Vercel: bổ sung guard cho vào Phòng tập, bắt đầu Dungeon/Raid, thả Minimon, dùng vật phẩm, tiến hóa và kiểm tra pool GC tại các thao tác có liên quan.
- Vercel: sửa vị trí lấy `instanceId` của `useConsumable`; action này nhận item ID ở `args[1]`, Minimon ID ở `args[2]`.
- Vercel: phân biệt item dùng lên một Minimon với item dùng chung `restall`; chỉ áp dụng các guard theo đúng loại item.
- GAS: bổ sung kiểm tra tương ứng cho vào Phòng tập, Global Champion, thả Minimon, đổi vật phẩm cầm, học chiêu và đổi IV.
- Các điều kiện hiện có như nghỉ dưỡng trong Raid là hệ số chỉ số, không bị đổi thành điều kiện cấm. TS vẫn giữ luật chọn Minimon hiện tại; không tự khóa theo HP/dưỡng sức/Phòng tập.

### 6.4. Kiểm tra source trong vòng này

| Lớp kiểm tra | Kết quả |
|---|---:|
| JavaScript trong 13 file UI | **14/14 khối script PASS** |
| GAS/server scripts kiểm tra cú pháp | **9/9 file PASS** |
| Helper trạng thái khả dụng: rảnh, Room, GC, Raid, Hub, RPG, nhiều khóa đồng thời, danh sách hợp nhất | **8/8 PASS** |
| Training Room picker render harness | Kết quả 3/3 từ vòng trước; chưa chạy lại sau toàn bộ thay đổi mới |
| Browser gameplay trên GAS | **NOT RUN** |
| Browser gameplay trên Vercel | **NOT RUN** |

Các kết quả PASS ở đây là kiểm tra cú pháp/harness, không thay thế kiểm thử gameplay theo quy định trong `07_QA_AND_RELEASE.md`.

### 6.5. Release/runtime tại thời điểm ghi nhận

- Nhánh `main` hiện tại: `a2e32f9e02d6229bed9e8655febe087faa050d19`.
- Vercel Production gần nhất truy vấn được: READY tại commit `2216e898e91be3cb9b211e956a14d26b62064027`, còn thiếu commit mới nhất `a2e32f9`.
- Chưa tạo deployment thủ công; không vượt hạn mức deployment.
- GAS source đã cập nhật trên GitHub, nhưng chưa publish Apps Script.
- Issue UI-01G (#39) vẫn cần browser QA riêng cho GAS và Vercel, desktop và cảm ứng.

**Kết luận:** phần sửa source theo các gap đã xác nhận đang ở trạng thái REVIEW. Không đánh dấu UI-01 DONE cho đến khi cả hai runtime được chạy browser QA trên đúng commit triển khai.
