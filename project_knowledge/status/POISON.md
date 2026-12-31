# POISON (Nhiễm độc) — đặc tả hiệu ứng (MOVEEFFECT-01)

Theo code hiện tại (nhánh MOVEEFFECT-01) và sheet Minimon. Chưa chạy thử gameplay.
RT = Đấu trường/Champion/1vs1 · PL = Phiêu lưu · Turnbase = Chiến thuật (CT), Tháp thủ (TD), Dungeon (DG).

## 1. Định nghĩa
Mã `poison` · nhãn PSN ☠ · mất % HP tối đa theo thời gian. Không giảm chỉ số.

## 2. Cú pháp
`poison[@đối tượng][%tỉ lệ][&giây][stackN]`. Mặc định @target, 100%, 5 giây (RT). `&0` = vĩnh viễn.

## 3. Điều kiện dính
Tỉ lệ; miễn nhiễm hệ Poison hoặc `immune:poison`; hidden/shield chặn đòn; không dính khi đang burn, slow, para, freeze, sleep.

## 4. Sát thương (đã cân bằng, HP 1000, 1 tầng)
| Chế độ | Mỗi nhịp | Thời lượng | `&N` | Tổng |
|---|---|---|---|---|
| RT | 3%/giây, hiển thị mỗi giây (Boss x0,5 thời lượng) | 5 giây | N giây | 150 |
| PL | 3%/lượt | hết trận | bỏ qua | không giới hạn |
| CT, TD, DG | 3%/lượt | 5 lượt | N lượt | 150 |

TD: Boss không giảm độc. DG: chỉ một trong burn/poison trên một quái.

## 5. Phòng thủ (mọi chế độ)
shield chặn nhịp độc nhưng không xóa độc; armor hấp thụ.

## 6. Hết độc
Hết giờ; `clean`/`clear`; bị hạ; CT: ô hồi phục. Mưa không giải độc.

## 7. Nguồn
Chiêu (11): MV016, MV026, MV087, MV088, MV098 (100%, vĩnh viễn), MV110, MV140, MV165, MV182*, MV188, MV204.
(*MV182 chỉ nhắc poison trong điều kiện hệ, không gây độc.)
Ability gây độc: AB_POISONPOINT (ChiSo4 = 3), AB_POISONTOUCH. Sân CT: ô độc (Q).
Ability ăn theo: AB_VENOM, AB_TOXICART, AB_POISONGUARD. Chống: AB_ANTIDOTE, AB_PURE, AB_HOLYBODY.

## 8. Còn mở
- Sheet Ability: AB_POISONPOINT ChiSo4 và TS/RPG/TD đang là 3; nếu muốn đồng bộ 5 thì sửa lúc đẩy code.
- Contamination (&0): không có trần tổng sát thương.
- DG: ability tăng sát thương lên mục tiêu trúng độc chưa được rà.
- Chưa thử trong trận.

> Dungeon dùng engine theo lượt của Chiến thuật (`applyFoe`, `foeTick` trong `js_dungeon.html`).
