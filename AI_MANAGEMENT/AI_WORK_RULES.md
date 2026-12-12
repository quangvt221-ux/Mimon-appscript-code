# MINIMON BATTLE – AI WORK RULES

Phiên bản: 1.0  
Phạm vi: tất cả AI và cộng tác viên tham gia repository Minimon Code và repository Assets.

## 1. Vai trò của các AI

Vai trò là gợi ý phân công, không phải giới hạn năng lực:

- **ChatGPT:** kiến trúc, phân tích yêu cầu, đặc tả kỹ thuật, phản biện và review.
- **Claude:** phân tích sâu module, thuật toán, đề xuất/refactor code và review độc lập.
- **Google Antigravity:** thao tác codebase, triển khai nhiều file, chạy lệnh và kiểm thử tích hợp.

Có thể đổi vai trò theo nhiệm vụ. Không mặc định AI nào luôn đúng; mọi kết quả phải được kiểm chứng.

## 2. Trước khi làm việc

AI phải:
1. Đọc file này và tài liệu liên quan.
2. Xác nhận đang làm repository nào: Code hay Assets.
3. Xác nhận mục tiêu là GAS hay Vercel; nếu là tài liệu/asset dùng chung thì ghi rõ.
4. Kiểm tra branch, trạng thái Git và thay đổi chưa commit.
5. Đọc code hiện tại và lần theo các phụ thuộc liên quan.
6. Nêu rõ file dự kiến đọc, tạo, sửa và rủi ro.

Nếu working tree có thay đổi chưa rõ chủ sở hữu, không ghi đè; phải báo người dùng.

## 3. Ranh giới hai phiên bản

- GAS và Vercel là hai triển khai độc lập.
- Không tự ý chuyển module, cấu hình, API hoặc cách lưu trữ từ bản này sang bản kia.
- Không giả định hai phiên bản có cùng cấu trúc dữ liệu hoặc cùng khả năng runtime.
- Nếu đề xuất chia sẻ logic, phải mô tả phần nào là đặc tả chung và phần nào là code triển khai riêng.
- Mọi thay đổi có ảnh hưởng đến cả hai bản phải có hai đầu việc hoặc hai kế hoạch triển khai riêng.

## 4. Quy tắc sửa code

- Ưu tiên thay đổi nhỏ, đúng phạm vi; không viết lại toàn bộ file nếu không cần.
- Không xóa code, dữ liệu, asset hoặc cấu hình chỉ vì cho rằng không dùng.
- Không đổi tên hàm, biến, sheet, cột, key, endpoint, event hoặc schema nếu chưa đánh giá tác động.
- Không thay đổi luật chơi, chỉ số, công thức sát thương, tiến hóa, VFX timeline hoặc cân bằng game ngoài yêu cầu.
- Không tạo API, trường dữ liệu, tên file hoặc hành vi giả định rồi coi là hiện có.
- Giữ phong cách và quy ước code đang dùng, trừ khi task yêu cầu chuẩn hóa.
- Nếu phát hiện lỗi ngoài phạm vi, ghi vào báo cáo riêng; không tự tiện sửa.

## 5. Quy tắc làm việc song song

- Mỗi nhiệm vụ ghi rõ Task ID, repository, mục tiêu, phạm vi file và branch/worktree.
- Mỗi AI dùng branch hoặc worktree riêng.
- Không để hai AI chỉnh cùng một file đồng thời.
- Nếu hai nhiệm vụ cần cùng một file, phải tuần tự hóa hoặc chỉ định một AI tích hợp.
- Không cherry-pick/merge thay đổi của AI khác khi chưa kiểm tra diff và phụ thuộc.
- Không push force, reset hard, xóa branch hoặc ghi đè thay đổi của người khác nếu chưa được chủ dự án cho phép.

## 6. Tài nguyên và dữ liệu

- Repository Assets là nguồn tài nguyên chuẩn; không tự ý tạo bản sao khác làm nguồn chính.
- Không đổi tên, di chuyển, nén lại hoặc thay định dạng asset nếu chưa được giao.
- Tuân thủ đặc tả sprite sheet/VFX hiện hành trong tài liệu dự án.
- Không tự tạo hoặc sửa manifest theo suy đoán.
- Kiểm tra kích thước, định dạng, alpha, grid/frame và quy tắc đặt tên theo đặc tả đang có.

## 7. Bảo mật và môi trường

- Không commit API key, token, mật khẩu, service account, file `.env` chứa bí mật hoặc thông tin cá nhân.
- Không đưa thông tin đăng nhập vào prompt, issue hoặc log.
- Không thay đổi quyền truy cập repository, deployment secret hoặc dữ liệu production.
- Không chạy lệnh phá hủy dữ liệu hoặc lệnh triển khai production khi chưa có phê duyệt rõ ràng.
- Giữ nguyên file cấu hình môi trường; chỉ sửa khi task yêu cầu.

## 8. Kiểm thử

- Chỉ báo test PASS nếu đã thực sự chạy và có kết quả.
- Nêu rõ lệnh đã chạy, môi trường và kết quả.
- Nếu không thể chạy test, ghi `NOT RUN` và lý do.
- Kiểm tra lỗi console/build, đường dẫn asset, import/export, cấu hình và ảnh hưởng phụ thuộc phù hợp với task.
- Không tuyên bố hệ thống hoạt động hoàn chỉnh chỉ dựa trên việc code không báo lỗi cú pháp.

## 9. Hoàn thành nhiệm vụ

Mỗi nhiệm vụ phải có:
- Task ID và mục tiêu.
- Tóm tắt thay đổi.
- Danh sách file đã đọc/tạo/sửa/xóa.
- Các quyết định kỹ thuật và giả định.
- Test đã chạy và kết quả.
- Rủi ro, lỗi còn tồn tại và việc cần người dùng quyết định.
- Branch, commit hoặc Pull Request.
- Hướng dẫn kiểm tra lại.

## 10. Quyền phê duyệt

Chủ dự án là người quyết định cuối cùng về:
- Thay đổi luật chơi và đặc tả chuẩn.
- Thay đổi cấu trúc dữ liệu/API.
- Thay đổi kiến trúc GAS/Vercel.
- Thay đổi hoặc xóa asset chuẩn.
- Merge vào nhánh chính và triển khai production.
