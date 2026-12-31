# CONFUSE, SILENT, TAUNT, FEAR, BLIND — đặc tả (MOVEEFFECT-01)

Theo code nhánh MOVEEFFECT-01 và sheet Minimon, chưa chạy thử.

## 1. Tác dụng và thời lượng hiện tại
| Mã | Tác dụng | RT | PL | CT/TD/DG |
|---|---|---|---|---|
| confuse | 50% tự đánh (10% sát thương) | 5 giây | tự hết theo xác suất | tối đa 3 lượt |
| silent | không dùng chiêu, còn Tackle | 5 giây | hết trận | 3 lượt |
| taunt | ép địch nhắm mình / dùng chiêu sát thương | 5 giây | 5 lượt, `&N`/3 | như PL |
| fear | bỏ chạy, luôn bị trúng | 2 giây | mất lượt | CT, TD không làm mất lượt |
| blind (ROOT) | trói chân, chính xác địch x1,3 | 2 giây, mất 5% HP/giây | chỉ mất 5%/lượt | CT/TD chỉ trói |

## 2. Theo chế độ
- TD: quái không đánh nên confuse, silent, fear, taunt không có tác dụng lên quái.
- DG: quái chỉ xử lý confuse; blind, fear chưa có; silent, taunt không áp dụng (quái chỉ đánh thường, một người chơi).

## 3. Nguồn
- confuse: MV028, MV051, MV075 (tự thân), MV084, MV099 (tự thân), MV142, MV147, MV152, MV175 (tự thân), MV182, MV215; AB_DIZZYAURA.
- silent: chỉ AB_CURSEDBODY.
- taunt: MV069 (`&5`), MV081 (`&15`), MV156 (`&10`).
- fear: chưa có chiêu hay ability nào gây.
- blind: MV125 (3), MV151, MV169, MV187 (`&5`), MV203, SM010 (5).

## 4. Đã duyệt và áp dụng (thay mục 1, 2)
| Mã | RT | Theo lượt | `&N` tối đa |
|---|---|---|---|
| confuse | 4 giây | 4 lượt, vẫn tự hết theo xác suất | 4 |
| silent | 4 giây | 4 lượt | 4 |
| taunt | 4 giây | 4 lượt | 5 |
| fear | 2 giây | 1 lượt, mất lượt ở cả CT, TD, DG | 2 |
| blind | 2 giây, mất 3% HP/giây | 2 lượt, mất 3%/lượt | 4 |

- blind thống nhất: trói chân + mất máu (PL không có di chuyển nên chỉ mất máu); shield chặn, armor hấp thụ như burn.
- DG: thêm blind và fear cho quái.
- Boss: giảm một nửa thời lượng ở mọi chế độ.

- RT: `&N` cũng theo trần trên; `&0` vẫn là vĩnh viễn.
- Chưa thử trong trận.
