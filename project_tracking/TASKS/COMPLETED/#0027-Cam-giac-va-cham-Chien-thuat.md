# #0027 — Cảm giác va chạm cho đòn đánh trong Chiến thuật (gói A)

- **Status:** In Review — chờ chủ dự án thử trên máy thật.
- **Priority:** P2
- **Owner / Assignee:** Chủ dự án / Claude
- **Created / Updated:** 29/12/2026
- **Branch:** `main`
- **Related tasks / incidents:** #0024, #0025

## Objective

Đòn đánh nhìn "đã" hơn. Chỉ đổi phần hình ảnh; không đổi luật chơi, engine, dữ liệu.

## Scope

- Lấy đà rồi lao tới; cú lao khớp đúng lúc trúng đòn.
- Khựng khi trúng: 80ms, chí mạng 150ms.
- Mục tiêu chớp trắng rồi giật lùi theo hướng đòn (mạnh hơn khi chí mạng / hạ gục).
- Số sát thương nảy; chí mạng to hơn.
- Thanh máu có vệt trắng tụt theo sau.
- Ô "Hiệu ứng đẹp" tắt: bỏ khựng, chớp, giật lùi, số nảy (cú lao và vệt máu vẫn còn). Nút tua nhanh rút ngắn hiệu ứng.
- Ngoài phạm vi: đạn bay, hiệu ứng theo hệ, VFX Timeline (gói B), khoảnh khắc hạ gục (gói C).

## Verification

- **Result:** Đạt trên trình duyệt giả lập, chưa thử máy thật.
- Playwright Chromium khổ điện thoại dọc, 2D và 3D, trận giả lập: thứ tự lấy đà → lao → khựng/chớp → giật lùi; tua nhanh; tắt hiệu ứng; Tự động 9 giây; không lỗi trang.
- 13 test `tests/*.cjs` và `npm run build` qua.
- Chưa kiểm: sprite thật (khựng khung hình, chớp trắng), máy thật, bản GAS.

## Updates

| Date/time | Update | Evidence / link |
|---|---|---|
| 29/12/2026 | Code gói A, test trình duyệt | `minimongame/js_static.html` |
