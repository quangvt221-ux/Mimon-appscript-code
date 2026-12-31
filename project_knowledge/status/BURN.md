# BURN (Bỏng) — đặc tả hiệu ứng (MOVEEFFECT-01)

Phản ánh **code hiện tại** (gốc 1072ae6 + cân bằng burn) và sheet Minimon. Chưa chạy thử gameplay.
RT = Đấu trường/Champion/1vs1 · PL = Phiêu lưu · CT = Chiến thuật · TD = Tháp thủ · DG = Dungeon.

## 1. Định nghĩa
- Mã: `burn` · nhãn BURN 🔥 · màu #b5521a.
- Loại: trạng thái bất lợi.
- Hai tác dụng: (a) mất % HP tối đa theo thời gian, (b) ATK x0,5 (sau hệ số bậc). SATK không đổi.

## 2. Cú pháp
`burn[@đối tượng][%tỉ lệ][&giây][stackN][by<điều kiện>]`
- Mặc định: @target, 100%, 4 giây (turnbase: 4 lượt). `&0` = vĩnh viễn (PL: hết lượt phiêu lưu).
- `stackN`: mỗi lần dính thêm 1 tầng, tối đa N; sát thương nhân số tầng. ATK vẫn chỉ x0,5.
- Cú pháp cũ `burn@30`, `burn30` = 30% tỉ lệ.
- Chiêu khác có thể dùng burn làm điều kiện: `dame30byburn`, `hp-10byburn`.

## 3. Điều kiện dính (theo thứ tự)
1. Qua tỉ lệ %. Boss (chỉ RT): tỉ lệ x0,5.
2. Mục tiêu địch đang hidden (trừ chiêu xuyên ẩn) hoặc shield: không dính.
3. Thời tiết Mưa: chặn.
4. Miễn nhiễm: hệ Fire (hệ 1 hoặc 2), hoặc ability `immune:burn`.
5. Đang freeze và không có Tuyết: làm tan băng rồi dính bỏng.
6. Đang có poison, slow, para, sleep (hoặc freeze giữ bởi Tuyết): không dính.
7. Đang bỏng sẵn: giữ thời gian dài hơn (không cộng dồn thời gian).

## 4. Sát thương và thời lượng (đã cân bằng)
| Chế độ | Sát thương | Mặc định | `&N` | HP 1000, 1 tầng |
|---|---|---|---|---|
| RT | 3% HP tối đa/giây, trả và hiển thị một lần mỗi giây | 4 giây (Boss x0,5) | N giây | 120 |
| PL | 3% cuối mỗi lượt | hết trận | bỏ qua (giữ nguyên) | 30/lượt |
| Turnbase: CT, TD | 3% mỗi lượt/nhịp | 4 lượt | N lượt | 120 |
| Turnbase: DG | 3% mỗi lượt | 4 lượt | N lượt | 120 |

TD: Boss không giảm thời gian/sát thương bỏng. Mọi chế độ: ATK x0,5 khi đang bỏng.

## 5. Tương tác với phòng thủ (mọi chế độ)
- shield: chặn nhịp sát thương; không xóa, không ngắt bỏng, ATK vẫn giảm; hết shield mất máu tiếp.
- armor: hấp thụ sát thương bỏng.
- dame / hurt, khắc hệ, chí mạng: không ảnh hưởng.

## 6. Cách hết bỏng
- Hết thời gian; `clean` / `clear`; thời tiết Mưa; đơn vị bị hạ.
- PL: sang tầng mới (trừ `&0`).
- CT: đứng cuối lượt ở ô hồi phục (R).

## 7. Nguồn gây bỏng
**Chiêu (11):**
| ID | Tên | Effect |
|---|---|---|
| MV001 | Ember | burn 10% |
| MV002 | Fire Punch | burn 10% |
| MV123 | Blaze Kick | burn 25% |
| MV124 | Flare Charge | burn 30% |
| SM005 | Elemental Puncn | burn 25% |
| MV045 | Hot Water | burn 40% |
| MV092 | Missle | burn 40%, &10 |
| MV210 | Sun Sand | burn 40% |
| MV174 | Circle Flame | burn 60% |
| MV150 | Lightstar | burn 80% nếu mục tiêu đang ẩn |
| SM007 | Acient Wind | burn 100%, AoE |

**Ability:** AB_FLAMEBODY (bị đánh cận chiến, 30%), AB_SEARINGHIT (đánh trúng, 10%).
**Sân CT:** ô lửa (P), Boss miễn.

**Chống bỏng:** AB_FIREPROOF, AB_PURE, AB_WATERBUBBLE, AB_HOLYBODY.

## 8. Hình ảnh
Lớp phủ cam và hạt lửa (js_fx), VFX lặp `burn=F104.2` (Config `VfxStatusMap`), icon 🔥 ở CT và TD.

## 9. Code liên quan
- RT: `js_status.html` (FX_CFG, `setStatus`, `statusTick`, `statEff`, `wxStatusBlocked`), `js_battle.html` (`arenaApplyFixedDamage`).
- PL: `Rpgengine.js` (`rpgApplyOne`, `rpgEndRound_`, `rpgEff`).
- CT/TD: `Tsengine.js` (`tsEndPhase_`), `Tdenegine.js`.
- DG: `js_dungeon.html`.

## 10. Còn mở
- AB_FLAMEBODY: ChiSo4 và cột TS/RPG/TD trong sheet đã đổi từ 3 sang 4 (Đấu trường dùng mặc định 4 giây).
- DG: ability gây bỏng (AB_SEARINGHIT, AB_FLAMEBODY) đã áp lên quái, dùng cấu hình Chiến thuật.
- RT: Boss vẫn giảm nửa tỉ lệ và thời gian.
- Kiểm chứng: có test `tests/BurnBalance.selftest.cjs` cho RT và CT; DG, PL, TD chưa chạy thử trong trận.

> Dungeon dùng engine theo lượt của Chiến thuật (`applyFoe`, `foeTick` trong `js_dungeon.html`).
