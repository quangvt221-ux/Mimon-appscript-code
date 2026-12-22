# Move Learning — Hướng dẫn cho người thiết kế

**Minimon Battle | 22/12/2026**

Tài liệu giải thích cách đọc và biên tập bộ chiêu theo từng loài trong sheet `Learn`. Contract kỹ thuật chuẩn: `project_knowledge/05_MOVE_LEARNING.md`.

## Cấu trúc sheet Learn

Các cột nhập liệu: `MinimonID`, `MoveID`, `LearnType`, `RequiredLevel`. Không sửa cột E-F vì đây là cột công thức hiển thị tên Minimon và tên Move.

- `MinimonID=Any`: áp dụng cho tất cả Minimon.
- `MoveID=Any`: áp dụng cho mọi chiêu.
- `MoveID` là tên hệ (Fire, Water...) hoặc Category (`Physical`, `Special`, `Status`): áp dụng cho mọi chiêu thuộc hệ/Category đó.
- Quyền cụ thể theo Minimon/Move ưu tiên hơn wildcard rộng hơn.
- Không cần nhập `b/y`; nếu còn các dòng cũ thì reader bỏ qua, chiêu cơ bản và chiêu kế thừa được lấy từ Minimon + Evolution.

## LearnType / RequiredLevel

| Giá trị | Ý nghĩa | Điều kiện / giá |
|---|---|---|
| `b` | Ký hiệu cũ cho chiêu cơ bản hiện tại; không cần nhập vào Learn | Hệ thống derive, miễn phí |
| `y` | Ký hiệu cũ cho chiêu cơ bản kế thừa; không cần nhập vào Learn | Hệ thống derive, miễn phí |
| `x` | Được phép học không cần cấp tối thiểu | Giá cố định theo nhóm mã chiêu trong Config |
| Số nguyên dương N trong RequiredLevel (LearnType để trống) | Được phép học từ cấp N | Minimon phải đạt Lv N; giá N × Movecostperlevel |
| Trống / `0` | Không được phép học | Không thể học theo Learn |

**Số cấp không phải tự học.** Đạt cấp chỉ mở quyền lựa chọn; người chơi vẫn phải vào Phòng huấn luyện, chọn chiêu và xác nhận thay vào một trong hai ô chiêu.

## Giá học

- `x`: dùng `LearnCostMV`, `LearnCostSM`, `LearnCostUL` theo tiền tố Move ID; tiền tố khác dùng giá MV.
- Số nguyên dương N: `Giá = N × Config.Movecostperlevel`, làm tròn thành xu nguyên.
- `b/y`: không còn cần khai báo trong Learn; hệ thống derive và xử lý miễn phí.

Ví dụ hệ số 50: Lv6 = 300 xu; Lv20 = 1.000 xu; Lv30 = 1.500 xu. Hệ số phải lớn hơn 0. Nếu thiếu hoặc bằng 0, máy chủ từ chối học chiêu dạng số, không tự cho miễn phí.

## Học và tiến hóa

- Chiêu trả phí được ghi vào `Learned` một lần cho mỗi Minimon.
- Đổi lại chiêu đã có trong `Learned` là miễn phí.
- Đạt cấp không ghi `Learned`, không tự trang bị.
- Tiến hóa giữ nguyên `Learned`; loài mới được đối chiếu với các dòng Learn phù hợp theo MinimonID/wildcard.
- Chiêu cơ bản của loài hiện tại và tổ tiên tiếp tục được xử lý miễn phí.

## Nguyên tắc biên tập

1. Chỉ dùng số nguyên dương cho cấp mở khóa; không dùng số âm hoặc thập phân.
2. Dùng `x` khi không có điều kiện cấp.
3. Không tạo dòng `b/y` trong Learn; chiêu basic/inherited được derive từ Minimon + Evolution.
4. Không chạy setupMovesheet cũ; biên tập trực tiếp trong Learn.
5. Xác định cấp cho từng loài tiến hóa độc lập, không tự sao chép cấp giữa các cột.

Ví dụ: Bita có Fire Punch ở Lv6 thì Lv5 chưa đủ điều kiện, Lv6 mới được chọn học. Bita không tự học Fire Punch khi lên Lv6.

Liên quan: `project_knowledge/05_MOVE_LEARNING.md`; `project_tracking/TASKS/MOVE-LEARNSET-001.md`.
