# LEGACY SNAPSHOT — NOT THE CURRENT TASK BOARD

> This board reflects an earlier project state and contains stale task statuses. Use `project_tracking/TASKS/README.md`, `project_knowledge/OPERATIONS/WORK_REGISTER.md` and GitHub Issues for current work. Retained for historical traceability; do not update as a parallel task register.

---

# MINIMON BATTLE – AI TASK BOARD

Cập nhật file này hoặc dùng GitHub Issues/Projects làm bảng chính thức. Không để trạng thái trong chat là nguồn duy nhất.

## Trạng thái

- `BACKLOG`: chưa lên kế hoạch.
- `READY`: đủ thông tin để bắt đầu.
- `IN PROGRESS`: đang thực hiện.
- `REVIEW`: chờ review/nghiệm thu.
- `BLOCKED`: bị chặn, cần quyết định/đầu vào.
- `DONE`: đã nghiệm thu và tích hợp.
- `CANCELLED`: đã hủy.

## Bảng nhiệm vụ

| Task ID | Repository | Phạm vi | Mô tả | AI phụ trách | Branch/Worktree | Trạng thái | Reviewer |
|---|---|---|---|---|---|---|---|
| MIN-001 | Code | GAS | Chưa phân công | — | — | BACKLOG | — |
| MIN-002 | Code | Vercel | Chưa phân công | — | — | BACKLOG | — |
| MIN-003 | Assets | Shared | Chưa phân công | — | — | BACKLOG | — |
| HOTFIX-2026-12-17 | Code | Vercel / shared frontend | Arena pool fallback, Arena formation save/suggestions, Minimon availability locks, RPG rarity progression, arrival car/smoke, Training Room loading text, Dungeon lock/range/reward UI | ChatGPT | `main` / `c72e0cc` | **MERGED + Vercel Production READY; gameplay QA pending** | Owner |
| UI-01 | Code | Shared UI (GAS + Vercel) | Parent: chuẩn trạng thái nút và Minimon không khả dụng; theo dõi UI-01A–G và audit | ChatGPT | `main` / `a2e32f9` | **REVIEW — source + syntax/harness đã có báo cáo PASS; chờ chủ dự án nghiệm thu runtime; chưa DONE** | Owner |
| UI-01A | Code | Shared UI / RPG | Khóa Minimon đang ở Phòng huấn luyện tại màn Phiêu lưu; tooltip lý do | ChatGPT | `main` / `191e138` | REVIEW — syntax PASS; gameplay NOT RUN | Owner |
| UI-01B | Code | Shared UI / Training Room | Hiện Minimon bận trong popup chọn vào phòng dưới dạng mờ + lý do; guard trước thao tác | ChatGPT | `main` / `79100df` | REVIEW — syntax PASS; harness 3/3 PASS (vòng trước); gameplay NOT RUN | Owner |
| UI-01C | Code | Shared UI / Global Champion | Hiện Minimon không khả dụng khi đưa vào pool; guard chọn và submit | ChatGPT | `main` / `c60a422` | REVIEW — syntax PASS; reason/helper harness PASS theo audit; gameplay NOT RUN | Owner |
| UI-01D | Code | Shared UI / Dungeon + 1vs1 | Tooltip lý do cho Minimon đã khóa theo lượt ngày/cooldown | ChatGPT | `main` / `498b0c5`, `5887571` | REVIEW — syntax PASS; tooltip browser NOT RUN | Owner |
| UI-01E | Code | Shared UI / Other modes | Audit và sửa gap ở Raid, Arena/Endless, Gacha, Training, Evolution, GC, Bag, nguồn khóa Room/GC/Raid/Hub và backend parity | ChatGPT | `main` / `a2e32f9` | REVIEW — syntax 14/14 UI + 9/9 GAS; helper harness 8/8 mới nhất và 20/20 vòng trước; browser NOT RUN | Owner |
| UI-01F | Code | Shared UI / Realtime Battle | Đồng bộ hiển thị cooldown, hàng đợi chiêu và disabled khi câm/gục | ChatGPT | `main` / `3a42c22`, `0591a25` | REVIEW — syntax PASS; UI harness 6/6 PASS; gameplay NOT RUN | Owner |
| UI-01G | Code | GAS + Vercel | Browser QA riêng cho hai runtime, tooltip hover/touch và các điều kiện khả dụng chính | ChatGPT (hồ sơ/QA) | `main` / source `a2e32f9` | **BLOCKED — chờ đồng bộ runtime và nghiệm thu thủ công. Vercel Production mới nhất truy vấn được READY ở `2216e898`, chưa chứa source mới nhất; GAS chưa có bằng chứng publish. Browser QA NOT RUN.** | Owner |
| TASK-0017 | Code | Arena / GAS + Vercel | Hoàn thiện Arena theo từng cơ chế; map engine/lifecycle, Damage/MoveEffect, AI, UI, QA | Chưa giao | `main` | READY — Issue #46 | Owner |
| TASK-0018 | Code | 1vs1 / GAS + Vercel | Hoàn thiện 1vs1; xác minh shared Arena path và riêng biệt behavior | Chưa giao | `main` | READY — Issue #47 | Owner |
| TASK-0019 | Code | Global Champion / GAS + Vercel | Hoàn thiện Champion pool, battle, reward, save và cơ chế | Chưa giao | `main` | READY — Issue #48 | Owner |
| TASK-0020 | Code | RPG / GAS + Vercel | Hoàn thiện world, battle, progression, persistence, effects và UI | Chưa giao | `main` | READY — Issue #49 | Owner |
| TASK-0021 | Code | Static / TS / GAS + Vercel | Xác minh kiến trúc trước; hoàn thiện cơ chế theo engine thực tế | Chưa giao | `main` | READY — Issue #50 | Owner |
| TASK-0022 | Code | TD / GAS + Vercel | Hoàn thiện map/path/waves/towers/creeps/combat/rewards | Chưa giao | `main` | READY — Issue #51 | Owner |
| TASK-0023 | Code | Dungeon / GAS + Vercel | Hoàn thiện room lifecycle, encounters, Boss, combat, rewards, persistence | Chưa giao | `main` | READY — Issue #52 | Owner |
| TASK-0024 | Code | Raid / GAS + Vercel | Hoàn thiện Raid lifecycle, team/battle/reward/save and shared mechanics | Chưa giao | `main` | READY — Issue #53 | Owner |
| TASK-0025 | Code | Weather / Arena-first | Audit parser, modifiers, timing, Stage data, lifecycle, Shield/Damage interaction and mode support | Chưa giao | `main` | IN PROGRESS — discovery/read-only; Issue #56 | Owner |

## Hồ sơ chính thức UI-01

- TASK-0008: `docs/tasks/TASK-0008.md` trên branch `docs/task-registry-unification`.
- Source audit: `DOCUMENTATION/UI_AVAILABILITY_AUDIT.md`.
- GitHub Issue tổng: #33.

## Archive quy ước

Task đã hoàn thành và báo cáo cuối được lưu trong `DONE/`; tên task chỉ quản lý tại `DONE/DONE_LIST.md`. Không đưa task DONE trở lại bảng việc đang hoạt động.

## Quy tắc cập nhật

- Mỗi task phải có một ID duy nhất.
- Một task có một AI chịu trách nhiệm chính.
- AI hỗ trợ/reviewer được ghi riêng.
- Ghi rõ các file dự kiến sửa.
- Cập nhật trạng thái khi bắt đầu, bàn giao, bị chặn và nghiệm thu.
- `DONE` chỉ dùng sau khi test và tích hợp được xác nhận.
- HOTFIX-2026-12-17 đã merge và Vercel Production READY; không đánh dấu gameplay nghiệm thu. Các bước chơi thực tế/cross-mode vẫn chờ Owner test.
- Minimon Balance/VFX Lab là dự án phụ song song; log riêng tại PROJECT_LOGS/MINIMON_BALANCE_VFX_LOG.md, không tính vào task board game chính.
- Deployment READY, syntax PASS hoặc harness PASS không thay thế browser gameplay acceptance.
- Merge/deploy/publish cần phê duyệt riêng của chủ dự án.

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
