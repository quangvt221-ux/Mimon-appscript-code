# Status Effects — tài liệu và đánh giá theo chế độ (MOVEEFFECT-01)

Nguồn: đọc code tại commit 1072ae6. Trạng thái kiểm chứng: **chưa chạy thử gameplay**.
GAS và Vercel dùng chung nguồn engine trong `minimongame/` (xem `vercel-app/scripts/build-client.mjs`).

## 1. Chế độ và nguồn code
| Viết tắt | Chế độ | Code |
|---|---|---|
| RT | Đấu trường, Champion, 1vs1 | js_status.html, js_battle.html, js_action.html |
| PL | Phiêu lưu | Rpgengine.js |
| CT | Chiến thuật | Tsengine.js (dùng rpgApplyOne) |
| TD | Tháp thủ | Tdenegine.js (dùng tsAttack_, tsEndPhase_) |
| DG | Dungeon | js_dungeon.html (logic riêng) |

Raid: không thấy gọi bộ đọc Effect, ngoài phạm vi đánh giá.

## 2. Luật chung
- Chỉ một trong burn, poison, slow, para, freeze, sleep tồn tại cùng lúc; burn làm tan freeze (RT, PL, CT, TD).
- Miễn theo hệ: burn/Fire, poison/Poison, para/Electric, confuse/Psychic, slow/Water.
- Boss: RT giảm nửa tỉ lệ và thời gian. TD giảm thời gian theo `bossCut`. PL, CT không thấy code giảm theo boss.
- Thời lượng PL: chỉ taunt, fear, thorn, mirror, recharge, flinch, blind, reflect, armor đếm lượt; hidden, shield 1 lượt. Các mã còn lại giữ đến hết trận, `&N` bị bỏ qua (`&0` = hết lượt phiêu lưu).
- CT, TD: hiệu ứng "hết trận" được đổi sang số lượt trong `RPG_FX.turns`.

## 3. Định nghĩa
| Mã | Tác dụng thiết kế (theo RT) | RT (giây) | PL | CT/TD (lượt) |
|---|---|---:|---|---:|
| burn | Mất 3% HP tối đa/giây, ATK x0,5 | 4 | hết trận; 3%/lượt | 4; 3%/nhịp |
| poison | Mất 3% HP tối đa/giây | 5 | hết trận; 3%/lượt | 5; 3%/nhịp |
| slow | Chậm (RT x0,4; theo lượt: SPE x0,5) | 2,5 | hết trận | 3 |
| para | Chính xác x0,5; 30% mất đòn | 2 | hết trận | 3 |
| freeze | Không hành động | 3 | tự tan 25%, +10% mỗi lần | như PL, tối đa 2 |
| sleep | Ngủ, tỉnh 30%, +10% | 7 | theo xác suất | tối đa 3 |
| confuse | 50% tự đánh mình | 5 | tự hết 30%, +10% | tối đa 3 |
| silent | Không dùng chiêu | 5 | hết trận | 3 |
| flinch | Khựng, hủy chiêu | 1 | 1 | 1 |
| recharge | Đứng yên | 2 | 1 | 1 |
| blind (ROOT) | Trói chân, mất 5% HP/giây | 2 | 1 | 1 |
| fear | Bỏ chạy | 2 | 1 | 1 |
| taunt | Ép địch nhắm mình | 5 | 5 | 5 |
| hidden | Ẩn | 2 | 1 | 1 |
| shield | Chặn đòn | 2 | 1 | 1 |
| mirror | Miễn sát thương chiêu trừ Tackle | 5 | 2 | 2 |
| reflect | Phản sát thương | 5 | 2 | 2 |
| thorn | Phản sát thương | 10 | 4 | 4 |
| armor | Giáp hấp thụ | 5 | 2 | 2 |

## 4. Đánh giá theo chế độ
OK = có xử lý trong code; LỆCH = xử lý khác hoặc thiếu một phần; KHÔNG = không có tác dụng; ? = chưa xác minh.

| Mã | RT | PL | CT | TD quái | TD tháp | DG |
|---|---|---|---|---|---|---|
| burn | OK | OK | OK | OK | OK | OK |
| poison | OK | OK | OK | OK | OK | OK |
| slow | OK | OK | OK (SPE, -1 bước) | OK | ? | KHÔNG |
| para | OK | OK | OK | OK (tốc x0,5) | OK | KHÔNG |
| freeze | OK | OK | OK | OK | OK | KHÔNG |
| sleep | OK | OK | OK | OK | OK | KHÔNG |
| confuse | OK | OK | OK | KHÔNG (quái không đánh) | OK | KHÔNG |
| silent | OK | OK | OK | KHÔNG | OK | KHÔNG |
| flinch | OK | LỆCH (chỉ khi chậm hơn đối thủ) | OK | OK | OK | KHÔNG |
| recharge | OK | OK | OK | OK | OK | KHÔNG |
| blind | OK | LỆCH (mất máu, không trói) | LỆCH (trói, không mất máu) | LỆCH (như CT) | ? | KHÔNG |
| fear | OK | OK (mất lượt) | LỆCH (chỉ luôn bị trúng) | KHÔNG (vẫn đi) | LỆCH | KHÔNG |
| taunt | OK | LỆCH (ép dùng chiêu sát thương) | OK | KHÔNG | ? | KHÔNG |
| hidden | OK | OK | OK | ? | ? | KHÔNG |
| shield | OK | OK | OK | ? | ? | OK |
| mirror | OK | OK | OK | ? | ? | KHÔNG |
| reflect | OK | OK | OK | ? | ? | OK |
| thorn | OK | OK | OK | ? | ? | OK |
| armor | OK | OK | OK | ? | ? | OK |

Dungeon: ngoài burn và poison, quái không nhận status nào từ chiêu của người chơi; chỉ bản thân người chơi lưu status.

## 5. Vấn đề cần quyết định (đề xuất thứ tự)
1. DG: chưa áp status lên quái.
2. PL: `&N` bị bỏ qua với burn, poison, slow, para, silent, confuse, sleep, freeze. Cần chốt đây là chủ ý hay lỗi.
3. blind: ba kiểu xử lý khác nhau; tên không khớp tác dụng (ROOT).
4. fear: CT/TD không làm mất lượt hay bỏ chạy.
5. "Tê liệt/ngủ/đóng băng luôn bị trúng": chú thích có, nhưng `rpgLocked_` không được gọi; RT và PL chỉ nhân 1,3 hoặc 1,5.
6. Sát thương theo thời gian: burn đã đồng bộ 3%; poison cũng đã đồng bộ 3%.
7. Boss: luật giảm hiệu ứng không đồng nhất.

## Miễn nhiễm theo hệ (mọi chế độ)
| Hiệu ứng | Hệ không bị |
|---|---|
| blind | Flying |
| fear | Ghost |
| taunt (không bị ép nhắm) | Dark |
| confuse | Psychic |
| freeze | Ice |
| poison | Poison, Steel |
| burn | Fire |
| para | Electric |
| slow | Water |
