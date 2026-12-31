# MOVEFX-03 – SUMMON THEO MINIMON ID (ĐẶC TẢ CẬP NHẬT)

> Tài liệu này thay thế phần mô tả Summon cũ trong `minimongame/js_status.html` về việc triệu hồi cùng loài với người tung chiêu. Đây là yêu cầu triển khai cho MOVEFX-03; chưa phải xác nhận code đã hoàn thành hoặc đã kiểm thử gameplay.

## 1. Mục tiêu

Cho phép Move triệu hồi **một Minimon được chỉ định bằng ID**, thay vì luôn tạo bản sao cùng loài với Minimon tung chiêu.

Ví dụ:

```text
summon-8(M001)
```

Nếu người tung chiêu là Minimon cấp 30, hiệu ứng tạo Minimon có ID `M001` ở cấp 22.

## 2. Cú pháp Effect mới

```text
summon-N(Mxxx)[%tỉ_lệ][&giây]
```

| Thành phần | Bắt buộc | Ý nghĩa |
|---|---|---|
| `summon-` | Có | Mã hiệu ứng triệu hồi |
| `N` | Có | Số cấp thấp hơn người tung chiêu |
| `(Mxxx)` | Có | ID Minimon cụ thể cần triệu hồi, ví dụ `(M001)` |
| `%tỉ_lệ` | Không | Xác suất kích hoạt Summon; mặc định 100% |
| `&giây` | Không | Thời gian tồn tại; mặc định 20 giây; `&0` là đến hết trận |

Không dùng `@self` trong cú pháp mới. Summon luôn thuộc phe của người tung chiêu; đây là hành vi mặc định, không cần cấu hình target.

## 3. Ví dụ hợp lệ

| Effect | Ý nghĩa |
|---|---|
| `summon-8(M001)` | Triệu hồi M001 thấp hơn người tung chiêu 8 cấp; xác suất 100%; tồn tại mặc định 20 giây |
| `summon-0(M015)` | Triệu hồi M015 cùng cấp người tung chiêu |
| `summon-5(M023)&30` | Triệu hồi M023 thấp hơn 5 cấp; tồn tại 30 giây |
| `summon-5(M023)%60` | Có 60% xác suất triệu hồi M023 thấp hơn 5 cấp |
| `summon-5(M023)%60&30` | Có 60% xác suất triệu hồi M023 thấp hơn 5 cấp; tồn tại 30 giây |

## 4. Quy tắc cấp độ và dữ liệu

Cấp độ Summon được tính theo:

```js
summonLevel = Math.max(1, casterLevel - N);
```

- `N` là số cấp thấp hơn tương đối, **không phải cấp độ tuyệt đối**.
- Không cho cấp độ Summon thấp hơn 1.
- Dùng ID trong ngoặc để tra cứu Minimon tương ứng từ nguồn dữ liệu Minimon hiện có.
- Minimon được tạo phải lấy đúng loài/định danh, hình ảnh/asset, hệ, chỉ số nền và bộ chiêu theo ID được chỉ định; sau đó tính chỉ số theo `summonLevel` bằng luồng khởi tạo Minimon hiện có.
- Không được lấy species/moveset của caster làm dữ liệu thay thế cho ID được chỉ định.
- Nếu ID không tồn tại hoặc không hợp lệ: bỏ qua hiệu ứng Summon một cách an toàn, không tạo đơn vị lỗi và không làm hỏng việc xử lý các hiệu ứng khác trong cùng Effect.

## 5. Xác suất kích hoạt

- Mặc định 100% nếu không có `%...`.
- `%50` nghĩa là 50% xác suất hiệu ứng Summon được kích hoạt.
- Tỷ lệ phải được kiểm tra trong miền hợp lệ 0–100; xử lý giá trị sai theo quy tắc parser hiện hành một cách an toàn.
- Kiểm tra xác suất trước khi tạo Minimon; thất bại thì không tạo đơn vị và không tiêu hao slot Summon.
- Không nhầm `%tỉ_lệ` với `SummonStatRate`: đây là hai thông số khác nhau.

## 6. Giữ nguyên các quy tắc Summon đang có

Trừ những điểm được thay đổi rõ trong tài liệu này, giữ nguyên hành vi MOVEFX-03 hiện tại:

- Summon là đơn vị chiến đấu thật, trong phạm vi mode đã hỗ trợ: Đấu trường, Đấu trực tiếp 1vs1 và Global Champion.
- Summon thuộc phe người tung chiêu.
- HP và sát thương áp dụng `SummonStatRate` theo Config; mặc định dự phòng hiện tại là 0,5 khi Config thiếu/sai. Không dùng tỷ lệ thành công `%...` để nhân chỉ số.
- Chỉ dùng loại AI A (theo hành vi Summon/Clone A hiện tại).
- Mới sinh bị khóa sử dụng chiêu trong 10 giây; vẫn được di chuyển và đánh thường theo logic hiện tại.
- Minimon được triệu hồi không được tiếp tục sử dụng Summon hoặc Clone.
- Không có hiệu ứng nổ khi bị hạ.
- Tối đa 3 Summon còn sống cùng một gốc triệu hồi.
- Thời gian mặc định 20 giây; `&0` tồn tại đến hết trận.
- Hết thời gian, kết thúc trận hoặc cleanup không kích hoạt nổ.

## 7. Những điểm code cần rà soát/sửa

Claude1 cần kiểm tra và cập nhật tối thiểu các khu vực liên quan, không giới hạn ở:

1. Parser `parseFx` trong `minimongame/js_status.html`: nhận dạng `summon-N(Mxxx)`, tùy chọn `%...` và `&...`; từ chối cú pháp thiếu N/ID hoặc sai định dạng.
2. Dữ liệu effect đã parse: lưu riêng `levelDelta`, `minimonId`, `successRate`, `duration`; không tái sử dụng nhầm trường.
3. Luồng tạo đơn vị trong `minimongame/Players.js` và các hàm liên quan: tạo đúng Minimon theo ID và cấp tính toán.
4. Khởi tạo chỉ số, bộ chiêu, asset và AI: dùng dữ liệu Minimon đích, đồng thời giữ các hệ số/giới hạn Summon đã có.
5. Chặn Summon/Clone dây chuyền đối với đơn vị được triệu hồi.
6. Cập nhật comment hướng dẫn Effect trong `js_status.html` để khớp đặc tả mới.
7. Rà soát Clone và Size Shift để bảo đảm không phát sinh hồi quy do dùng chung lifecycle/đơn vị chiến đấu.

Không tự ý thay đổi giới hạn số lượng, thời gian, AI, hệ số chỉ số hoặc phạm vi mode nếu không có yêu cầu riêng.

## 8. Kiểm thử bắt buộc

### Parser
- [ ] `summon-8(M001)` parse đúng: N=8, ID=M001, rate=100, duration=20.
- [ ] `summon-0(M015)` chấp nhận N=0.
- [ ] `summon-5(M023)%60&30` parse đúng mọi trường.
- [ ] Thiếu N, thiếu ngoặc/ID, ID sai định dạng, N âm hoặc N không phải số: không tạo Summon.
- [ ] ID không tồn tại: không tạo đơn vị lỗi.
- [ ] Tỷ lệ mặc định 100%; tỷ lệ 0 không tạo Summon; tỷ lệ 100 luôn qua bước xác suất.

### Logic
- [ ] Caster cấp 30 với `summon-8(M001)` tạo M001 cấp 22.
- [ ] Caster cấp 5 với `summon-8(M001)` tạo M001 cấp 1, không xuống cấp 0/âm.
- [ ] Summon có species, moveset và asset của M001, không phải của caster.
- [ ] SummonStatRate vẫn áp dụng độc lập với successRate.
- [ ] Summon luôn thuộc phe caster; không cần `@self`.
- [ ] Giữ nguyên giới hạn 3, khóa chiêu, thời gian tồn tại, AI, cleanup và chống Summon/Clone dây chuyền.
- [ ] Kiểm tra tương tác Summon với Clone và Size Shift.

### Báo cáo
- Ghi rõ file sửa, test đã chạy, kết quả từng nhóm và test nào chưa thể chạy.
- Không tuyên bố gameplay đã được kiểm thử nếu chỉ chạy parser/unit test.
- Không merge vào `main` hoặc deploy nếu chưa được chủ dự án cho phép.

## 9. Ví dụ cân bằng

Caster cấp 30 dùng:

```text
summon-8(M001)
```

Kết quả: tạo Minimon M001 cấp 22.

Caster cấp 12 dùng cùng Effect sẽ tạo M001 cấp 4. Như vậy sức mạnh cấp độ của Summon tự điều chỉnh theo cấp độ Minimon tung chiêu, trong khi ID cho phép nhà thiết kế Move chủ động chọn loài/role được triệu hồi.
