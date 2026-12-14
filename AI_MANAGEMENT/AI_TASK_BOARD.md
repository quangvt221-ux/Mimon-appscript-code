# MINIMON BATTLE – AI TASK BOARD

Cập nhật file này hoặc dùng GitHub Issues/Projects làm bảng chính thức. Không để trạng thái trong chat là nguồn duy nhất.

## Trạng thái

- `BACKLOG`: chưa lên kế hoạch.
- `READY`: đủ thông tin để bắt đầu.
- `IN PROGRESS`: đang thực hiện.
- `REVIEW`: chờ review.
- `BLOCKED`: bị chặn, cần quyết định/đầu vào.
- `DONE`: đã nghiệm thu và tích hợp.
- `CANCELLED`: đã hủy.

## Bảng nhiệm vụ

| Task ID | Repository | Phạm vi | Mô tả | AI phụ trách | Branch/Worktree | Trạng thái | Reviewer |
|---|---|---|---|---|---|---|---|
| MIN-001 | Code | GAS | Chưa phân công | — | — | BACKLOG | — |
| MIN-002 | Code | Vercel | Chưa phân công | — | — | BACKLOG | — |
| MIN-003 | Assets | Shared | Chưa phân công | — | — | BACKLOG | — |

Các dòng trên chỉ là ví dụ khởi tạo; thay bằng nhiệm vụ thực tế.

| ROOM-01 | Code | Shared / Vercel Production | Khóa nút Nâng cấp Phòng tập khi không đủ xu; đồng bộ trạng thái theo số dư | ChatGPT + coder1 | `main` / `a211417` | DONE — Vercel Production READY | ChatGPT |
| UI-01 | Code | Shared UI (GAS + Vercel) | Áp dụng chuẩn trạng thái nút bấm và danh sách Minimon không khả dụng theo DOCUMENTATION/UI_INTERACTION_AND_AVAILABILITY_RULES.md; kiểm kê mode/màn hình trước khi triển khai | Chưa phân công | — | READY — đặc tả đã có; chưa triển khai code | — |

## Quy tắc cập nhật

- Mỗi task phải có một ID duy nhất.
- Một task có một AI chịu trách nhiệm chính.
- AI hỗ trợ/reviewer được ghi riêng.
- Ghi rõ các file dự kiến sửa.
- Cập nhật trạng thái khi bắt đầu, bàn giao, bị chặn và nghiệm thu.
- `DONE` chỉ dùng sau khi test và tích hợp được xác nhận.

## Mẫu tạo task nhanh

```text
Task ID:
Repository:
Target: GAS / Vercel / Shared / Assets
Mục tiêu:
Lý do:
File được phép sửa:
File không được sửa:
Phụ thuộc:
AI phụ trách:
Reviewer:
Tiêu chí nghiệm thu:
Cách kiểm thử:
Mức độ rủi ro:
```
