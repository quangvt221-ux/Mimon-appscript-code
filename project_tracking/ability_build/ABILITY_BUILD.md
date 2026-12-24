# ABILITY_BUILD — Hệ thống Ability

Cập nhật: 2026-12-24. Ký hiệu: **G** = GAS (`minimongame/`), **V** = Vercel (`vercel-app/`).

## Dữ liệu

Sheet `Minimon`. Thiết kế và tiến độ từng ability nằm ngay trên tab `Ability`.

| Tab / cột | Ý nghĩa |
|---|---|
| `Ability.Effect` | Cú pháp cũ, dùng khi `MaCode` trống hoặc thiếu số |
| `Ability.MaCode` | Như `Effect`, số lấy từ `ChiSo1..n`: `{1}` giữ nguyên, `{+1}` kèm dấu |
| `Ability.MaCode_<Arena,TS,RPG,TD,Dungeon,Raid>` | Thay toàn bộ hiệu ứng ở chế độ đó (đã dùng Arena, TS, RPG, TD) |
| `Ability.CD_*`, `NhuCauSuaCode` | Ghi chú theo dõi, code không đọc |
| `AbilityOnly` (`MonID`, `AbilityOnly`) | Minimon chỉ được quay trong danh sách |
| `Config.AbilityGoldCap` | Trần % xu cộng thêm cho cả đội (mặc định 100) |

## Thêm ability mới

Điền `ID`, `Ten`, `MoTa`, `MaCode`, `ChiSo*`, `Rule`, `Weight`; điền cả `Effect` để bản code cũ vẫn đọc được. Để `Weight` = 0 đến khi duyệt. Chạy `abilityDoctor`. Loại hiệu ứng hoàn toàn mới phải sửa code ở cả G và V.

## Đồng bộ G và V

Sửa cách đọc hoặc tính ability thì sửa cả hai, rồi chạy `node tests/AbilitySheetCode.selftest.cjs` và `node tests/AbilityParity.selftest.cjs`. Client V được build từ HTML của `minimongame/`. Test parity chỉ so phần đọc mã từ sheet và trần xu, không so kết quả trận đấu.

| Nội dung | G | V |
|---|---|---|
| `MaCode`, `MaCode_<chế độ>`, `AbilityOnly` | Có | Có |
| Chỉ số ability ở Dungeon, Raid | Có | Có |
| Xu, XP ở Phiêu lưu; trần xu | Có | Có |
| SPE, chí mạng ở Raid | Dùng | **Chưa dùng** (engine Raid V gộp ATK/SATK, DEF/SDEF) |
| Hiệu ứng ngoài chỉ số ở Dungeon, Raid | Chưa | Chưa |
| Xu ở Global Champion, thưởng ability ở 1vs1 | Chưa | Chưa |

## Tiến độ

- Ability cũ: đã điền đủ 117/117 trên tab `Ability`, `TrangThai` = Designed (chờ Owner duyệt).
- Ability mới: 27 (bộc phát 14, hấp thụ/kháng 13), đang `Weight` = 0.
- Kiểm chứng: test giả lập, kiểm tra kiểu và build V. Chưa ghi nhận test trong game.

## Còn mở

- Xác minh trong game các ô "Chưa xác minh": thời tiết ở Static TS, TD; "khi vào trận" ở TD.
- Dungeon, Raid chưa áp hiệu ứng ngoài chỉ số (G và V).
- Raid V chưa dùng SPE và chí mạng.
- Xu ở Global Champion, thưởng ability ở 1vs1 chưa có.
- Giá trị riêng theo chế độ đã chép sang `MaCode_<chế độ>`; khi cột ghi đè cũ (G..J) còn dữ liệu thì chúng vẫn được ưu tiên cho `chance`, `dur`.
