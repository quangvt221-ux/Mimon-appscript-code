# Activity Logs

Nhật ký sự kiện và hoạt động phát triển. Mỗi log tập trung vào một phiên làm việc, thay đổi hoặc cuộc điều tra.

## Nội dung nên ghi

- Thời điểm và múi giờ.
- Người/agent thực hiện.
- Task, branch, commit liên quan.
- Việc đã làm và file/path bị tác động.
- Kết quả quan sát được, evidence.
- Vấn đề còn mở và bước tiếp theo.

Log phải trung lập, phân biệt hành động đã thực hiện với đề xuất. Không sửa lịch sử để làm cho kết quả trông thành công hơn; nếu cần đính chính, thêm mục correction có ngày giờ.

Tên file: `LOG-YYYYMMDD-NNN-short-title.md`. Dùng mẫu `../templates/LOG_TEMPLATE.md`.

Dùng log này cho các hiệu chỉnh nhỏ, độc lập ngoài task (UI, UX, bugfix hẹp, chỉnh thông báo hoặc cân chỉnh nhỏ). Mỗi lần ghi rõ nền tảng/source/runtime đã kiểm tra, commit, bằng chứng và phần chưa test. Không dùng log thay cho task khi thay đổi có scope lớn, dependency, acceptance criteria riêng hoặc cần QA/release chính thức.

## Minor gameplay fixes

- [LOG-20261224-001 — Training Room and reward notifications](LOG-20261224-001-MINOR-GAMEPLAY-FIXES.md)
