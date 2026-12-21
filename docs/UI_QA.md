# Kiểm tra giao diện BookTickets

Playwright chạy Chromium với PostgreSQL và Redis test. Bộ kiểm tra các trang chính ở 375×812, 768×1024 và 1440×900, đo tràn ngang, lỗi console và vi phạm axe mức serious hoặc critical.

Phạm vi gồm trang chủ, danh sách phim, chi tiết phim, danh sách rạp, chi tiết rạp, đăng nhập, chọn ghế, thanh toán, vé của tôi và vé QR. Ảnh được lưu trong [screenshots](./screenshots/). Đã rà ảnh ở cả ba kích thước và sửa tên truy cập của liên kết vé trên mobile, nhãn suất chiếu, cùng độ tương phản của nhãn trạng thái.

Kết quả Playwright là 21/21 qua ba lượt lặp. Bộ kiểm tra axe không phát hiện vi phạm serious hoặc critical trong các trang và kích thước đã kiểm tra. Thư mục ảnh có 30 ảnh cho 10 trang ở ba kích thước.

## Kết quả Lighthouse

Đo ngày 21/12/2026 bằng Lighthouse 12.8.2 và Chromium headless, cấu hình mobile mặc định với throttling mô phỏng. Mỗi trang được đo một lần ở chế độ tối, chưa đăng nhập, trên bản web production build phục vụ qua Vite preview và API, PostgreSQL, Redis chạy local. Trang chi tiết dùng phim “Dune: Hành Tinh Cát - Phần Ba” (TMDB 1170608).

| Trang | Performance | Accessibility | Best Practices | SEO |
| --- | ---: | ---: | ---: | ---: |
| Trang chủ | 66 | 96 | 96 | 83 |
| Chi tiết phim | 45 | 100 | 96 | 83 |

| Trang | FCP | LCP | Total Blocking Time | CLS | Speed Index |
| --- | ---: | ---: | ---: | ---: | ---: |
| Trang chủ | 2,6 s | 6,5 s | 270 ms | 0,074 | 3,6 s |
| Chi tiết phim | 2,8 s | 5,3 s | 2.340 ms | 0 | 4,2 s |

Lighthouse ghi nhận ảnh lớn xuất hiện chậm trên cả hai trang, các nút chọn slide ở trang chủ có vùng chạm nhỏ, cùng tài nguyên chặn hiển thị và JavaScript chưa sử dụng. Console ghi nhận phản hồi 401 từ /api/auth/refresh khi chưa đăng nhập và 404 cho /favicon.ico.

Ở trang chi tiết, Lighthouse cảnh báo CPU máy đo chậm hơn mức dự kiến. Kết quả là số đo tại một thời điểm trên máy local, có thể thay đổi theo tải máy, nội dung TMDB và điều kiện mạng.


### Đo lại sau tối ưu

Ảnh TMDB trên hai trang có nhiều kích thước để trình duyệt chọn theo viewport. Ảnh chính được ưu tiên tải, kết nối tới máy chủ ảnh được mở sớm, và font được tải mà không chặn lần vẽ đầu tiên. Nút chọn slide trên trang chủ có vùng chạm 24 × 24 px.

Đo lại ngày 21/12/2026 với cùng Lighthouse 12.8.2, cấu hình mobile, bản production local và phim TMDB 1170608. Bảng ghi cả hai lượt đo sau thay đổi. Lượt 1 chạy cùng bộ kiểm thử web và Lighthouse báo CPU chậm ở trang chủ. Lượt 2 chạy riêng sau khi bộ kiểm thử kết thúc và không có cảnh báo CPU.

| Trang | Lượt đo | Performance | Accessibility | Best Practices | SEO | FCP | LCP | TBT | CLS | Speed Index |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Trang chủ | Trước | 66 | 96 | 96 | 83 | 2,6 s | 6,5 s | 270 ms | 0,074 | 3,6 s |
| Trang chủ | Sau, lượt 1 | 48 | 100 | 96 | 83 | 2,2 s | 6,0 s | 1.600 ms | 0,074 | 3,1 s |
| Trang chủ | Sau, lượt 2 | 46 | 100 | 96 | 83 | 1,9 s | 6,0 s | 3.050 ms | 0,074 | 2,6 s |
| Chi tiết phim | Trước | 45 | 100 | 96 | 83 | 2,8 s | 5,3 s | 2.340 ms | 0 | 4,2 s |
| Chi tiết phim | Sau, lượt 1 | 53 | 100 | 96 | 83 | 1,7 s | 4,9 s | 1.900 ms | 0,001 | 2,5 s |
| Chi tiết phim | Sau, lượt 2 | 57 | 100 | 96 | 83 | 2,8 s | 5,2 s | 770 ms | 0,001 | 3,1 s |

Trang chủ đạt 100 điểm Accessibility và vượt qua kiểm tra kích thước vùng chạm. FCP và LCP giảm ở cả hai lượt đo lại, nhưng TBT tăng và điểm Performance giảm. Trang chi tiết cải thiện điểm Performance ở cả hai lượt đo lại. TBT dao động giữa các lượt, trong khi số liệu trước thay đổi chỉ có một lượt cho mỗi trang.


### Điều tra TBT trang chủ và đo lại

Hai báo cáo ở vòng tối ưu đầu ghi nhận 2,59–3,29 giây tính kiểu và bố cục, so với 0,44–0,56 giây chạy JavaScript. Các tác vụ đơn lẻ dài nhất, 1,42 và 2,92 giây, không được Lighthouse quy về một URL. Báo cáo cho thấy trình duyệt làm nhiều việc khi dựng trang, nhưng chưa xác định được tác vụ hoặc thay đổi cụ thể gây ra toàn bộ mức tăng TBT.

Trình duyệt hoãn dựng nội dung các mục phía dưới khi chúng còn ngoài màn hình. Thẻ phim chọn kích thước poster TMDB theo kích thước hiển thị và giải mã ảnh bất đồng bộ. Đo lại trên cùng bản production local, Lighthouse 12.8.2 và cấu hình mobile, sau khi bộ test kết thúc. Cả hai lượt đều không có cảnh báo Lighthouse.

| Lượt đo trang chủ | Performance | Accessibility | Best Practices | SEO | FCP | LCP | TBT | CLS | Speed Index |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vòng tối ưu TBT, lượt 1 | 69 | 100 | 96 | 83 | 3,4 s | 5,0 s | 200 ms | 0,077 | 3,4 s |
| Vòng tối ưu TBT, lượt 2 | 63 | 100 | 96 | 83 | 3,5 s | 5,4 s | 390 ms | 0,001 | 3,5 s |

So với vòng đo liền trước, TBT giảm từ 1.600–3.050 ms xuống 200–390 ms, điểm Performance tăng từ 46–48 lên 63–69, và LCP giảm từ 6,0 s xuống 5,0–5,4 s. FCP tăng lên 3,4–3,5 s. Tổng thời gian tính kiểu và bố cục vẫn ở khoảng 2,77–2,87 giây, nên số liệu cho thấy giảm thời gian chặn trong cửa sổ Lighthouse đo TBT, chưa cho thấy giảm tổng chi phí bố cục.
