# Platform & Architecture

## Phạm vi
Kiến trúc nền tảng, ranh giới client/server, dữ liệu, tích hợp và vận hành.

## Nguyên tắc
- Mô tả GAS/Google Sheets và Vercel/Supabase theo trạng thái source hiện hành, không suy ra từ roadmap.
- Tách data authority, runtime execution, presentation và persistence.
- Phân biệt Preview/read-only baseline với gameplay có ghi dữ liệu thực.
- Mọi tích hợp phải nêu rõ contract, quyền truy cập, lỗi và fallback.

## Nội dung cần duy trì
- System map và luồng dữ liệu.
- Module ownership và dependency.
- API/data contract.
- Authentication/authorization.
- Cache, sync, logging và observability.
- Build, Preview, deployment và rollback.

## Acceptance
Thay đổi kiến trúc chỉ hoàn tất khi có bằng chứng source, test phù hợp, deployment/rollback plan và Owner acceptance.