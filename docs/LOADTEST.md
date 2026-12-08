# Kết quả Load Test (Chống đặt trùng)

## Môi trường chạy
- **OS:** Windows (Docker Desktop cho PostgreSQL 16 + Redis 7 trên localhost)
- **Runtime:** Node.js v22.15.1
- **Cấu hình:** 500 user tạo sẵn (ký JWT trực tiếp), event riêng 100 ghế, HTTP keep-alive pool (`maxSockets = 128`).

## Cách tái chạy (1 lệnh)

```bash
npm run infra:up
npm run loadtest
```

## Kết quả 3 lần chạy liên tiếp

### Kịch bản A — 500 request đồng thời vào cùng 1 ghế
Kỳ vọng: đúng **1** request `201 Created`, **499** request `409 Conflict`, **0** vi phạm bất biến.

| Lần chạy | 201 Created | 409 Conflict | Lỗi khác | Throughput (req/s) | p50 (ms) | p95 (ms) | p99 (ms) | Vi phạm bất biến |
|---|---|---|---|---|---|---|---|---|
| Lần 1 | 1 | 499 | 0 | 334.3 | 1037.7 | 1461.1 | 1468.3 | 0 |
| Lần 2 | 1 | 499 | 0 | 341.2 | 1014.8 | 1429.6 | 1437.0 | 0 |
| Lần 3 | 1 | 499 | 0 | 341.0 | 1022.1 | 1431.2 | 1438.7 | 0 |

### Kịch bản B — 2000 request ngẫu nhiên 1–3 ghế trong 100 ghế (concurrency 100)
Kỳ vọng: không có ghế nào có > 1 `BookingSeat` active; số ghế đang giữ khớp tổng ghế thuộc booking `PENDING + CONFIRMED`.

| Lần chạy | 201 Created | 409 Conflict | Lỗi khác | Throughput (req/s) | p50 (ms) | p95 (ms) | p99 (ms) | Ghế active / Booking PENDING+CONFIRMED | Vi phạm bất biến |
|---|---|---|---|---|---|---|---|---|---|
| Lần 1 | 70 | 1930 | 0 | 382.6 | 244.5 | 359.5 | 528.2 | 100 / 100 | 0 |
| Lần 2 | 68 | 1932 | 0 | 359.9 | 254.7 | 422.0 | 526.1 | 100 / 100 | 0 |
| Lần 3 | 68 | 1932 | 0 | 369.8 | 246.5 | 429.2 | 557.0 | 100 / 100 | 0 |
