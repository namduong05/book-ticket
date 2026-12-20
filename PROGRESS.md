# Progress
## Tasks
- [x] T00 Bootstrap monorepo [MUST]
- [x] T01 Docker infra + API skeleton [MUST]
- [x] C01 Schema rạp phim + exclusion constraint + seed (thay T02) [MUST]
- [x] T03 Auth [MUST]
- [x] C02 Catalog API: phim, rạp, lịch chiếu, ghế theo suất (thay T04) [MUST]
- [x] T05 Seat hold service bằng Redis Lua [MUST]
- [x] T06 Tạo booking cho suất chiếu [MUST]
- [x] T07 Hết hạn giữ chỗ (BullMQ) [MUST]
- [x] T08 Thanh toán idempotent [MUST]
- [x] T09 Huỷ booking và vé của tôi [MUST]
- [x] T10 Realtime Socket.IO + Redis adapter [MUST]
- [x] C03 Review có điều kiện [MUST]
- [x] C04 Lượt xem, xu hướng, phim nổi bật [MUST]
- [x] T14 Load test chứng minh không bán trùng [MUST]
- [x] C05 Design system + app shell + Auth UI (thay T11) [MUST]
- [x] C06 Trang chủ [MUST]
- [x] C07 Danh sách phim: Đang chiếu / Sắp chiếu + tìm kiếm [MUST]
- [x] C08 Chi tiết phim + lịch chiếu + đánh giá [MUST]
- [x] C09 Giới thiệu rạp: danh sách + chi tiết [MUST]
- [x] C10 Chọn ghế + checkout (thay T12, T13) [MUST]
- [x] C11 Vé của tôi + viết đánh giá [MUST]
- [x] C12 E2E Playwright + axe + ảnh chụp màn hình [MUST]
- [x] T15 Dockerfile, compose full, CI [MUST]
- [x] T16 Hardening và tài liệu API [NICE]
- [x] C13 Admin tối giản [NICE]
- [x] T17 README, kiến trúc, tổng kết phỏng vấn [MUST]
## Ghi chú
- Repo đã có code theo mô hình `Event/Seat` nên `C01` là migration mới (đổi tên/tách bảng, chuyển dữ liệu seed, giữ nguyên các migration cũ, cập nhật test cũ theo ánh xạ ở `SPEC.md`, phụ lục A mục 3).
## Blocked
(trống)
## Backlog
(ý tưởng ngoài scope)
