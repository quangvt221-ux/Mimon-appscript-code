# SLOW (Làm chậm) — đặc tả hiệu ứng (MOVEEFFECT-01)

Theo code hiện tại và sheet Minimon, chưa chạy thử.

## 1. Tác dụng
Mã `slow`. Giảm tốc; đánh vào người bị chậm: chính xác x1,1.
Miễn: hệ Water, `immune:slow`. Không chồng với burn, poison, para, freeze, sleep.

## 2. Theo chế độ
| Chế độ | Tác dụng giảm tốc | Thời lượng | `&N` |
|---|---|---|---|
| RT | tốc chạy và tốc đánh x0,4 | 2,5 giây (Boss x0,5) | có |
| PL | SPE x0,5 | hết trận | bỏ qua |
| CT | SPE x0,5, -1 bước | 3 lượt | bỏ qua |
| TD | quái đi chậm theo SPE | 3 nhịp (Boss giảm theo bossCut) | bỏ qua |
| DG | chưa áp lên quái | — | — |

## 3. Nguồn
Chiêu (15): MV031, MV063, MV075, MV111 (tự thân), MV125, MV129, MV131, MV137, MV145, MV191 (tự thân), MV206, MV207 (tự thân), MV209, SM003, SM008.
Ability chống: AB_SUREFOOT. Sân CT: ô băng là `chill` (-1 bước), khác slow.

## 4. Lưu ý
- MV111 ghi `slow5@self`: theo cú pháp cũ là 5% tỉ lệ, không phải 5 giây.
- MV191 (`&15`), SM008 (`&20`), MV206 (`&15`) có thời gian dài, sẽ thành số lượt nếu đọc `&N` ở turnbase.

## 5. Đã áp dụng (thay cho mục 2 nếu khác)
- RT 4 giây (Boss x0,5); PL, CT, TD 4 lượt; `&N` = N lượt; DG 4 lượt (Boss 2).
- Tốc x0,5 (RT trước x0,4); CT vẫn -1 bước; DG quái di chuyển mỗi 2 lượt.
- MV111 đã sửa thành `slow@self&5` trong sheet.

## 6. Còn mở
- DG: tê liệt/chậm do chiêu tự thân chưa làm người chơi mất lượt hay đi chậm.
- Chưa thử trong trận.
