# BookTickets

Hệ thống đặt vé sự kiện chống đặt trùng (Concurrency-Safe Ticket Booking).
Kết hợp **Redis Lua atomic hold**, **PostgreSQL partial unique index**, và **row-level locking (`SELECT ... FOR UPDATE`) + idempotency key** để đảm bảo tuyệt đối không bán trùng ghế ngay cả khi hàng trăm người cùng tranh một ghế.

## Demo

> **[Placeholder]** Thêm ảnh/GIF quay màn hình luồng chọn ghế realtime → giữ chỗ → đếm ngược thanh toán tại đây.

## Chạy nhanh (1 lệnh)

```bash
docker compose --profile full up --build
```

Sau khi khởi động, mở trình duyệt tại:
- Web UI: `http://localhost:5175`
- API Health: `http://localhost:3002/health`
- Swagger UI: `http://localhost:3002/docs`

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

## Kết quả Load Test (Số liệu thật)

Xem chi tiết tại [docs/LOADTEST.md](./docs/LOADTEST.md). Tái chạy bằng `npm run loadtest`:

- **Kịch bản A (500 request đồng thời vào cùng 1 ghế):** 3/3 lần chạy đều cho kết quả **1 × `201 Created`**, **499 × `409 Conflict`**, **0** vi phạm bất biến (~334–341 req/s).
- **Kịch bản B (2000 request ngẫu nhiên 1–3 ghế trong 100 ghế):** 3/3 lần chạy đều **0** ghế bị giữ trùng, số `BookingSeat` active khớp 100/100 với tổng booking `PENDING + CONFIRMED` (~360–383 req/s).

## Quyết định thiết kế và đánh đổi

1. **Ba lớp phòng thủ:** Redis Lua hold chặn nhanh ở tầng cache; Postgres partial unique index `booking_seat_active_unique` là chốt chặn cuối cùng nếu Redis mất dữ liệu; `SELECT ... FOR UPDATE` + `Idempotency-Key` chống race giữa thanh toán và hết hạn.
2. **Không lưu cột `status` trên `Seat`:** Trạng thái `SOLD` / `HELD` / `AVAILABLE` được tính khi đọc bằng 1 query Postgres + 1 lệnh Redis `MGET`, tránh N+1 và không cần đồng bộ trạng thái thủ công khi TTL hết.
3. **Access token trong memory + Refresh token rotation:** Giảm rủi ro XSS so với `localStorage`, phát hiện dùng lại token cũ (`reuse detection`) để huỷ toàn bộ phiên.

## Hạn chế đã biết & Hướng mở rộng

- `MGET` toàn bộ ghế phù hợp quy mô vài trăm–vài nghìn ghế; với sân vận động 100.000 ghế cần chia theo khu vực (zone/section) và cache sơ đồ.
- Mock payment gateway chạy đồng bộ trong transaction (`FOR UPDATE`); thực tế cần tách sang mô hình 2 pha (pending payment + webhook) để không giữ DB lock khi gọi đối tác ngoài.

## Tài liệu liên quan

- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Sơ đồ kiến trúc & sequence diagrams
- [docs/LOADTEST.md](./docs/LOADTEST.md) — Kết quả benchmark 3 lần chạy
- [docs/NOTES.md](./docs/NOTES.md) — Ghi chú kỹ thuật & trả lời 13 câu hỏi phỏng vấn

### Nhập phim từ TMDB

Thêm API Read Access Token của TMDB vào biến TMDB_READ_ACCESS_TOKEN trong .env. Chạy npm run db:generate và npm run db:migrate khi phát triển cục bộ, sau đó khởi động lại API. Vào /admin, nhập mã phim TMDB (ví dụ 550 từ URL /movie/550), chọn phân loại độ tuổi rồi bấm Nhập phim. Nhập lại cùng mã sẽ cập nhật bản ghi hiện có. Trailer YouTube sẽ hiển thị trên trang phim khi TMDB có dữ liệu.
