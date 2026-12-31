# Nhóm mất lượt: FREEZE, SLEEP, FLINCH — đặc tả (MOVEEFFECT-01)

Theo code trên main (9c28dd1) và sheet Minimon, chưa chạy thử.

## 1. Tác dụng chung
| | freeze | sleep | flinch |
|---|---|---|---|
| Tác dụng | không hành động | không hành động | khựng, hủy đòn đang chuẩn bị |
| Tự hết | RT: hết giờ; theo lượt: 25%, +10% | 30%, +10% (mỗi giây/lượt) | hết giờ |
| Đánh vào | chính xác x1,5 | chính xác x1,5; không làm tỉnh | — |
| Miễn | AB_THAWED, AB_IRONBODY, AB_HOLYBODY | AB_ALERT, AB_INSOMNIA, AB_HOLYBODY | AB_INNERFOCUS, AB_SCRAPPY |
| Khác | burn làm tan; Tuyết giữ băng | Sương mù chặn | stack cộng dồn |

freeze và sleep không chồng với burn, poison, slow, para.

## 2. Thời lượng hiện tại
| Chế độ | freeze | sleep | flinch |
|---|---|---|---|
| RT (Boss x0,5) | 3 giây | 7 giây | 1 giây |
| PL | đến khi tung trúng | đến khi tung trúng | 1 lượt, chỉ khi người bị chậm hơn đối thủ |
| CT, TD, DG | tối đa 2 lượt | tối đa 3 lượt | 1 lượt |

## 3. Nguồn
- freeze: MV017, MV046, MV133, MV218, SM003, SM005.
- sleep: MV054, MV102 (100%), MV148, MV181; AB_EFFECTSPORE (`dur=1`).
- flinch: MV149 (`&5` khi mục tiêu tê liệt), MV152, MV153, SM005; AB_STENCH.

## 4. Lệch cần xử lý
- Chú thích `rpgLocked_` nói luôn bị đánh trúng nhưng hàm không được gọi.
- MV149 `flinch&5` có thể khóa đối thủ 5 lượt.
- DG: Boss chỉ được giảm para/slow, chưa giảm ba hiệu ứng này.

## 5. Đã duyệt và áp dụng (thay mục 2, 4)
| | freeze | sleep | flinch |
|---|---|---|---|
| RT | 3 giây | 4 giây | 1 giây |
| Theo lượt (PL, CT, TD, DG) | tối đa 3 lượt | tối đa 4 lượt | 1 lượt |
| `&N` | N | N | N, tối đa 2 |

- Giữ xác suất tự tỉnh/tan và hệ số x1,5.
- PL flinch: giữ điều kiện "chậm hơn" như hiện tại.
- Boss: giảm một nửa ở mọi chế độ (làm tròn lên).
- Sleep tỉnh khi bị đánh: chưa đề xuất, là cơ chế mới, chủ dự án quyết định.

## 6. Còn mở
- Turnbase trước đây quy đổi `&N` của flinch là N/3 lượt (MV149 `&5` = 1 lượt), nên mục 4 nói "khóa 5 lượt" chỉ đúng với RT. Nay MV149 là 2 lượt / 2 giây.
- AB_EFFECTSPORE `dur=1`, ngủ 1 lượt.
- Chưa thử trong trận.
