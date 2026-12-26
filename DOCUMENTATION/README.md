# DOCUMENTATION — Hướng dẫn tài liệu kỹ thuật

Thư mục này chứa các hướng dẫn triển khai, audit và snapshot kỹ thuật tích lũy trong quá trình phát triển.

- Quy tắc kiến trúc/gameplay đã duyệt: ưu tiên `project_knowledge/`.
- Hướng dẫn cho người thiết kế/content: `project_humanread/`.
- Vòng đời task và bằng chứng: `project_tracking/`.
- Các tài liệu trong đây có thể phản ánh một thời điểm cụ thể; trước khi áp dụng phải đối chiếu source, runtime và ngày cập nhật.

## Các nhóm tài liệu

- HP Bar / Move Action: tài liệu kỹ thuật về module và hành vi.
- Server Differences / Apps Script / Vercel Progress: ghi chú triển khai theo runtime, không thay thế source hiện hành.
- Shared Asset Rules: quy ước asset dùng chung.
- UI Availability Audit: báo cáo audit theo thời điểm.
- UI Interaction and Availability Rules: quy chuẩn UI đã được Owner yêu cầu; vẫn cần kiểm tra implementation riêng trên GAS và Vercel.

Không xóa audit hoặc guide chỉ vì đã cũ nếu chúng chứa căn cứ lịch sử; thêm trạng thái snapshot và đường dẫn tới tài liệu hiện hành khi cần.
