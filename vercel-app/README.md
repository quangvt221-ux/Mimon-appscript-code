# Minimon Vercel

Bản frontend/API chạy song song với Google Apps Script. Giai đoạn đầu chỉ đọc catalog dùng chung từ sheet game; dữ liệu người chơi của bản Vercel được thiết kế riêng cho Supabase và không nhập từ `PlayerInfo`.

## Chạy bản Vercel song song

1. Tạo project Supabase và chạy `supabase/schema.sql` trong SQL Editor.
2. Tạo `.env.local` từ `.env.example` và đặt `GAS_CATALOG_URL` tới web app Apps Script đã cập nhật hỗ trợ `?action=catalog`.
3. Từ thư mục này chạy `npm install`, rồi `npm run dev`. Lệnh build sẽ ghép `Index.html` và các file giao diện hiện tại thành `public/game.html`.
4. Đặt Root Directory của project Vercel là `vercel-app` khi deploy.

## Giai đoạn hiện tại

- `/` mở bản giao diện game hiện tại được ghép từ các file HTML trong repo.
- `src/app/api/auth/route.ts` đăng ký/đăng nhập ID và mật khẩu, lưu người chơi mới ở Supabase.
- `src/app/api/call/route.ts` hiện phục vụ bootstrap: catalog dùng chung, người chơi, Minimon và vật phẩm ban đầu.
- Các API gameplay khác chưa được chuyển; chúng trả thông báo rõ thay vì âm thầm ghi vào Google Sheet cũ.
- Bản Apps Script cũ vẫn độc lập và dữ liệu PlayerInfo không bị nhập hay sửa.

Không đưa `SUPABASE_SERVICE_ROLE_KEY` vào mã trình duyệt hoặc commit vào Git.
