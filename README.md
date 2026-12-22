# BookTickets

Hệ thống đặt vé xem phim.
Kết hợp **Redis Lua atomic hold**, **PostgreSQL partial unique index**, và **row-level locking (`SELECT ... FOR UPDATE`) + idempotency key** để đảm bảo tuyệt đối không bán trùng ghế ngay cả khi hàng trăm người cùng tranh một ghế.

![Trang chủ BookTickets](./docs/screenshots/home-1440.png)

## Chạy nhanh (1 lệnh)

```bash
docker compose --profile full up --build
```

Sau khi khởi động, mở trình duyệt tại:
- Web UI: `http://localhost:5175`
- API Health: `http://localhost:3002/health`
- Swagger UI: `http://localhost:3002/docs`

Profile full trên cơ sở dữ liệu mới chỉ chạy migration. Dùng `SEED_ON_START=true` khi muốn thêm dữ liệu demo vào môi trường mới.

### Chạy phát triển (Local Dev)

```bash
npm install
cp .env.example .env
cp .env.test.example .env.test
npm run infra:up
npm run db:migrate
npm run db:seed
npm run dev:api      # Terminal 1
npm run dev:worker   # Terminal 2
npm run dev:web      # Terminal 3
```

### Tạo tài khoản quản trị

Sau khi chạy migration, đặt `ADMIN_EMAIL`, `ADMIN_NAME` và `ADMIN_PASSWORD` trong môi trường shell hoặc trong tệp `.env` local đã được Git bỏ qua. Dùng email mới và mật khẩu riêng dài ít nhất 8 ký tự. Sau đó chạy:

```bash
npm run db:admin:create
```

Với profile Docker full, truyền ba biến từ môi trường shell vào container đang chạy:

```bash
docker compose --profile full exec -e ADMIN_EMAIL -e ADMIN_NAME -e ADMIN_PASSWORD api node apps/api/prisma/create-admin.js
```

Đăng nhập bằng tài khoản vừa tạo để vào `/admin`. Script chỉ tạo tài khoản mới. Sau khi tạo xong, bỏ biến mật khẩu khỏi môi trường hoặc tệp cấu hình local.

Để làm mới lịch phim demo, chạy `npm run db:seed -- --refresh-showtimes`. Lệnh giữ các suất có booking, các suất đã hủy và lịch ngoài nhóm phim/phòng mẫu. Các suất mẫu mới bỏ qua khung giờ đã có lịch.

## Kết quả Load Test (Số liệu thật)

Xem chi tiết tại [docs/LOADTEST.md](./docs/LOADTEST.md). Tái chạy bằng `npm run loadtest`:

- **A:** 500 yêu cầu tranh một ghế, có 1 yêu cầu thành công.
- **B:** 2.000 yêu cầu chọn 1–3 ghế, có 100 ghế active và 0 ghế trùng.
- **C:** 500 yêu cầu mỗi suất cho cùng một ghế vật lý ở hai suất khác nhau, có 1 yêu cầu thành công ở mỗi suất.

## Quyết định thiết kế và đánh đổi

1. **Ba lớp phòng thủ:** Redis Lua hold chặn nhanh ở tầng cache; Postgres partial unique index `booking_seat_active_unique` là chốt chặn cuối cùng nếu Redis mất dữ liệu; `SELECT ... FOR UPDATE` + `Idempotency-Key` chống race giữa thanh toán và hết hạn.
2. **Không lưu cột `status` trên `Seat`:** Trạng thái `SOLD` / `HELD` / `AVAILABLE` được tính khi đọc bằng 1 query Postgres + 1 lệnh Redis `MGET`, tránh N+1 và không cần đồng bộ trạng thái thủ công khi TTL hết.
3. **Access token trong memory + Refresh token rotation:** Giảm rủi ro XSS so với `localStorage`, phát hiện dùng lại token cũ (`reuse detection`) để huỷ toàn bộ phiên.

Suất chiếu dùng exclusion constraint của PostgreSQL để chặn chồng giờ trong cùng phòng. Sơ đồ quan hệ được trình bày trong [tài liệu kiến trúc](./docs/ARCHITECTURE.md).

## Dữ liệu và ảnh

Dữ liệu mẫu dùng phim và rạp hư cấu. Tài nguyên mẫu nằm ở `apps/web/public/seed/`. Có thể cập nhật URL ảnh khi nhập hoặc chỉnh phim trong trang quản trị.

## Hạn chế đã biết & Hướng mở rộng

- `MGET` toàn bộ ghế phù hợp quy mô vài trăm–vài nghìn ghế; với sân vận động 100.000 ghế cần chia theo khu vực (zone/section) và cache sơ đồ.
- Mock payment gateway chạy đồng bộ trong transaction (`FOR UPDATE`); thực tế cần tách sang mô hình 2 pha (pending payment + webhook) để không giữ DB lock khi gọi đối tác ngoài.

## Tài liệu liên quan

- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Sơ đồ kiến trúc & sequence diagrams
- [docs/LOADTEST.md](./docs/LOADTEST.md) — Kết quả tải thử A/B/C theo suất chiếu
- [docs/UI_QA.md](./docs/UI_QA.md) — Kiểm tra giao diện và ảnh chụp
- [docs/NOTES.md](./docs/NOTES.md) — Ghi chú kỹ thuật & trả lời 13 câu hỏi phỏng vấn

### Nhập phim từ TMDB

Dùng `npm run db:seed:tmdb` để nhập 50 phim TMDB vào cơ sở dữ liệu phát triển sau khi đã có rạp và phòng chiếu mẫu. Lệnh xóa phim, vé và đánh giá mẫu đã nhận diện, giữ lịch sử giao dịch khác và tạo suất chiếu mẫu cho phim mới. Nhãn độ tuổi là gợi ý từ chứng nhận VN hoặc quy đổi từ US.

Thêm API Read Access Token của TMDB vào biến TMDB_READ_ACCESS_TOKEN trong .env. Chạy npm run db:generate và npm run db:migrate khi phát triển cục bộ, sau đó khởi động lại API. Vào /admin, mở mục Phim, tìm tên phim trên TMDB và chọn đúng kết quả. Kiểm tra thông tin và phân loại độ tuổi đã điền sẵn, chỉnh sửa rồi bấm **Lưu**. Nhập lại cùng mã sẽ cập nhật bản ghi hiện có. Trailer YouTube sẽ hiển thị trên trang phim khi TMDB có dữ liệu.
