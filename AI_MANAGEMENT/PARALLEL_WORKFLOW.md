# MINIMON BATTLE – PARALLEL AI WORKFLOW

## 1. Mục tiêu

Cho phép ChatGPT, Claude và Antigravity làm việc song song mà không ghi đè code, làm lệch luật chơi hoặc trộn lẫn GAS với Vercel.

## 2. Phân loại nhiệm vụ

### A. Nhiệm vụ phân tích
Ví dụ: đọc kiến trúc, tìm nguyên nhân lỗi, lập sơ đồ phụ thuộc.
- Có thể giao nhiều AI cùng phân tích.
- Không cho phép ghi code.
- So sánh kết quả và xác minh với code thực tế.

### B. Nhiệm vụ triển khai độc lập
Ví dụ: module A và module B không dùng chung file.
- Có thể giao đồng thời cho nhiều AI.
- Mỗi AI có branch/worktree riêng.
- Phải xác định rõ file ownership.

### C. Nhiệm vụ có xung đột
Ví dụ: nhiều AI cùng sửa `battle.js`, manifest hoặc schema.
- Không triển khai đồng thời trên cùng file.
- Chọn một AI thực hiện; AI còn lại review, hoặc chia thành các giai đoạn tuần tự.

## 3. Chu trình chuẩn

1. Chủ dự án tạo Task ID.
2. Xác định repository: Code hoặc Assets.
3. Xác định mục tiêu: GAS, Vercel hoặc tài liệu/asset dùng chung.
4. Viết yêu cầu, phạm vi file, file không được sửa và tiêu chí nghiệm thu.
5. Kiểm tra phụ thuộc và xung đột file.
6. Tạo branch/worktree riêng cho từng nhiệm vụ.
7. AI thực hiện và tự kiểm thử.
8. AI gửi báo cáo bàn giao và commit/PR.
9. AI khác hoặc chủ dự án review diff.
10. Sửa các lỗi review; chạy lại test.
11. Chủ dự án duyệt merge.
12. Cập nhật task board và changelog.

## 4. Quy tắc chia việc

Một nhiệm vụ chỉ được coi là độc lập khi:
- Có đầu vào và đầu ra rõ.
- Không cần sửa cùng file với nhiệm vụ khác.
- Không phụ thuộc vào thay đổi chưa hoàn tất.
- Có thể kiểm thử riêng hoặc có tiêu chí kiểm thử rõ.

Nếu không đáp ứng, phải chia theo giai đoạn: phân tích → đặc tả → triển khai → tích hợp.

## 5. Git branch và worktree

Tên branch gợi ý:
- `ai/chatgpt/<task-id>-<short-name>`
- `ai/claude/<task-id>-<short-name>`
- `ai/antigravity/<task-id>-<short-name>`

Ví dụ:
`ai/antigravity/MIN-024-sprite-loader`

Không bắt buộc dùng đúng tên AI nếu tài khoản/công cụ khác nhau; điều quan trọng là branch gắn với Task ID.

Trước khi tạo worktree:
- Kiểm tra `git status`.
- Fetch remote.
- Chọn đúng base branch.
- Không tạo worktree từ branch đang có thay đổi chưa commit.

Lệnh tham khảo:
```bash
git fetch origin
git worktree add ../worktrees/MIN-024 -b ai/antigravity/MIN-024-sprite-loader origin/main
git worktree list
```

Sau khi hoàn tất:
```bash
git status
git diff --check
git diff
git add <file-thuoc-task>
git commit -m "MIN-024: improve sprite loader"
git push -u origin ai/antigravity/MIN-024-sprite-loader
```

Chỉ dùng `origin/main` nếu nhánh chính thực tế tên là `main`; nếu repository dùng `master` hoặc tên khác, thay cho đúng. Không chạy `git add .` một cách máy móc nếu working tree có file ngoài phạm vi.

## 6. Thứ tự tích hợp

- Review file thay đổi và toàn bộ diff.
- Kiểm tra file có ngoài phạm vi không.
- Kiểm tra thay đổi có vi phạm đặc tả không.
- Chạy test phù hợp.
- Kiểm tra xung đột với PR khác.
- Chỉ merge sau khi chủ dự án duyệt.

## 7. Khi có xung đột

1. Dừng chỉnh sửa file bị xung đột.
2. Không tự chọn phiên bản “đúng” bằng suy đoán.
3. Báo Task ID và các file liên quan.
4. So sánh mục tiêu của hai thay đổi.
5. Chủ dự án chỉ định người tích hợp.
6. Kiểm thử lại sau khi giải quyết.
