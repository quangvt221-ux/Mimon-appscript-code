# UI, QA & Release

## Phạm vi
UI, trải nghiệm người dùng, kiểm thử, phát hành và theo dõi chất lượng.

## QA levels
1. Static/code review.
2. Unit test.
3. Integration test.
4. Gallery/sandbox test.
5. Build/Preview validation.
6. Gameplay acceptance trên runtime và mode thực tế.

Không thay thế mức kiểm thử cao hơn bằng kết quả của mức thấp hơn.

## Release checklist
- Scope và acceptance criteria rõ ràng.
- Không có thay đổi ngoài phạm vi.
- Regression phù hợp với các mode bị ảnh hưởng.
- Kiểm tra asset, loading, error/fallback và cleanup.
- Có rollback path.
- Owner phê duyệt trước merge/deploy.