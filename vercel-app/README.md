# Minimon Vercel

Bản frontend/API chạy song song với Google Apps Script. Giai đoạn đầu chỉ đọc catalog dùng chung từ sheet game; dữ liệu người chơi của bản Vercel được thiết kế riêng cho Supabase và không nhập từ `PlayerInfo`.

## Chạy bản Vercel song song

1. Tạo project Supabase và chạy `supabase/schema.sql` trong SQL Editor.
2. Tạo Google Cloud service account, bật Google Sheets API, rồi chia sẻ sheet game với email service account ở quyền Viewer.
3. Tạo `.env.local` từ `.env.example`, điền email/private key của service account và ID sheet game. Trên Vercel, thêm ba biến này trong Project Settings → Environment Variables.
4. Từ thư mục này chạy `npm install`, rồi `npm run dev`. Lệnh build sẽ ghép `minimongame/Index.html` cùng các file giao diện trong `minimongame/` thành `public/game.html`.
5. Đặt Root Directory của project Vercel là `vercel-app` khi deploy.

## Chuyển mode theo từng bước

- Catalog và asset dùng chung được Vercel đọc trực tiếp từ Google Sheets qua service account chỉ đọc; không cần cập nhật hoặc deploy Apps Script.
- Bước đầu: Gallery dùng catalog gồm Evolution và Move Pool từ Google Sheets.
- Các mode có thưởng hoặc thay đổi kho/xu chỉ chuyển sau khi API tương ứng đã lưu vào Supabase; hiện các lệnh đó vẫn báo chưa được chuyển.

## Giai đoạn hiện tại

- `/` mở bản giao diện game hiện tại được ghép từ các file HTML trong repo.
- `src/app/api/auth/route.ts` đăng ký/đăng nhập ID và mật khẩu, lưu người chơi mới ở Supabase.
- `src/app/api/call/route.ts` hiện phục vụ bootstrap: catalog dùng chung, người chơi, Minimon và vật phẩm ban đầu.
- Các API gameplay khác chưa được chuyển; chúng trả thông báo rõ thay vì âm thầm ghi vào Google Sheet cũ.
- Bản Apps Script cũ vẫn độc lập và dữ liệu PlayerInfo không bị nhập hay sửa.

Không đưa `SUPABASE_SERVICE_ROLE_KEY` vào mã trình duyệt hoặc commit vào Git.
