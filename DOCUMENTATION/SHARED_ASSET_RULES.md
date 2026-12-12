# MINIMON BATTLE – SHARED ASSET RULES

## 1. Vai trò repository Assets

Repository Assets là nguồn quản lý tài nguyên game. GAS và Vercel có thể sử dụng cùng tài nguyên nhưng cách tải, lưu trữ và đường dẫn triển khai có thể khác nhau.

Không giả định rằng hai phiên bản dùng chung URL hoặc cùng cơ chế load asset.

## 2. Nguyên tắc

- Không tự ý xóa, đổi tên hoặc di chuyển asset chuẩn.
- Không tạo bản sao làm nguồn chuẩn thứ hai.
- Không thay thế asset đã được tích hợp nếu chưa có yêu cầu.
- Không commit file build/cache hoặc file tạm nếu không thuộc quy trình dự án.
- Kiểm tra manifest và các tham chiếu trước khi thay đổi.
- Mọi thay đổi asset phải ghi rõ asset ID, tên file, phiên bản và nơi đang sử dụng.

## 3. Sprite sheet

Tuân thủ đặc tả sprite sheet mới nhất đã được chủ dự án xác nhận trong repository. Không lấy một quy chuẩn cũ trong lịch sử trao đổi để ghi đè quy chuẩn mới hơn.

Khi task yêu cầu tạo/sửa sprite sheet, phải xác minh:
- Canvas tổng.
- Số cột và số hàng.
- Kích thước từng frame.
- Nền alpha/transparency.
- Lề an toàn và khoảng cách giữa các frame.
- Nhân vật nằm trọn trong frame.
- Quy tắc tên file và manifest.

Nếu đặc tả đang mâu thuẫn hoặc chưa rõ, dừng và hỏi chủ dự án.

## 4. VFX

Trước khi sửa VFX, đọc đặc tả VFX hiện hành:
- ID và mapping asset.
- Grid/frame.
- Timeline.
- Cast/projectile/impact.
- Collision, multi-hit, interrupt và duration.
- Quy tắc render layer và trạng thái.

Không tự đổi cú pháp hoặc timeline đã được game engine sử dụng.

## 5. Manifest và tham chiếu

- Manifest là nguồn xác định mapping nếu dự án đã quy định như vậy.
- Không tự tạo ID trùng.
- Không đổi ID chỉ để làm tên dễ đọc.
- Khi thêm asset, cập nhật đúng manifest và kiểm tra tham chiếu.
- Báo rõ những module GAS/Vercel cần cập nhật riêng.

## 6. Báo cáo thay đổi

Mọi PR asset cần liệt kê:
- Asset thêm/sửa/xóa.
- Kích thước và định dạng.
- ID/manifest thay đổi.
- Phiên bản game có sử dụng.
- Kiểm tra hiển thị/tham chiếu đã thực hiện.
