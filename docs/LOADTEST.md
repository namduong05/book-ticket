# Kết quả tải thử chống đặt trùng

Chạy trên PostgreSQL 16 và Redis 7 local với 500 tài khoản thử. Kịch bản dùng các suất chiếu riêng của cùng một phòng, 100 ghế vật lý và dọn dữ liệu tạo ra sau khi chạy.

| Kịch bản | Yêu cầu | Thành công | Xung đột | Lỗi khác | Ghế active trùng |
|---|---:|---:|---:|---:|---:|
| A, cùng một ghế trong một suất | 500 | 1 | 499 | 0 | 0 |
| B, chọn ngẫu nhiên 1–3 ghế trong một suất | 2.000 | 72 | 1.928 | 0 | 0 |
| C, cùng ghế vật lý ở hai suất chạy đồng thời | 1.000 | 2 (1 mỗi suất) | 998 | 0 | 0 |

Đây là kết quả của một lần chạy trên máy phát triển. Kịch bản B có 100 ghế active, bằng tổng số ghế của các đơn giữ chỗ còn hiệu lực.

Chạy lại với hạ tầng và migration đã sẵn sàng bằng `npm run loadtest`. Để dùng môi trường test, chạy `node --env-file=.env.test loadtest/contention.js` với `HOLD_TTL_SECONDS=300` trong môi trường chạy, để cụm ghế của một kịch bản không hết hạn giữa chừng.
