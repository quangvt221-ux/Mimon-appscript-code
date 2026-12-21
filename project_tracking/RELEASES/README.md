# Release Register

Theo dõi từng candidate/release và quyết định phát hành. Mỗi release dùng một record riêng theo mẫu `../templates/RELEASE_TEMPLATE.md`.

## Release record phải có

- Release ID, version/tag nếu có, branch và commit SHA.
- Phạm vi thay đổi và task liên quan.
- Môi trường/build artifact được kiểm tra.
- Kết quả coding test, regression và gameplay acceptance.
- Known issues, rollback plan.
- Owner approval và thời điểm phát hành thực tế.

Không suy ra release đã phát hành từ việc build thành công, tạo tag hoặc deploy thử. Trạng thái `Released` chỉ dùng khi việc phát hành đã được xác nhận.
