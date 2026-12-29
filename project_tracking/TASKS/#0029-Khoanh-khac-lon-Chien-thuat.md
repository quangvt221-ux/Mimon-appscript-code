# #0029 — Khoảnh khắc lớn: hạ gục, chí mạng, khắc hệ (gói C)

- **Status:** In Review — chờ chủ dự án thử trên máy thật.
- **Priority:** P2
- **Owner / Assignee:** Chủ dự án / Claude
- **Created / Updated:** 29/12/2026
- **Branch:** `main`
- **Related tasks / incidents:** #0027, #0028

## Scope

- Hạ gục: khựng 280ms, hiệu ứng chậm lại 0,3 giây, viền màn tối; camera (khi bật 🔍) giữa vào mục tiêu và nhích gần 1,16 lần.
- Chí mạng / khắc hệ: loé viền màu hệ, tiếng trúng trầm.
- Ô "Hiệu ứng đẹp" tắt thì bỏ; nút tua nhanh rút ngắn.
- Chỉ phần hình và tiếng; không đổi luật, engine, dữ liệu.

## Verification

- **Result:** Đạt trên trình duyệt giả lập, chưa thử máy thật.
- Playwright Chromium khổ điện thoại dọc, 2D/3D, bật và tắt camera: đòn thường, khắc hệ, chí mạng, hạ gục, tua nhanh, tắt hiệu ứng, Tự động; không lỗi.
- 13 test `tests/*.cjs` và `npm run build` qua.
- Chưa kiểm: âm thanh nghe thực tế, máy thật, bản GAS.

## Updates

| Date/time | Update | Evidence / link |
|---|---|---|
| 29/12/2026 | Code gói C, test trình duyệt | `minimongame/js_static.html` |
