# Sáng mai: áp toàn bộ bản vá (một lệnh)

1. Commit hoặc sao lưu thư mục minimon-backend trước.
2. Giải nén file zip vào `D:\Code\minimon-backend\minimon-stats` (ghi đè các file cùng tên).
3. Trong thư mục đó chạy:
       node apply-all.mjs
   Bản vá nào đã áp sẽ tự bỏ qua; có lỗi thì dừng, không ghi gì thêm cho bước lỗi.
4. `git diff --stat` xem thay đổi, rồi `clasp push`.
5. Mở trình soạn Apps Script, chạy hàm `capQuyenVaKiemTra` (file CapQuyen.js) và bấm Cho phép.
6. Triển khai > Quản lý triển khai > Chỉnh sửa > Phiên bản mới.
7. Sheet `Learn` (MinimonID | MoveID | LearnType | RequiredLevel) được Lab đọc theo đúng luật của game; dòng lỗi hiện cảnh báo vàng trong khối Đối đầu.
8. Chấm điểm mới: buff tạm/vĩnh viễn tách riêng, mức cộng dồn tối đa +2, chu kỳ = hồi chiêu + niệm; mọi hệ số chỉnh trong khối «Điểm POW · TANK». Đối đầu có ô «Auto chiêu» (6 kiểu).
9. Trong Lab bấm "⟳ Tải lại dữ liệu" (cache dữ liệu đổi khóa v4 nên sẽ đọc lại Sheet).
Muốn quay lại: mỗi file có bản sao `*.bak-all` (trước lệnh này) và `*.bak-<tên bản vá>`.
10. Chống treo khi clone: phòng đấu giới hạn clone theo gốc (3, hoặc FX_CFG.cloneMax) và tối đa 24 đơn vị; có lỗi trong trận thì dừng và hiện lỗi thay vì treo.
11. Tùy chọn: Runtime trong Lab đang cũ hơn code game (thiếu AssetGate, damage log...). Có thể đồng bộ bằng `node apply-vfx-fix.mjs --sync ..\minimongame` (bản cũ được sao lưu), nhưng chưa được kiểm thử trọn bộ, nên thử sau khi mọi thứ trên đã chạy.
12. Tab VFX là phòng thí nghiệm mới: chọn Minimon cast/target, chọn move có sẵn hoặc «Move mới», sửa mọi trường VFX/chỉ số, bấm «Chạy trong arena»; sửa tiếp thì arena tự áp dụng sau ~0,7 giây. Không ghi vào Sheet; dùng «Sao chép dạng cột Sheet» để dán vào Movesheet.
