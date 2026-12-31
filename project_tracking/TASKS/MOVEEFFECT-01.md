# MOVEEFFECT-01 — Cải thiện hiệu ứng chiêu và status

- **Status:** In progress
- **Created / Updated:** 2026-12-29
- **Branch:** moveeffect-burn (local, chưa push)

## Objective
Cải thiện cơ chế hiệu ứng theo chiêu và hiệu ứng status, làm từng status. Đang làm: burn.

## Quy ước
- Xử lý code nhỏ: sửa trực tiếp, ghi vắn tắt vào mục "Code đã sửa".
- Tài liệu: `project_knowledge/12_STATUS_EFFECTS.md`, `project_knowledge/status/BURN.md`.

## Code đã sửa
### BURN
| File (minimongame/) | Thay đổi |
|---|---|
| js_status.html | Mặc định 4 giây; trả và hiển thị sát thương một lần mỗi giây; cập nhật chú thích cú pháp |
| Rpgengine.js | Turnbase 4 lượt, &N = N lượt; Phiêu lưu: khiên chặn, giáp hấp thụ nhịp bỏng |
| Tsengine.js | 3%/lượt (trước 9%); khiên, giáp; bỏng từ ô lửa đủ 4 lượt |
| Tdenegine.js | Boss không giảm thời gian bỏng |
| js_dungeon.html | Quái bị bỏng, ATK x0,5, khiên, giáp, biểu tượng 🔥, dòng nhật ký |
| js_rpgengine.html, js_tsengine.html, js_tdengine.html | Đồng bộ với bản .js |
| js_dungeon.html | Ability gây bỏng (Searing Hit, Flame Body) tác dụng lên quái |
| Sheet Ability, AB_FLAMEBODY | ChiSo4 và TS/RPG/TD: 3 → 4 |
| tests/BurnBalance.selftest.cjs | Test mới: thời gian thực, Chiến thuật, Dungeon |
| vercel-app/src/lib/game-engines.generated.js | Build lại |

### POISON
| File (minimongame/) | Thay đổi |
|---|---|
| js_status.html | Thời gian thực: trả và hiển thị sát thương độc một lần mỗi giây (mức sát thương giữ nguyên) |
| js_status.html, Rpgengine.js | Poison 3% (trước 3,5%); turnbase 5 lượt, &N = N lượt; Phiêu lưu khiên/giáp |
| Tsengine.js, Tdenegine.js | 3%/lượt (trước 10,5%); khiên/giáp; ô độc đủ lượt; Boss TD không giảm |
| js_dungeon.html | Quái bị độc (chiêu và ability) |
| 3 file js_*engine.html, test, bản build | Đồng bộ |

### PARA / SLOW
| File | Thay đổi |
|---|---|
| js_status.html | 4 giây; slow x0,5; sửa chú thích |
| Rpgengine.js, js_rpgengine.html | 4 lượt, &N = N lượt ở Phiêu lưu, Chiến thuật, Tháp thủ |
| js_dungeon.html | Quái bị tê liệt, làm chậm (chiêu và ability) |
| Sheet Move, MV111 | `slow@self&5` (đã có hiệu lực) |

### FREEZE / SLEEP / FLINCH (chưa push)
| File | Thay đổi |
|---|---|
| js_status.html | Sleep 4 giây; flinch tối đa 2 giây |
| Rpgengine.js, js_rpgengine.html | Freeze 3, sleep 4 lượt, &N; flinch tối đa 2; Boss giảm nửa; bỏ hàm rpgLocked_ không dùng |
| Tdenegine.js, js_tdengine.html, js_dungeon.html | Boss giảm nửa thời gian mất lượt |

### CONFUSE / SILENT / TAUNT / FEAR / BLIND (chưa push)
| File | Thay đổi |
|---|---|
| js_status.html | 4 giây (confuse, silent, taunt); trần &N; blind 3%/giây, hiển thị mỗi giây |
| Rpgengine.js | Số lượt, trần &N, Boss giảm nửa, blind 3% |
| Tsengine.js, Tdenegine.js | blind mất máu; fear mất lượt; quái TD đứng yên khi sợ |
| js_dungeon.html | Quái bị blind (đứng yên, mất máu), fear (mất lượt) |

### Miễn nhiễm theo hệ (chưa push)
| File | Thay đổi |
|---|---|
| js_status.html, Rpgengine.js | Thêm Flying/blind, Ghost/fear, Ice/freeze, Steel/poison |
| js_battle.html, Rpgengine.js, Tsengine.js | Dark / immune:taunt không bị ép; sửa lỗi immune:taunt chặn chính việc khiêu khích |

## Còn mở (burn)
- Chưa thử trong trận thật.
