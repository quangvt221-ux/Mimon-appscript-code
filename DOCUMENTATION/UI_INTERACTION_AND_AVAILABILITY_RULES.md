# QUY CHUẨN UI: TRẠNG THÁI NÚT BẤM VÀ MINIMON KHÔNG KHẢ DỤNG

**Phiên bản:** 1.0  
**Ngày:** 2026-12-14  
**Trạng thái:** Nguyên tắc thiết kế đã được chủ dự án yêu cầu  
**Phạm vi:** UI dùng chung cho Minimon Battle trên GAS và Vercel; mỗi runtime vẫn phải triển khai và kiểm thử theo hệ thống thực tế của mình.

## 1. Mục tiêu

Người chơi phải nhìn thấy ngay hành động nào có thể thực hiện và Minimon nào có thể được sử dụng. Giao diện không được làm người chơi hiểu nhầm rằng một thao tác đang khả dụng trong khi điều kiện thực tế chưa đáp ứng.

Hai quy tắc bắt buộc:

1. **Nút chỉ ở trạng thái bật/sáng khi thao tác thực sự có thể thực hiện ngay tại thời điểm đó.**
2. **Minimon không khả dụng phải được làm mờ, không cho chọn và có thông tin giải thích lý do.**

Đây là quy chuẩn trải nghiệm và phản hồi giao diện. Tài liệu này không tự đặt ra giá vàng, thời lượng cooldown, giới hạn lượt hoặc luật khóa Minimon.

## 2. Nguyên tắc chung

### 2.1. Trạng thái hiển thị phải phản ánh điều kiện thực tế

- Không bật sáng nút chỉ vì màn hình đã tải xong hoặc vì nút có thể nhận sự kiện click.
- Phải xét tất cả điều kiện cần thiết của hành động: tài nguyên, cooldown, lượt còn lại, quyền sở hữu, cấp độ, điều kiện mở khóa, trạng thái Minimon, trạng thái trận/hoạt động và điều kiện riêng của mode.
- Nếu chưa tải đủ dữ liệu để xác định khả năng thực hiện, giữ nút ở trạng thái chờ/khóa; không mặc định cho phép.
- Trạng thái phải được cập nhật khi dữ liệu liên quan thay đổi, không buộc người chơi rời màn hình rồi vào lại.

### 2.2. UI không thay thế xác thực phía server

- UI kiểm tra trước để hướng dẫn và tránh thao tác vô ích.
- Backend vẫn phải kiểm tra lại các điều kiện quan trọng ngay khi nhận yêu cầu, đặc biệt là vàng, vật phẩm, cooldown, lượt/ngày, khóa hoạt động và quyền sử dụng Minimon.
- Không được coi việc nút đang bật là bằng chứng backend sẽ chấp nhận yêu cầu.
- Nếu trạng thái thay đổi giữa lúc hiển thị và lúc gửi yêu cầu, backend là nguồn quyết định cuối cùng; UI phải thông báo rõ kết quả và đồng bộ lại trạng thái.

### 2.3. Không dùng trạng thái mờ để che giấu thông tin

- Làm mờ có nghĩa là không khả dụng, không có nghĩa là Minimon bị ẩn hoặc dữ liệu bị mất.
- Vẫn phải nhận diện được Minimon: hình ảnh, tên và thông tin cơ bản không được tối đến mức không thể đọc.
- Không dùng màu sắc làm tín hiệu duy nhất; cần có tooltip, biểu tượng hoặc nhãn trạng thái phù hợp.

## 3. Quy chuẩn trạng thái nút bấm

### 3.1. Các trạng thái tối thiểu

| Trạng thái | Hiển thị | Hành vi |
|---|---|---|
| Khả dụng (enabled) | Màu sắc/độ sáng bình thường của nút có thể thao tác; thể hiện rõ là CTA | Cho phép click/tap và bắt đầu hành động |
| Không khả dụng (disabled) | Giảm độ nổi bật, không dùng hiệu ứng sáng/nhấp nháy như CTA | Không mở xác nhận, không gửi request, không thực hiện hành động |
| Đang xử lý (pending) | Có chỉ báo đang xử lý; khóa thao tác lặp | Không gửi thêm yêu cầu trùng lặp |
| Đang tải điều kiện (loading) | Trạng thái chờ rõ ràng, tránh hiển thị nút như đã sẵn sàng | Chưa cho thực hiện cho đến khi xác định được điều kiện |

Không tự ý ẩn một nút chỉ vì người chơi chưa đủ điều kiện nếu việc giữ nút ở trạng thái disabled giúp họ hiểu tính năng và điều kiện cần có. Chỉ ẩn khi hành động thực sự không áp dụng cho ngữ cảnh hoặc việc hiển thị sẽ gây hiểu nhầm.

### 3.2. Điều kiện bật nút

Nút chỉ được bật khi **tất cả** điều kiện cần thiết của hành động đều đạt.

Ví dụ:

- **Mua bằng vàng:** số vàng hiện tại phải lớn hơn hoặc bằng giá mua.
- **Sử dụng kỹ năng/vật phẩm:** cooldown đã kết thúc và còn đủ tài nguyên cần thiết.
- **Bắt đầu hoạt động/trận:** còn lượt, đủ điều kiện mode và không có khóa xung đột.
- **Chọn Minimon:** Minimon đang khả dụng trong đúng mode và không bị khóa bởi hoạt động khác.
- **Nâng cấp:** đủ vàng/vật phẩm, đạt yêu cầu cấp độ và không có tác vụ nâng cấp đang chạy.

Với cooldown:

- Còn thời gian hồi: nút disabled.
- Hết thời gian hồi: nút được bật lại ngay khi UI nhận được trạng thái mới.
- Nếu có bộ đếm, bộ đếm phải phản ánh thời gian còn lại; không tự bật sớm do sai lệch đồng hồ phía client.

Với vàng/tài nguyên:

- **Số dư nhỏ hơn giá:** disabled.
- **Số dư bằng giá:** enabled nếu không còn điều kiện nào khác bị thiếu.
- **Số dư lớn hơn giá:** enabled nếu không còn điều kiện nào khác bị thiếu.

### 3.3. Phản hồi khi nút disabled

Khi nguyên nhân không hiển nhiên, người chơi phải biết vì sao nút không dùng được. Có thể dùng tooltip, dòng mô tả bên cạnh hoặc thông báo ngắn gắn với nút.

Ví dụ nội dung:

- “Không đủ vàng — cần 500, hiện có 320.”
- “Đang hồi chiêu — còn 00:18.”
- “Đã sử dụng hết lượt hôm nay.”
- “Cần đạt cấp 10 để mở tính năng này.”

Không hiển thị giá trị hoặc thời gian giả định. Chỉ hiển thị số liệu mà client có dữ liệu đáng tin cậy.

### 3.4. Hành vi bị cấm

Khi nút đang disabled/loading/pending:

- Không mở hộp xác nhận mua hoặc sử dụng.
- Không gọi API/RPC chỉ để rồi nhận lỗi điều kiện đã biết trước.
- Không trừ vàng, vật phẩm hoặc lượt ở giao diện.
- Không chạy animation thành công hoặc thông báo thành công giả.
- Không cho click liên tục tạo nhiều yêu cầu.
- Không bật lại nút dựa trên dữ liệu cache cũ sau khi số dư hoặc trạng thái đã thay đổi.

Backend vẫn phải kiểm tra lại các điều kiện kể cả khi UI đã kiểm tra.

## 4. Quy chuẩn danh sách chọn Minimon

### 4.1. Cách hiển thị

Trong mọi màn hình có danh sách chọn Minimon:

- Minimon khả dụng: hiển thị bình thường và có thể chọn.
- Minimon không khả dụng: vẫn hiển thị nhưng phải được làm mờ/giảm độ nổi bật rõ ràng.
- Minimon không khả dụng: không cho chọn, không được thêm vào đội hình hoặc danh sách xác nhận.
- Minimon đang được chọn hợp lệ: có dấu hiệu selected riêng; không dùng chung dấu hiệu selected với dấu hiệu unavailable.
- Không làm mờ Minimon khả dụng chỉ vì nó chưa được chọn.

Hiệu ứng làm mờ không được quá mạnh đến mức người chơi không nhận ra nhân vật. Có thể dùng giảm bão hòa, lớp phủ tối, giảm độ sáng hoặc biểu tượng khóa/trạng thái; chọn cách phù hợp với giao diện hiện tại.

### 4.2. Tooltip lý do không khả dụng

Khi người chơi đưa chuột lên Minimon không khả dụng, phải hiển thị lý do cụ thể. Trên desktop, tooltip phải hoạt động khi hover và khi phần tử nhận focus bằng bàn phím.

Ví dụ lý do:

- “Đang tập luyện.”
- “Đang dưỡng sức — còn 01:23:45.”
- “Đang được sử dụng ở chế độ Đấu trường.”
- “Đang tham gia Dungeon.”
- “Đang trong trận/hoạt động khác.”
- “Đã dùng hết lượt hôm nay.”
- “Không đáp ứng điều kiện của mode này.”
- “Chưa mở khóa hoặc chưa sở hữu.”

Đây là ví dụ nội dung, không phải xác nhận rằng mọi trạng thái trên đã được triển khai trong mọi mode. Chỉ hiển thị lý do mà hệ thống đã xác định được từ dữ liệu thực tế.

### 4.3. Hỗ trợ thiết bị cảm ứng

Thiết bị cảm ứng không có hover. Vì vậy, không được thiết kế tooltip theo cách chỉ người dùng chuột mới xem được.

Cần có cách tương đương, ví dụ:

- Biểu tượng thông tin/khóa trên ô Minimon để chạm xem lý do; hoặc
- Chạm vào vùng thông tin của ô để mở lý do nhưng không chọn Minimon.

Không được để thao tác chạm xem lý do vô tình thêm Minimon không khả dụng vào đội hình.

### 4.4. Nhiều lý do cùng lúc

Một Minimon có thể đồng thời vi phạm nhiều điều kiện. Khi đó:

- Không được chỉ hiển thị một lý do nếu điều kiện khác cũng khiến Minimon tiếp tục không khả dụng sau khi lý do đầu tiên kết thúc.
- Tooltip có thể liệt kê nhiều lý do theo dạng ngắn gọn, dễ đọc.
- Nếu có thời điểm mở khóa dự kiến, chỉ hiển thị khi dữ liệu xác định được thời điểm đó.
- Khi một lý do được gỡ, phải đánh giá lại toàn bộ điều kiện; không tự động chuyển sang khả dụng nếu vẫn còn lý do khác.

### 4.5. Trạng thái thay đổi khi màn hình đang mở

Danh sách phải được cập nhật khi có thay đổi liên quan, tối thiểu gồm:

- Minimon bắt đầu/kết thúc tập luyện hoặc dưỡng sức.
- Minimon được đưa vào/rời khỏi một mode hoặc hoạt động.
- Trận đấu/hoạt động bắt đầu, kết thúc hoặc bị hủy.
- Lượt sử dụng trong ngày thay đổi hoặc được làm mới theo quy tắc hiện hành.
- Dữ liệu đội hình, tài khoản hoặc điều kiện mở khóa thay đổi.

Nếu Minimon đang được chọn trở thành không khả dụng trước khi xác nhận hành động, phải bỏ chọn hoặc chặn xác nhận và nêu lý do. Không gửi yêu cầu bằng lựa chọn đã hết hiệu lực.

## 5. Chuẩn hóa thông tin lý do

Để giao diện không phải tự suy đoán nội dung, mỗi màn hình cần lấy trạng thái khả dụng từ logic kiểm tra của mode/backend tương ứng.

Về mặt thiết kế, nên biểu diễn kết quả kiểm tra theo cấu trúc logic:

~~~text
available: true | false
reasons:
  - code: mã lý do ổn định
    message: nội dung hiển thị cho người chơi
    until: thời điểm kết thúc (nếu có và xác định được)
~~~

Các mã dưới đây là **gợi ý chuẩn hóa**, không phải khẳng định API/schema hiện tại đã có:

| Mã gợi ý | Ý nghĩa |
|---|---|
| INSUFFICIENT_CURRENCY | Không đủ vàng/tài nguyên |
| COOLDOWN_ACTIVE | Đang hồi chiêu |
| TRAINING_ACTIVE | Đang tập luyện |
| RECOVERY_ACTIVE | Đang dưỡng sức |
| MODE_LOCKED | Đang bị khóa bởi mode/hoạt động khác |
| IN_BATTLE | Đang trong trận |
| DAILY_LIMIT_REACHED | Đã hết lượt trong ngày |
| MODE_INCOMPATIBLE | Không đáp ứng điều kiện của mode |
| NOT_OWNED | Chưa sở hữu |
| NOT_UNLOCKED | Chưa mở khóa |
| ACTION_PENDING | Đang xử lý một thao tác khác |

Quy định:

- Mã lý do dùng cho logic; nội dung message dùng cho người chơi.
- Không phụ thuộc vào việc phân tích chuỗi tiếng Việt để suy ra trạng thái.
- Không để mỗi màn hình tự tạo một thông điệp khác nhau cho cùng một nguyên nhân, trừ khi cần bổ sung ngữ cảnh.
- Không tạo mã hoặc trường dữ liệu mới trong backend chỉ bằng cách làm theo bảng gợi ý; việc thay đổi API/schema phải được kiểm tra và phê duyệt riêng.

## 6. Quy tắc đồng bộ và độ tin cậy

- Các điều kiện thay đổi theo thời gian phải được cập nhật khi hết thời gian, không chờ người chơi tải lại trang.
- Số dư vàng/vật phẩm phải được đồng bộ sau khi có giao dịch hoặc cập nhật số dư.
- Khi request thất bại vì điều kiện đã thay đổi, hiển thị lý do từ phản hồi backend (nếu có), tải lại trạng thái liên quan và cập nhật nút/danh sách.
- Tránh để nhiều thành phần trên cùng màn hình dùng các bản sao trạng thái không đồng nhất.
- Không dùng thời gian client làm căn cứ cuối cùng cho giới hạn lượt/ngày hoặc cooldown có ý nghĩa bảo vệ dữ liệu; backend phải xác thực theo nguồn thời gian của hệ thống.
- Phân biệt lỗi mạng/lỗi tải dữ liệu với điều kiện gameplay không khả dụng. Không hiển thị nhầm “đang dưỡng sức” khi thực tế chỉ là chưa lấy được dữ liệu.

## 7. Phạm vi áp dụng

Chuẩn này áp dụng cho mọi màn hình có nút hành động hoặc chọn Minimon, bao gồm nhưng không giới hạn:

- Đấu trường, 1vs1, Global Champion.
- Phiêu lưu/RPG, Dungeon, Raid.
- Tháp thủ/TD, Chiến thuật/TS và các mode khác.
- Phòng tập, tiến hóa, đội hình, Gacha, Shop, túi đồ và các màn hình quản lý Minimon.
- Gallery/test tool nếu có thao tác mô phỏng trạng thái người chơi; cần ghi rõ khác biệt nếu chỉ là công cụ thử nghiệm.

GAS và Vercel phải được đánh giá riêng ở tầng triển khai. Một bên đạt yêu cầu không có nghĩa bên còn lại tự động đạt.

## 8. Tiêu chí nghiệm thu UI/QA

### 8.1. Nút bấm

- [ ] Đủ vàng: nút bật; thiếu vàng: nút disabled.
- [ ] Số vàng bằng đúng giá: nút vẫn bật nếu không còn điều kiện khác bị thiếu.
- [ ] Số vàng thay đổi khi màn hình đang mở: trạng thái nút được cập nhật.
- [ ] Cooldown còn thời gian: nút disabled và hiển thị thời gian còn lại nếu có dữ liệu.
- [ ] Cooldown vừa kết thúc: nút tự bật khi đủ các điều kiện khác.
- [ ] Đang loading/pending: không thể gửi thao tác lặp.
- [ ] Disabled: không mở hộp xác nhận, không gọi request và không tạo hiệu ứng thành công giả.
- [ ] Backend vẫn từ chối an toàn nếu điều kiện thay đổi sau khi UI kiểm tra.

### 8.2. Chọn Minimon

- [ ] Minimon khả dụng hiển thị bình thường và chọn được.
- [ ] Minimon không khả dụng bị làm mờ và không chọn được.
- [ ] Hover/focus hiển thị đúng lý do.
- [ ] Trên màn hình cảm ứng có cách xem lý do tương đương.
- [ ] Nhiều lý do được hiển thị đầy đủ hoặc có cách mở rộng để xem.
- [ ] Khi trạng thái thay đổi, Minimon được cập nhật đúng.
- [ ] Minimon đã chọn nhưng sau đó trở nên không khả dụng sẽ không thể tiếp tục qua bước xác nhận.
- [ ] Nội dung tooltip không che mất thông tin quan trọng và không vượt khỏi vùng hiển thị.

### 8.3. Kiểm thử đa môi trường

- [ ] Kiểm thử riêng trên GAS.
- [ ] Kiểm thử riêng trên Vercel.
- [ ] Kiểm thử desktop và thiết bị cảm ứng.
- [ ] Kiểm thử các mode có quy tắc khóa Minimon khác nhau.
- [ ] Ghi nhận rõ PASS, FAIL, NOT RUN và môi trường kiểm thử; không coi build thành công là gameplay PASS.

## 9. Hướng dẫn cho AI/coder khi triển khai

Trước khi sửa code:

1. Xác định màn hình, nút hoặc danh sách Minimon cần áp dụng.
2. Lần theo hàm dựng giao diện, hàm kiểm tra điều kiện, nguồn dữ liệu trạng thái và backend xác thực.
3. Liệt kê đầy đủ các điều kiện bật/tắt và nguồn xác định từng lý do.
4. Kiểm tra cách làm mới dữ liệu khi vàng, cooldown, lượt hoặc trạng thái Minimon thay đổi.
5. Xác nhận phạm vi GAS/Vercel và các mode chịu ảnh hưởng.

Khi triển khai:

- Tái sử dụng logic kiểm tra hiện có nếu phù hợp; không tạo bộ điều kiện thứ hai mâu thuẫn với backend.
- Tách logic xác định khả dụng khỏi phần trình bày nếu kiến trúc hiện tại cho phép.
- Dùng chung quy tắc hiển thị; không mặc định dùng chung backend hoặc schema giữa GAS và Vercel.
- Không tự thay đổi giá, cooldown, lượt/ngày, quy tắc khóa hoặc quyền sử dụng Minimon.
- Không sửa ngoài phạm vi task được giao.

Khi bàn giao:

- Liệt kê từng màn hình/mode đã áp dụng.
- Nêu rõ các lý do đã hỗ trợ và các lý do chưa có dữ liệu để xác định.
- Báo cáo file/hàm thay đổi, test, môi trường, commit và trạng thái triển khai.
- Phân biệt kiểm thử unit, UI harness, gameplay thật và deployment smoke test.

## 10. Những nội dung không được suy diễn từ tài liệu này

Tài liệu chỉ chuẩn hóa cách **hiển thị và phản hồi trạng thái khả dụng**. Không được tự suy ra:

- Thời lượng dưỡng sức hoặc cooldown.
- Số lượt mỗi ngày hoặc thời điểm reset lượt.
- Giá vàng, chi phí vật phẩm/nâng cấp.
- Danh sách mode khóa chéo Minimon.
- Minimon nào được phép tham gia từng mode.
- Cấu trúc database, API, Sheet hoặc tên trường backend hiện có.

Các nội dung trên phải lấy từ luật game, cấu hình, code và quyết định đã được chủ dự án xác nhận.
