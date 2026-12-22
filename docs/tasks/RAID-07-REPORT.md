# RAID-07 — Canvas, sprite, animation, playback (báo cáo)

Ngày: 21/12/2026 · Branch `feature/raid-01-audit-tests`. Nguyên tắc: sân khấu **chỉ đọc Event Log**, không tung RNG, không tính sát thương, không đổi HP/thưởng/thời gian.

## 1. Đã làm (`minimongame/js_raid.html`, khối `RS`)
- **Combat phát lại đúng log:** event có `combat.acts` (RAID-04/05) được phát từng đòn: ai đánh ai, trượt / miễn nhiễm / chí mạng / khắc hệ (↑↓), số sát thương, thanh máu của từng Creep và từng Minimon theo `hpAfter`; cuối trận hiện thưởng Xu, Creep gục/bỏ chạy, số hồi 10% sau trận. Tốc độ phát tự chia theo số đòn (140–420 ms/đòn).
- **Creep dùng sprite Minimon thật** (`combat.foes[].sid` → cùng đường `getSp/spriteFor` như Minimon của người chơi); thiếu sprite thì rơi về emoji như cũ. Run cũ (không có `acts`) vẫn phát cảnh cũ.
- **10 họ Event Catalog**: Combat (Solo/Pack/Elite/Ambush) dùng cảnh combat ở trên; REST, HAZARD, TREASURE, MYSTERY, BUFF, ROUTE dùng một cảnh mẫu theo họ (đạo cụ chọn theo mã event, số HP/Xu/vật phẩm/né lấy từ log). Event Catalog thiếu dữ liệu combat chỉ hiện dòng thông báo.
- **Lịch đi/về:** môi trường nền đọc từ log (`leg`): đi Rừng→Cầu→Hang, về Hang→Cầu→Rừng (cùng công thức RaidCombat.environmentAt); sự kiện đầu tiên của lượt về có cảnh "Quay đầu về trạm" và đội đi hướng ngược lại; cuối chuyến chỉ bước vào trạm (không diễn lại cả quãng đường về).
- Nhật ký bên dưới có icon 🧭 cho event Catalog.

## 2. Test
Test UI mới `tests/raid/ui/RaidStage.ui.cjs` (Chromium thật qua Playwright, **sprite/asset GIẢ**): **18 PASS** — không lỗi trang; HP cuối đúng log; đầu vào bị đóng băng (log/đầu vào không bị sửa); sprite loài Creep (S9) được vẽ; thanh máu Creep theo `hpAfter`; canvas không trống; cả 10 họ phát được; môi trường đi/về và hướng; vào trạm. Mutation (bỏ đọc `leg`, bỏ sprite Creep, bỏ quay đầu, sai HP Creep) → test báo lỗi. Các bộ cũ (Engine 71, Independence 28, Settlement 30, Combat 32, Wiring 21, Catalog 32, Schedule 10, Sim 7) vẫn PASS; engine hai bản vẫn giống hệt byte. Ảnh chụp mẫu: `raid-stage-combat.png` trong thư mục làm việc.
**NOT RUN / chưa kiểm:** trong game thật (asset Adv* thật, sprite Minimon thật, nền Rừng/Cầu/Hang thật), điện thoại/màn hình hẹp, hiệu năng lâu, tiếng, Vercel thật.

## 3. Chưa làm / cần Owner biết
1. **Chưa có animation riêng từng event** (200 biến thể trong `RAID-EVENT-ANIMATION-MAP.jsonl` cần PNG/VFX/SFX mới). Hiện: 10 mẫu theo họ + đạo cụ chọn theo mã event bằng emoji/canvas. Tài nguyên PNG mới do Owner/artist tạo (prompt asset có trong tài liệu dự án) rồi mới gắn.
2. Tên Move chưa hiện trên sân khấu (log chỉ có ID Move).
3. `Quay đầu` / `lượt về` chỉ hiện khi bật `twoLeg` (RAID-06).
4. Vercel dùng chung `js_raid.html` nên cũng có sân khấu mới, nhưng combat Catalog chưa nối ở Vercel (RAID-04).

## 4. Hướng dẫn thử trên GAS
Dán `js_raid.html` (cùng các file RAID-04..06 nếu chưa dán), `clearGameCache()`. Bật vài event Catalog thử (xem RAID-05 §4) và `twoLeg=1` (RAID-06 §4); bắt đầu một chuyến ngắn 10 phút. Mở Raid: xem Creep đúng sprite, các đòn theo thứ tự, thanh máu, nền đổi Rừng→Cầu→Hang, sau nửa chuyến "Quay đầu về trạm" và nền đổi ngược.
