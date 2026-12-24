# MANUAL TEST LOG — Nhật ký kiểm thử thủ công

**Mục đích:** Ghi nhận các lần kiểm thử trực tiếp trên game/runtime, kết quả quan sát được, vấn đề phát hiện và cách xử lý đến khi xác minh lại.

> Nhật ký append-only. Mỗi lần manual test là một record mới; không ghi đè hoặc xóa kết quả cũ. Khi test lại sau khi sửa, tạo record mới và liên kết record trước đó.

## 1. Quy ước ghi nhận

### 1.1. Thông tin bắt buộc

| Trường | Nội dung cần ghi |
|---|---|
| **Thời gian** | Ngày, giờ bắt đầu/kết thúc; ghi rõ múi giờ (mặc định Asia/Ho_Chi_Minh, UTC+7). |
| **Nền tảng** | GAS hoặc Vercel; ghi URL/Deployment ID nếu cần và không chứa thông tin bí mật. |
| **Chế độ** | Arena/Đấu trường, 1vs1, Global Champion, RPG, TD, Dungeon, TS/Static, Gacha, Shop… ghi đúng màn/chế độ đã test. |
| **Phiên bản** | Branch và commit SHA; với runtime online ghi thêm deployment/version nếu xác định được. |
| **Kịch bản** | Điều kiện ban đầu, thao tác thực hiện, dữ liệu/Minimon/Move liên quan. |
| **Kết quả** | Expected và Actual; ghi PASS/FAIL/BLOCKED/INCONCLUSIVE. |
| **Vấn đề** | Mô tả lỗi quan sát được, mức độ ảnh hưởng và các bước tái hiện. Nếu không có, ghi “Không phát hiện”. |
| **Xử lý** | Chưa xử lý / Đang xử lý / Đã sửa chờ retest / Retest PASS / Không tái hiện / Chấp nhận tồn tại; kèm commit/task/incident liên quan. |
| **Bằng chứng** | Screenshot, video, log, link issue/PR hoặc mô tả vị trí lưu evidence. |
| **Người test** | Người trực tiếp thực hiện test. |

### 1.2. Trạng thái kết quả

- **PASS:** Kết quả thực tế đáp ứng expected result trong phạm vi kịch bản đã chạy.
- **FAIL:** Có sai khác có thể tái hiện hoặc quan sát rõ.
- **BLOCKED:** Không thể chạy test do môi trường, dữ liệu, quyền truy cập hoặc dependency.
- **INCONCLUSIVE:** Đã chạy nhưng bằng chứng chưa đủ để kết luận.
- **NOT RUN:** Đã lên kế hoạch nhưng chưa thực hiện.

Không dùng PASS cho việc chỉ kiểm tra source, syntax, unit test hoặc build. Những kết quả đó thuộc Coding Tests; manual test phải có thao tác trực tiếp trên nền tảng được ghi.

### 1.3. Trạng thái xử lý vấn đề

- **Open:** Đã ghi nhận, chưa có hướng xử lý hoàn tất.
- **Investigating:** Đang xác định nguyên nhân.
- **Fixed — Pending Retest:** Đã có sửa đổi, chưa kiểm thử lại.
- **Retest Passed:** Đã kiểm thử lại và xác nhận hết lỗi trong kịch bản liên quan.
- **Not Reproduced:** Chưa tái hiện được; phải ghi điều kiện và bằng chứng.
- **Accepted:** Owner chấp nhận tồn tại trong phạm vi xác định; phải dẫn quyết định nếu có.
- **Deferred:** Hoãn xử lý, phải ghi lý do và liên kết task nếu có.

“Đã sửa” không đồng nghĩa “đã hết lỗi”; chỉ chuyển sang **Retest Passed** sau khi chạy lại trên nền tảng liên quan.

## 2. Danh sách manual test

Mỗi dòng là một lần test. Dùng ID tăng dần, không tái sử dụng.

| Test ID | Thời gian (UTC+7) | Nền tảng | Chế độ | Nội dung/kịch bản | Kết quả | Vấn đề chính | Trạng thái xử lý | Evidence / liên kết |
|---|---|---|---|---|---|---|---|---|
| MT-YYYYMMDD-001 |  |  |  |  | NOT RUN |  |  |  |

## 3. Hồ sơ chi tiết cho mỗi lần test

Sao chép mẫu dưới đây cho từng lần kiểm thử và thay ID bằng mã duy nhất.

### MT-YYYYMMDD-NNN — [Tên kịch bản]

- **Thời gian bắt đầu:** YYYY-MM-DD HH:mm (UTC+7)
- **Thời gian kết thúc:** YYYY-MM-DD HH:mm (UTC+7)
- **Người test:**
- **Nền tảng:** GAS / Vercel / Khác
- **Runtime / URL / Deployment:**
- **Branch:**
- **Commit SHA:**
- **Chế độ / màn hình:**
- **Task liên quan:**
- **Test trước / test lại:** Initial / Retest of MT-…

#### Mục tiêu và điều kiện ban đầu

- **Mục tiêu:**
- **Tài khoản/dữ liệu/đội hình liên quan:** Không ghi mật khẩu, token hoặc dữ liệu nhạy cảm.
- **Điều kiện trước test:**

#### Các bước thực hiện

1.
2.
3.

#### Expected result

-

#### Actual result

-

#### Kết quả kiểm thử

- **Status:** NOT RUN / PASS / FAIL / BLOCKED / INCONCLUSIVE
- **Phạm vi đã xác minh:**
- **Phạm vi chưa xác minh:**

#### Vấn đề phát hiện

- **Mô tả:**
- **Mức độ:** Critical / High / Medium / Low / Observation
- **Tần suất:** Always / Intermittent / Once / Not reproduced
- **Bước tái hiện:**
- **Ảnh hưởng:**

Nếu không có vấn đề, ghi rõ: **Không phát hiện vấn đề trong phạm vi kịch bản đã chạy.**

#### Xử lý và xác minh lại

- **Trạng thái xử lý:** Open / Investigating / Fixed — Pending Retest / Retest Passed / Not Reproduced / Accepted / Deferred
- **Nguyên nhân xác định:**
- **Cách xử lý:**
- **Task / Issue / PR / Commit sửa lỗi:**
- **Test retest liên quan:**
- **Kết quả retest và thời gian:**
- **Ghi chú còn tồn tại:**

#### Bằng chứng

- Screenshot/video:
- Log:
- Link/artifact:

## 4. Quy tắc tổng hợp và truy nguyên

1. Mỗi lần chạy trên một nền tảng là một record riêng. Nếu cùng kịch bản chạy trên GAS và Vercel, tạo hai record để không trộn kết quả.
2. Nếu cùng một lần test có nhiều chế độ độc lập, tách record theo chế độ khi kết quả hoặc vấn đề có thể khác nhau.
3. Khi phát hiện lỗi, ghi lại expected/actual và bước tái hiện trước khi sửa.
4. Sau khi sửa, tạo record retest mới; liên kết “Test trước / test lại” giữa hai record.
5. Một lỗi có thể liên quan nhiều lần test. Dùng cùng Task/Issue/Incident ID để gom lịch sử, không xóa các lần test cũ.
6. Manual test PASS chỉ xác nhận kịch bản và môi trường được ghi; không tự động chứng minh toàn bộ mode, nền tảng hoặc release đã đạt acceptance.
7. Không ghi bí mật, token, mật khẩu hoặc dữ liệu cá nhân vào log/evidence.
8. Chỉ ghi nhận runtime/deployment đã thực sự được mở và test; commit trên GitHub không tự chứng minh code đã được triển khai lên GAS hoặc Vercel.

## 5. Chỉ số theo dõi (cập nhật khi cần)

- Tổng số lần manual test:
- PASS:
- FAIL:
- BLOCKED:
- INCONCLUSIVE:
- Vấn đề Open:
- Vấn đề Fixed — Pending Retest:
- Vấn đề Retest Passed:
- Lần cập nhật gần nhất:
