# TicketRush — Ghi chú kỹ thuật & Ôn phỏng vấn

Tài liệu này ghi lại các quyết định thiết kế, lý do, đánh đổi và cách kiểm chứng qua từng task.

---

### T00 — Bootstrap monorepo
- **Quyết định:** Dùng `npm workspaces` (`apps/*`) với ESM (`"type": "module"`), ESLint 9 flat config + Prettier + Vitest ở root.
- **Lý do:** Giữ cấu trúc monorepo gọn nhẹ, không cần thêm công cụ ngoài (pnpm/turborepo), thống nhất rule code (`eqeqeq`, `no-var`, `prefer-const`, `no-unused-vars` bỏ qua tiền tố `_`) và chuẩn bị sẵn `eslint-plugin-react-hooks` cho frontend.
- **Đánh đổi:** Đặt `vitest` ở root để `npm test` chạy được `--passWithNoTests` ngay từ T00; các workspace sau này có thể dùng chung hoặc cấu hình riêng.
- **Cách kiểm chứng:** `npm install` sinh `package-lock.json`; `npm run check` (`eslint .` + `vitest run --passWithNoTests`) thoát mã 0.
