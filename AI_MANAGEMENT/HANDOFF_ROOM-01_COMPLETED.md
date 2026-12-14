# ROOM-01 — Fix nút Nâng cấp Phòng tập

**Trạng thái:** DONE — đã commit vào `main` và triển khai Production Vercel.  
**Ngày hoàn thành:** 14/12/2026  
**Repository:** `quangvt221-ux/Mimon-appscript-code`  
**Task:** ROOM-01 (GitHub issue #25; thuộc QA-FIX-01 / issue #24)  
**Phạm vi:** Shared UI, dùng chung nguồn giao diện GAS và Vercel.

## 1. Kết quả

Nút **Nâng cấp** trong Phòng tập được khóa khi người chơi không đủ xu; không mở hộp xác nhận và không gọi API. Nút tự đồng bộ trạng thái khi số xu thay đổi. Có kiểm tra lại số xu ở cả thời điểm mở xác nhận và ngay trước khi gửi yêu cầu nâng cấp.

Giữ nguyên giá nâng cấp, luật nâng cấp, phần thưởng, API, dữ liệu, schema và xác thực phía server.

## 2. Thay đổi mã nguồn

- **File:** `minimongame/js_room.html`
- Bổ sung điều kiện khóa nút theo trạng thái sẵn sàng/bận và số xu hiện tại.
- Bổ sung kiểm tra xu trong `roomUpDo` và `roomUpGo`.
- Bổ sung `roomCoinSync()` để cập nhật nút mà không vẽ lại toàn bộ màn hình.
- Đồng bộ sau `refreshCoins()`.
- Không thay đổi logic xác thực server; GAS và Vercel/Supabase vẫn kiểm tra số dư ở phía server.

## 3. Git và triển khai

- **Nhánh:** `main` (commit trực tiếp).
- **Commit:** `a211417b24ab28d66768f2a2c7e4b2dbb359affe`
- **Commit message:** `fix(room): prevent upgrades without enough coins`
- **File thay đổi:** `minimongame/js_room.html`
- **Vercel project:** `myminimon`
- **Production URL:** https://myminimon.vercel.app
- **Deployment ID:** `dpl_C7SbGYPPZ4GZFfeR4s817nC1HrXx`
- **Deployment state:** `READY`; alias Production `myminimon.vercel.app` đã gắn vào deployment mới.

## 4. Kiểm thử và bằng chứng

**PASS**
- Kiểm tra cú pháp JavaScript.
- Harness logic với số xu 399 / 400 / 401: khóa khi thiếu xu; cho phép khi đủ xu.
- Harness số xu giảm sau khi màn hình đã vẽ: nút được khóa lại.
- Harness kiểm tra lần cuối trước API: không gọi API khi thiếu xu.
- Harness trạng thái `ROOM.ready=false`: nút vẫn bị khóa.
- Build client Vercel: thành công; bundle có logic mới.
- Vercel Production build: `Compiled successfully`, deployment `READY`.

**NOT RUN**
- Chưa thực hiện thao tác gameplay bằng tài khoản người chơi thật trên trình duyệt Production.
- Chưa gửi request thử nghiệm ghi dữ liệu lên database Production.
- Chưa xác nhận bằng thao tác trình duyệt thật trên bản GAS.

Vì vậy, task được đánh dấu **DONE về mặt sửa mã nguồn và triển khai Vercel**; không ghi nhận là đã hoàn tất kiểm thử gameplay thủ công trên Production.

## 5. Hướng dẫn xác nhận sau triển khai

Mở https://myminimon.vercel.app, nhấn `Ctrl + F5`, vào Phòng tập và kiểm tra:
1. Xu ít hơn giá nâng cấp: nút bị khóa.
2. Xu bằng hoặc lớn hơn giá nâng cấp: nút được bật.
3. Số xu giảm xuống dưới giá nâng cấp: nút tự khóa lại.

## 6. Phạm vi ngoài task

Không sửa các nút Robot/Nội thất hoặc các cơ chế nâng cấp khác trong Phòng tập.
