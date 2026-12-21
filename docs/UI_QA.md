# Kiểm tra giao diện BookTickets

Playwright chạy Chromium với PostgreSQL và Redis test. Bộ kiểm tra các trang chính ở 375×812, 768×1024 và 1440×900, đo tràn ngang, lỗi console và vi phạm axe mức serious hoặc critical.

Phạm vi gồm trang chủ, danh sách phim, chi tiết phim, danh sách rạp, chi tiết rạp, đăng nhập, chọn ghế, thanh toán, vé của tôi và vé QR. Ảnh được lưu trong [screenshots](./screenshots/). Đã rà ảnh ở cả ba kích thước và sửa tên truy cập của liên kết vé trên mobile, nhãn suất chiếu, cùng độ tương phản của nhãn trạng thái.

Kết quả Playwright là 21/21 qua ba lượt lặp. Bộ kiểm tra axe không phát hiện vi phạm serious hoặc critical trong các trang và kích thước đã kiểm tra. Thư mục ảnh có 30 ảnh cho 10 trang ở ba kích thước.

Kết quả Lighthouse Accessibility và Performance chưa được đo.
