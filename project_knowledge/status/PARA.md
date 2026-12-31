# PARA (Tê liệt) — đặc tả hiệu ứng (MOVEEFFECT-01)

Theo code hiện tại và sheet Minimon, chưa chạy thử.

## 1. Tác dụng
Mã `para` (`paralysis`, `stun`). Người bị tê: chính xác x0,5, 30% mất hành động. Đánh vào người bị tê: chính xác x1,3.
Miễn: hệ Electric, `immune:para`. Không chồng với burn, poison, slow, freeze, sleep.

## 2. Theo chế độ
| Chế độ | Mất hành động | Thời lượng | `&N` |
|---|---|---|---|
| RT | 30% khi ra đòn, khựng 1 giây | 2 giây (Boss x0,5) | có |
| PL | 30% mất lượt | hết trận | bỏ qua |
| CT | 30% mất lượt | 3 lượt | bỏ qua |
| TD | quái: tốc x0,5; tháp: 30% mất lượt | 3 nhịp (Boss giảm theo bossCut) | bỏ qua |
| DG | chưa áp lên quái | — | — |

## 3. Nguồn
Chiêu (14): MV007, MV008, MV023, MV030, MV041, MV043, MV051, MV078, MV134, MV136, MV175, MV180, SM002, SM005.
Ăn theo: MV149 (`flinch&5bypara`).
Ability gây: AB_STATIC (`dur=2`), AB_SHOCKHIT. Chống: AB_IRONBODY, AB_NUMB, AB_HOLYBODY.

## 4. Lệch cần sửa
- Chú thích nói mục tiêu tê liệt luôn bị trúng, code chỉ nhân 1,3.

## 5. Đã áp dụng (thay cho mục 2 nếu khác)
- RT 4 giây (Boss x0,5); PL, CT, TD 4 lượt; `&N` = N lượt; DG 4 lượt (Boss 2).
- 30% mất hành động, chính xác x0,5; DG quái cũng vậy.
- Đã sửa chú thích "luôn bị trúng".

## 6. Còn mở
- DG: tê liệt/chậm do chiêu tự thân chưa làm người chơi mất lượt hay đi chậm.
- AB_STATIC đang `dur=2`, đè mặc định 4.
- Chưa thử trong trận.
