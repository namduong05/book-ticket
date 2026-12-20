# BookTickets Load Test

Kiểm chứng bất biến không bán trùng dưới tải đồng thời cao:

- **Kịch bản A:** 500 request đồng thời vào cùng 1 ghế → kỳ vọng đúng 1 thành công (`201`) và 499 xung đột (`409`).
- **Kịch bản B:** 2000 request (100 concurrency), mỗi request chọn ngẫu nhiên 1–3 ghế trong 100 ghế → kiểm tra SQL không có ghế nào có > 1 `BookingSeat` active và số ghế đang giữ khớp tổng booking `PENDING + CONFIRMED`.

## Cách chạy

```bash
npm run infra:up
npm run loadtest
```
