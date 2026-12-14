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
| UI-01 | Code | Shared UI (GAS + Vercel) | Parent: áp dụng chuẩn trạng thái nút và Minimon không khả dụng trên toàn bộ mode; theo dõi các mini-task UI-01A–E | ChatGPT | `main` | IN PROGRESS — đã triển khai thử một số màn hình; còn audit mode khác | Owner |
| UI-01A | Code | Shared UI / RPG | Khóa Minimon đang ở Phòng huấn luyện tại màn Phiêu lưu; tooltip lý do | ChatGPT | `main` / `191e138` | REVIEW — syntax PASS; gameplay NOT RUN | Owner |
| UI-01B | Code | Shared UI / Training Room | Hiện Minimon bận trong popup chọn vào phòng dưới dạng mờ + lý do; guard trước thao tác | ChatGPT | `main` / `79100df` | REVIEW — syntax PASS; harness 3/3 PASS; gameplay NOT RUN | Owner |
| UI-01C | Code | Shared UI / Global Champion | Hiện Minimon không khả dụng khi đưa vào pool; guard chọn và submit | ChatGPT | `main` / `c60a422` | REVIEW — syntax PASS; reason harness PASS; gameplay NOT RUN | Owner |
| UI-01D | Code | Shared UI / Dungeon + 1vs1 | Tooltip lý do cho Minimon đã khóa theo lượt ngày/cooldown | ChatGPT | `main` / `498b0c5`, `5887571` | REVIEW — syntax PASS; tooltip browser NOT RUN | Owner |
| UI-01E | Code | Shared UI / Other modes | Lập ma trận tuân thủ và audit Raid, Arena, Endless, TD, TS, Evolution, Training, Shop/Gacha/Bag; ưu tiên gap còn lại | ChatGPT | — | READY — chờ thực hiện audit và chia tiếp nếu cần | Owner |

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
