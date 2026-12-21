# Kết quả tải thử chống đặt trùng

Chạy trên PostgreSQL 16 và Redis 7 local với 500 tài khoản thử. Kịch bản dùng các suất chiếu riêng của cùng một phòng, 100 ghế vật lý và dọn dữ liệu tạo ra sau khi chạy.

| Kịch bản | Yêu cầu | Thành công | Xung đột | Lỗi khác | Ghế active trùng |
|---|---:|---:|---:|---:|---:|
| A, cùng một ghế trong một suất | 500 | 1 | 499 | 0 | 0 |
| B, chọn ngẫu nhiên 1–3 ghế trong một suất | 2.000 | 72 | 1.928 | 0 | 0 |
| C, cùng ghế vật lý ở hai suất chạy đồng thời | 1.000 | 2 (1 mỗi suất) | 998 | 0 | 0 |

Đây là kết quả của một lần chạy trên máy phát triển. Kịch bản B có 100 ghế active, bằng tổng số ghế của các đơn giữ chỗ còn hiệu lực.

Chạy lại với hạ tầng và migration đã sẵn sàng bằng `npm run loadtest`. Để dùng môi trường test, chạy `node --env-file=.env.test loadtest/contention.js` với `HOLD_TTL_SECONDS=300` trong môi trường chạy, để cụm ghế của một kịch bản không hết hạn giữa chừng.


## Đo throughput và độ trễ qua ba lượt

Ba lượt chạy trên Windows với Node.js 22, PostgreSQL 16 và Redis 7 trong Docker local. Script dùng PostgreSQL test qua `localhost:5434`, Redis test, 500 tài khoản và TTL giữ chỗ 300 giây. Mỗi suất ở kịch bản C có 500 yêu cầu. Throughput của C được tính riêng trên thời gian hoàn tất của từng suất chạy đồng thời.

| Lượt | Kịch bản | Yêu cầu/giây | p50 (ms) | p95 (ms) | p99 (ms) |
| ---: | --- | ---: | ---: | ---: | ---: |
| 1 | A | 291,5 | 1.138,6 | 1.690,0 | 1.690,9 |
| 1 | B | 294,5 | 306,6 | 549,4 | 699,8 |
| 1 | C, suất 1 | 274,5 | 891,9 | 1.804,1 | 1.807,0 |
| 1 | C, suất 2 | 104,9 | 3.287,9 | 4.741,2 | 4.743,4 |
| 2 | A | 153,7 | 2.240,2 | 3.165,3 | 3.167,5 |
| 2 | B | 236,4 | 387,1 | 749,4 | 1.152,4 |
| 2 | C, suất 1 | 216,6 | 1.060,2 | 2.277,6 | 2.288,9 |
| 2 | C, suất 2 | 136,9 | 2.975,4 | 3.633,5 | 3.634,4 |
| 3 | A | 297,0 | 1.061,5 | 1.652,9 | 1.653,9 |
| 3 | B | 310,1 | 292,3 | 522,4 | 713,1 |
| 3 | C, suất 1 | 322,2 | 785,2 | 1.534,1 | 1.537,0 |
| 3 | C, suất 2 | 159,3 | 2.500,5 | 3.120,1 | 3.120,9 |

Cả ba lượt có 0 ghế active trùng và 0 phản hồi ngoài thành công hoặc xung đột. A có đúng một đơn thành công mỗi lượt, C có đúng một đơn trên mỗi suất. B có 100 ghế active mỗi lượt, khớp số ghế thuộc các đơn PENDING hoặc CONFIRMED.
