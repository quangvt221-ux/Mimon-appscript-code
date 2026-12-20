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

## 5. Quy tắc một branch duy nhất theo chỉ đạo Owner

Khi Owner chỉ định chỉ dùng một branch cho một task lớn (hiện tại áp dụng TASK-0024 Raid), quy tắc này được ưu tiên hơn các ví dụ branch/worktree riêng ở mục 5 cũ và mọi quy ước song song chung:

1. Chỉ sử dụng branch hiện có: `feature/raid-01-audit-tests` cho toàn bộ TASK-0024, gồm RAID-01, RAID-02, RAID-03... và QA/fix tiếp theo.
2. **Không tạo branch mới**, không tách branch theo RAID-xx, không tạo worktree/PR nhánh phụ. Claude1 là người thực hiện chính; AI khác chỉ review hoặc phân tích theo yêu cầu, không tự tạo nhánh.
3. Trước khi sửa code: fetch remote, kiểm tra `git status`, branch hiện tại, commit và diff. Nếu branch đã diverged khỏi `main`, đồng bộ `origin/main` vào chính branch đang dùng bằng quy trình an toàn (ưu tiên merge main vào branch; không reset, không force-push). Báo Owner nếu có conflict hoặc thay đổi không rõ chủ sở hữu.
4. Mọi gói công việc là các giai đoạn/heading trong TASK-0024, không tạo TASK ID hoặc branch con chỉ vì chia RAID-01/02/03. Chỉ tạo TASK mới nếu Owner yêu cầu rõ.
5. Commit theo từng giai đoạn nhỏ, message có mã `TASK-0024/RAID-xx`; giữ toàn bộ lịch sử trên cùng branch.
6. Không merge vào `main`, không tạo PR, không deploy GAS/Vercel, không chạy migration production hoặc sửa Sheet/Config nếu chưa có Owner phê duyệt.
7. Khi bàn giao, ghi đúng branch duy nhất, base/merge SHA, commit SHA, tình trạng ahead/behind/diverged và các file/test. Không mô tả branch là ahead/behind nếu chưa compare lại.

### Bổ sung: yêu cầu công việc phải được ghi vào tài liệu

- Trước khi thực hiện bất kỳ yêu cầu Raid mới nào, cập nhật phạm vi, mục tiêu, file dự kiến, tiêu chí nghiệm thu và trạng thái vào `docs/tasks/TASK-0024.md` và dòng tổng hợp trong `docs/tasks/TASK_REGISTER.md`; nếu yêu cầu ảnh hưởng quy tắc chung thì cập nhật tài liệu chuẩn tương ứng.
- Sau khi làm xong hoặc bị chặn, cập nhật cùng các tài liệu này với kết quả thực tế, commit, test PASS/FAIL/NOT RUN, rủi ro và việc cần Owner quyết định.
- GitHub Issue #53 là luồng trao đổi/bàn giao; đồng bộ comment khi có mốc quan trọng. **Chat không phải nơi lưu yêu cầu duy nhất.**
- Không tự suy diễn sự chấp thuận: chỉ ghi quyết định là APPROVED khi Owner nói rõ.

## 6. Quy tắc làm việc song song

- Mỗi nhiệm vụ ghi rõ Task ID, repository, mục tiêu, phạm vi file và branch/worktree.
- Mỗi AI dùng branch hoặc worktree riêng.
- Không để hai AI chỉnh cùng một file đồng thời.
- Nếu hai nhiệm vụ cần cùng một file, phải tuần tự hóa hoặc chỉ định một AI tích hợp.
- Không cherry-pick/merge thay đổi của AI khác khi chưa kiểm tra diff và phụ thuộc.
- Không push force, reset hard, xóa branch hoặc ghi đè thay đổi của người khác nếu chưa được chủ dự án cho phép.

## 7. Tài nguyên và dữ liệu

- Repository Assets là nguồn tài nguyên chuẩn; không tự ý tạo bản sao khác làm nguồn chính.
- Không đổi tên, di chuyển, nén lại hoặc thay định dạng asset nếu chưa được giao.
- Tuân thủ đặc tả sprite sheet/VFX hiện hành trong tài liệu dự án.
- Không tự tạo hoặc sửa manifest theo suy đoán.
- Kiểm tra kích thước, định dạng, alpha, grid/frame và quy tắc đặt tên theo đặc tả đang có.

## 8. Bảo mật và môi trường

- Không commit API key, token, mật khẩu, service account, file `.env` chứa bí mật hoặc thông tin cá nhân.
- Không đưa thông tin đăng nhập vào prompt, issue hoặc log.
- Không thay đổi quyền truy cập repository, deployment secret hoặc dữ liệu production.
- Không chạy lệnh phá hủy dữ liệu hoặc lệnh triển khai production khi chưa có phê duyệt rõ ràng.
- Giữ nguyên file cấu hình môi trường; chỉ sửa khi task yêu cầu.

## 9. Kiểm thử

- Chỉ báo test PASS nếu đã thực sự chạy và có kết quả.
- Nêu rõ lệnh đã chạy, môi trường và kết quả.
- Nếu không thể chạy test, ghi `NOT RUN` và lý do.
- Kiểm tra lỗi console/build, đường dẫn asset, import/export, cấu hình và ảnh hưởng phụ thuộc phù hợp với task.
- Không tuyên bố hệ thống hoạt động hoàn chỉnh chỉ dựa trên việc code không báo lỗi cú pháp.

## 10. Hoàn thành nhiệm vụ

Mỗi nhiệm vụ phải có:
- Task ID và mục tiêu.
- Tóm tắt thay đổi.
- Danh sách file đã đọc/tạo/sửa/xóa.
- Các quyết định kỹ thuật và giả định.
- Test đã chạy và kết quả.
- Rủi ro, lỗi còn tồn tại và việc cần người dùng quyết định.
- Branch, commit hoặc Pull Request.
- Hướng dẫn kiểm tra lại.

## 11. Quyền phê duyệt

Chủ dự án là người quyết định cuối cùng về:
- Thay đổi luật chơi và đặc tả chuẩn.
- Thay đổi cấu trúc dữ liệu/API.
- Thay đổi kiến trúc GAS/Vercel.
- Thay đổi hoặc xóa asset chuẩn.
- Merge vào nhánh chính và triển khai production.
