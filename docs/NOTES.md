# TicketRush — Ghi chú kỹ thuật & Ôn phỏng vấn

Tài liệu này ghi lại các quyết định thiết kế, lý do, đánh đổi và cách kiểm chứng qua từng task.

---

### T00 — Bootstrap monorepo
- **Quyết định:** Dùng `npm workspaces` (`apps/*`) với ESM (`"type": "module"`), ESLint 9 flat config + Prettier + Vitest ở root.
- **Lý do:** Giữ cấu trúc monorepo gọn nhẹ, không cần thêm công cụ ngoài (pnpm/turborepo), thống nhất rule code (`eqeqeq`, `no-var`, `prefer-const`, `no-unused-vars` bỏ qua tiền tố `_`) và chuẩn bị sẵn `eslint-plugin-react-hooks` cho frontend.
- **Đánh đổi:** Đặt `vitest` ở root để `npm test` chạy được `--passWithNoTests` ngay từ T00; các workspace sau này có thể dùng chung hoặc cấu hình riêng.
- **Cách kiểm chứng:** `npm install` sinh `package-lock.json`; `npm run check` (`eslint .` + `vitest run --passWithNoTests`) thoát mã 0.

### T01 — Docker infra + API skeleton
- **Quyết định:** Dùng Zod `parseEnv` fail-fast cho cấu hình môi trường; `createApp({ prisma, redis })` nhận dependency qua factory; `GET /health` ping cả Postgres và Redis với timeout 1s.
- **Lý do:** Tách `createApp` khỏi `server.js` giúp test integration bằng Supertest mà không cần mở port thật, đồng thời `withTimeout(1000ms)` đảm bảo `/health` không bị treo khi Redis/Postgres mất kết nối.
- **Đánh đổi:** Tạo `prisma/schema.prisma` tối giản (chỉ có generator + datasource) ở T01 để `PrismaClient` chạy được `SELECT 1` trong `/health`; các model sẽ được bổ sung ở T02.
- **Cách kiểm chứng:** `npm run infra:up` khởi động Postgres + Redis; `npm run check` chạy `eslint .` và `vitest run` (3/3 test pass: health 200, 404 format chuẩn, `parseEnv` báo lỗi khi thiếu biến).
