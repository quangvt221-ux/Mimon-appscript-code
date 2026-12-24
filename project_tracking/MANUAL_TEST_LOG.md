# Manual Test Log

Nhật ký các lần kiểm thử trực tiếp trên runtime game. Chỉ ghi kết quả đã thực hiện; không tự điền test lịch sử khi thiếu bằng chứng.

## Quy tắc

- Mỗi lần test là một record mới, không ghi đè lịch sử.
- GAS và Vercel phải ghi riêng, kể cả khi chạy cùng kịch bản.
- Ghi rõ mode/màn hình. Nếu test nhiều mode độc lập, tách record.
- Retest sau sửa lỗi tạo record mới và liên kết record trước.
- PASS chỉ xác nhận kịch bản, phiên bản và nền tảng được ghi; không đại diện cho toàn bộ mode/release.
- Không đưa mật khẩu, token hoặc dữ liệu nhạy cảm vào log.

## Bảng theo dõi

| ID | Thời gian (UTC+7) | Nền tảng | Mode / màn hình | Kịch bản | Kết quả | Vấn đề / xử lý | Evidence |
|---|---|---|---|---|---|---|---|
| — | Chưa có record | — | — | — | — | Chưa nhập test cũ vì thiếu bằng chứng | — |

Kết quả: `PASS`, `FAIL`, `BLOCKED`, `INCONCLUSIVE`, `NOT RUN`.

## Mẫu record

### MT-YYYYMMDD-NNN — Tên kịch bản

- **Thời gian:** YYYY-MM-DD HH:mm–HH:mm (UTC+7)
- **Nền tảng:** GAS / Vercel
- **Mode / màn hình:**
- **Phiên bản:** branch + commit SHA; deployment/version nếu biết
- **Kịch bản / điều kiện đầu:**
- **Expected:**
- **Actual:**
- **Kết quả:** PASS / FAIL / BLOCKED / INCONCLUSIVE
- **Vấn đề:** mô tả và bước tái hiện; ghi “Không phát hiện” nếu không có
- **Xử lý:** Open / Investigating / Fixed—Pending Retest / Retest Passed / Deferred / Accepted
- **Liên kết:** task/issue/PR/commit hoặc record retest
- **Evidence:** ảnh/video/log
- **Người test:**

## Cách ghi

1. Ghi record ngay sau khi test.
2. Nếu FAIL, mô tả expected và actual, kèm bước tái hiện.
3. Khi sửa xong, ghi commit và trạng thái Fixed—Pending Retest.
4. Chỉ ghi Retest Passed sau khi thực sự chạy lại trên runtime liên quan.
5. Không có evidence thì không tự kết luận PASS.
