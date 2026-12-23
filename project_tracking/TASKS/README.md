# Task Register

GitHub Issue gốc vẫn là nơi cập nhật chính thức đối với task có Issue. Khu vực này lưu snapshot tham chiếu, hồ sơ task và bằng chứng hoàn tất.

## Quy ước
- Không tạo ID thay thế cho GitHub Issue.
- Task đang mở nằm trực tiếp trong thư mục này và được liên kết tới Issue gốc.
- Task đã được Owner nghiệm thu chuyển vào `COMPLETED/`; giữ hồ sơ, acceptance evidence, commit/PR và giới hạn còn lại.
- Chỉ chuyển task sang `COMPLETED/` khi Owner chấp nhận scope đã định. Partial completion, merge-only hoặc test chưa đủ vẫn ở trạng thái active.
- Task DONE vẫn là một phần của Project Tracking để tra cứu, thống kê và truy nguyên; không xóa hồ sơ sau khi đóng.
- `DONE/` ở root là chỉ mục tương thích cũ; hồ sơ hoàn tất hiện hành nằm tại `COMPLETED/`.

## Active task mirrors

| Task ID | Nội dung | Issue gốc |
|---|---|---|
| TASK-0017 | Hoàn thiện chế độ Arena / Đấu trường | [#46](https://github.com/quangvt221-ux/Mimon-appscript-code/issues/46) |
| TASK-0018 | Hoàn thiện chế độ 1vs1 | [#47](https://github.com/quangvt221-ux/Mimon-appscript-code/issues/47) |
| TASK-0019 | Hoàn thiện Global Champion / Champion | [#48](https://github.com/quangvt221-ux/Mimon-appscript-code/issues/48) |
| TASK-0020 | Hoàn thiện chế độ RPG / Phiêu lưu | [#49](https://github.com/quangvt221-ux/Mimon-appscript-code/issues/49) |
| TASK-0021 | Hoàn thiện chế độ Static / TS | [#50](https://github.com/quangvt221-ux/Mimon-appscript-code/issues/50) |
| TASK-0022 | Hoàn thiện chế độ Tower Defense (TD) | [#51](https://github.com/quangvt221-ux/Mimon-appscript-code/issues/51) |
| TASK-0023 | Hoàn thiện chế độ Dungeon | [#52](https://github.com/quangvt221-ux/Mimon-appscript-code/issues/52) |
| COMBAT-CRIT | Rebuild Critical Hit mechanics | [#44](https://github.com/quangvt221-ux/Mimon-appscript-code/issues/44) |
| MOVE-LEARNSET-001 | Movesheet / Move learning | Task nội bộ |
| TASK-0028 | Complete Minimon Movesets | [#65](https://github.com/quangvt221-ux/Mimon-appscript-code/issues/65) |
| ASSET-LOAD-001 | Cổng chặn: chưa đủ asset thì chưa cho chơi ([hồ sơ](ASSET-LOAD-001.md)) | Task nội bộ |

## Completed task records

| Task | Ngày nghiệm thu | Hồ sơ |
|---|---|---|
| DAMAGE-SYSTEM | 16/12/2026 | [DAMAGE-SYSTEM.md](COMPLETED/DAMAGE-SYSTEM.md) |
| ROOM-01 | 14/12/2026 | [ROOM-01.md](COMPLETED/ROOM-01.md) |
| TASK-0024 | 22/12/2026 | [TASK-0024-RAID.md](COMPLETED/TASK-0024-RAID.md) |
| TASK-0026 | 22/12/2026 | [TASK-0026-RAID-CANVAS.md](COMPLETED/TASK-0026-RAID-CANVAS.md) |

## Mẫu task mới

Dùng `../templates/TASK_TEMPLATE.md`. Với task có GitHub Issue, giữ liên kết tới Issue gốc và không tạo luồng công việc song song gây nhầm lẫn.
