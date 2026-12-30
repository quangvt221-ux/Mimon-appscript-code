# #0028 — Hiệu ứng riêng theo chiêu trong Chiến thuật (gói B)

- **Status:** In Review — chờ chủ dự án thử trên máy thật.
- **Priority:** P2
- **Owner / Assignee:** Chủ dự án / Claude
- **Created / Updated:** 29/12/2026
- **Branch:** `main`
- **Related tasks / incidents:** #0027 (gói A)

## Scope

- Theo tầm: cận chiến (kề ô) có vệt chém; đánh xa có đạn bay; diện rộng sáng lan từng ô.
- Theo hệ: hạt văng khi trúng, mỗi hệ một kiểu, màu theo hệ.
- Dùng lại VFX của sheet Move: `VfxMode=tl` + `VfxTl`, `VfxCast/Proj/Hit`, CastFxId/ProjFxId/FxSheetId, mặc định theo hệ (`VfxTypeMap`). Thiếu ảnh thì dùng hình vẽ sẵn.
- Chiêu tự dùng: hào quang tại người tung.
- Ô "Hiệu ứng đẹp" tắt thì bỏ toàn bộ. Nút tua nhanh rút ngắn.
- Chỉ phần hình; không đổi luật, engine, dữ liệu, server.
- Sửa kèm: ở 3D, số sát thương / vòng nổ bị ô đất che.
- Chưa làm: `VfxFlow` (chiêu dùng Flow rơi về VfxCast/Proj/Hit hoặc mặc định), gói C.

## Verification

- **Result:** Đạt trên trình duyệt giả lập, chưa thử máy thật.
- Playwright Chromium khổ điện thoại dọc, 2D và 3D: cận chiến, đạn, diện rộng, tự dùng, Timeline (thư viện ảnh giả), tua nhanh, tắt hiệu ứng, Tự động + camera; không lỗi; canvas tự gỡ sau đòn.
- 13 test `tests/*.cjs` và `npm run build` qua.
- Chưa kiểm: ảnh VFX thật và dữ liệu chiêu thật, độ mượt trên máy yếu, bản GAS.

## Updates

| Date/time | Update | Evidence / link |
|---|---|---|
| 29/12/2026 | Code gói B, test trình duyệt | `minimongame/js_static.html` |
