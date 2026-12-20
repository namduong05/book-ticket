# BookTickets — Ghi chú kỹ thuật & Ôn phỏng vấn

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

### T02 — Prisma schema, migration, seed
- **Quyết định:** Tạo partial unique index `booking_seat_active_unique` trên `"BookingSeat"("seatId") WHERE "isActive" = true` bằng SQL thô trong migration; thêm `postinstall: "prisma generate"` trong `apps/api/package.json`.
- **Lý do:** Prisma schema không hỗ trợ cú pháp partial unique index trực tiếp, nhưng đây là lớp bảo vệ cuối cùng ở DB để một ghế có thể có nhiều lịch sử `EXPIRED`/`CANCELLED` (`isActive = false`) nhưng tối đa chỉ 1 booking đang hoạt động (`isActive = true`).
- **Đánh đổi:** Cần chạy `globalSetup` (`prisma migrate deploy`) trước suite test để đảm bảo `ticketrush_test` luôn đồng bộ schema và partial index.
- **Cách kiểm chứng:** `npm run db:migrate && npm run db:seed` chạy thành công; `npm run check` (6/6 tests pass, gồm `test/db.test.js` kiểm tra P2002 khi trùng active `BookingSeat`, cho phép 1 active + 1 inactive, và seed idempotent).

### T03 — Auth
- **Quyết định:** Dùng `argon2` hash mật khẩu, JWT access token ngắn hạn (`15m`), và refresh token ngẫu nhiên 32 byte dạng `{userId}.{tokenId}.{secret}` lưu hash SHA-256 trong Redis (`refresh:{userId}:{tokenId}`).
- **Lý do:** Lưu hash thay vì plaintext giúp lộ Redis cũng không lộ token; gắn `tokenId` vào key `refresh:used:{tokenId}` cho phép phát hiện reuse detection và huỷ toàn bộ phiên của user ngay lập tức.
- **Đánh đổi:** Không tạo bảng `RefreshToken` trong Postgres để giảm ghi DB; đánh đổi là nếu Redis mất dữ liệu thì user phải đăng nhập lại.
- **Cách kiểm chứng:** `npm run check` (12/12 tests pass, gồm `test/auth.test.js`: register/login/me/refresh/logout, email trùng 409, sai mật khẩu 401 chung thông báo, reuse detection huỷ toàn bộ phiên, rate limit login 429).

### T04 — Events và sơ đồ ghế (đọc)
- **Quyết định:** Không lưu cột `status` trên bảng `Seat`; tính trạng thái khi đọc (`SOLD` từ `BookingSeat.isActive` thuộc booking `CONFIRMED` trong 1 query Prisma, `HELD` từ 1 lệnh Redis `MGET` cho toàn bộ ghế).
- **Lý do:** Tránh N+1 query/Redis round-trip khi sơ đồ có hàng trăm ghế, đồng thời không phải đồng bộ cột `status` thủ công khi key Redis tự hết hạn.
- **Đánh đổi:** `MGET` một lần cho 100 ghế rất nhanh (<1ms), nhưng nếu sự kiện có 100.000 ghế sẽ cần chia batch hoặc phân trang theo khu vực (zone).
- **Cách kiểm chứng:** `npm run check` (15/15 tests pass, gồm `test/events.test.js` kiểm tra 100 ghế, trạng thái `AVAILABLE`/`HELD`/`SOLD`, 404 khi event không tồn tại, và `redis.mget` chỉ gọi đúng 1 lần).

### T05 — Seat hold service bằng Redis Lua
- **Quyết định:** Dùng `redis.defineCommand` nạp 2 Lua script (`holdSeatsLua`, `releaseSeatsLua`) trong `seat-hold.service.js`.
- **Lý do:** Redis thực thi Lua script đơn luồng (atomic), đảm bảo giữ nhiều ghế theo nguyên tắc all-or-nothing (không bị giữ dở dang khi trùng 1 ghế), và `releaseSeatsLua` kiểm tra `GET == bookingId` trước khi `DEL` để không xoá nhầm hold của người khác sau khi TTL hết.
- **Đánh đổi:** `defineCommand` dùng `EVALSHA` tự động fallback `EVAL`; cần truyền số lượng `KEYS` động (`keys.length`) khi gọi.
- **Cách kiểm chứng:** `npm run check` (19/19 tests pass, gồm `test/seat-hold.test.js`: 200 concurrent hold cùng 1 ghế → đúng 1 winner, overlap `[s1,s2]` vs `[s2,s3]` all-or-nothing, TTL tự hết hạn, và `releaseSeats` sai `bookingId` không xoá key).

### T06 — Tạo booking (giữ chỗ)
- **Quyết định:** Kết hợp Redis Lua hold (lớp chặn nhanh) + Postgres transaction với lazy expiration và partial unique index `booking_seat_active_unique` (lớp bảo vệ cuối cùng). Nếu Postgres ném `P2002`, rollback và gọi `releaseSeats` trong Redis.
- **Lý do:** Nếu chỉ có Redis, mất dữ liệu Redis hoặc race sau TTL sẽ gây bán trùng. Nếu chỉ có Postgres, hàng nghìn request đồng thời sẽ đập thẳng vào DB lock. Lazy expiration xử lý trường hợp key Redis đã hết hạn nhưng worker dọn chưa chạy.
- **Đánh đổi:** Khi Redis down (`503 SERVICE_UNAVAILABLE`), hệ thống từ chối nhận booking mới thay vì fallback hoàn toàn sang DB để bảo vệ Postgres khỏi quá tải đột biến.
- **Cách kiểm chứng:** `npm run check` (25/25 tests pass, gồm `test/bookings.test.js`: 50 user song song cùng 1 ghế → 1×201 & 49×409, mô phỏng mất key Redis vẫn bị 409 và nhả key tạm, lazy expiration, Redis down → 503).

### T07 — Hết hạn giữ chỗ (BullMQ)
- **Quyết định:** Kết hợp BullMQ delayed job (`jobId = bookingId`, delay `TTL + 1s`) với repeatable sweeper job mỗi 60s (`sweepExpiredBookings`); cả hai dùng chung `expireBooking(id)` có `SELECT ... FOR UPDATE`.
- **Lý do:** Delayed job nhả ghế đúng hạn ngay sau TTL; sweeper làm lưới an toàn nếu job bị mất (VD: Redis restart trước khi job chạy hoặc lỗi tạm thời). `FOR UPDATE` đảm bảo an toàn khi đua với luồng thanh toán.
- **Đánh đổi:** Tách `worker.js` thành process riêng (`npm run dev:worker`) để không làm nặng event loop của API server và dễ scale độc lập.
- **Cách kiểm chứng:** `npm run check` (28/28 tests pass, gồm `test/expiry.test.js`: delayed job hết hạn sau 3.8s với `HOLD_TTL_SECONDS=2`, sweeper dọn booking không có job, `expireBooking` idempotent, không expire booking `CONFIRMED`).

### T08 — Thanh toán idempotent
- **Quyết định:** Dùng `SELECT ... FOR UPDATE` trên dòng `Booking` trong interactive transaction kết hợp unique constraint `(bookingId, idempotencyKey)` trên bảng `Payment`.
- **Lý do:** `FOR UPDATE` tuần tự hoá mọi request thanh toán và job hết hạn trên cùng một booking, loại bỏ hoàn toàn race condition giữa `payBooking` và `expireBooking`; `idempotencyKey` đảm bảo retry do lỗi mạng không trừ tiền hai lần.
- **Đánh đổi:** Giữ row lock trong lúc gọi `mock-gateway` (100-300ms) là chấp nhận được vì lock chỉ trên 1 dòng `Booking` của đúng user đó; trong thực tế có thể chuyển sang mô hình 2 pha nếu gateway chậm hơn.
- **Cách kiểm chứng:** `npm run check` (35/35 tests pass, gồm `test/payments.test.js`: replay cùng key chỉ tạo 1 `Payment`, 2 key song song → 200 & 409 `ALREADY_PAID`, `simulate=fail` → 402 và thử lại thành công, quá hạn → 410, 20 lần race `payBooking` vs `expireBooking` luôn nhất quán).

### T09 — Huỷ booking và booking của tôi
- **Quyết định:** Dùng `SELECT ... FOR UPDATE` khi huỷ booking (`PENDING` → `CANCELLED`, `isActive=false`, nhả Redis hold), và dùng keyset cursor pagination `(createdAt DESC, id DESC)` cho `GET /api/bookings`.
- **Lý do:** Keyset cursor ổn định khi có booking mới chèn vào (không bị trùng hay sót bản ghi như `OFFSET`), đồng thời tận dụng index `(userId, createdAt)` có sẵn.
- **Đánh đổi:** Cursor dạng `${createdAt.toISOString()}_${id}` không hỗ trợ nhảy thẳng tới trang bất kỳ (page N), nhưng phù hợp với danh sách "Booking của tôi" (load more / infinite scroll).
- **Cách kiểm chứng:** `npm run check` (39/39 tests pass, gồm `test/bookings-manage.test.js`: huỷ `PENDING` rồi đặt lại được, huỷ `CONFIRMED` hoặc huỷ lần 2 → 409, phân trang không trùng/sót khi có booking mới chen vào, user khác xem → 403).

### T10 — Realtime Socket.IO + Redis adapter
- **Quyết định:** Dùng `@socket.io/redis-adapter` (pub/sub client riêng) trên Socket.IO server và `@socket.io/redis-emitter` trong `publisher.js` cho cả API và worker process.
- **Lý do:** `@socket.io/redis-emitter` cho phép worker hết hạn (chạy ở process riêng) phát `seats:update` tới đúng room `event:{eventId}` qua Redis mà không cần gắn Socket.IO server vào worker; đồng thời Redis adapter giúp nhiều instance API đồng bộ broadcast cho mọi client.
- **Đánh đổi:** Cần đóng cả `io`, `pubClient`, và `subClient` khi graceful shutdown để tránh treo tiến trình.
- **Cách kiểm chứng:** `npm run check` (41/41 tests pass, gồm `test/realtime.test.js`: client nhận `HELD` / `SOLD` / `AVAILABLE` đúng room, client ở event khác không nhận, và 2 instance Socket.IO khác cổng giao tiếp qua Redis adapter).

### T11 — Frontend bootstrap + Auth UI
- **Quyết định:** Giữ `accessToken` trong memory (`apps/web/src/lib/api.js`), không lưu `localStorage`; khi gặp `401` tự động gọi `POST /api/auth/refresh` (dedupe bằng `refreshPromise`) và retry đúng 1 lần (`_retried: true`).
- **Lý do:** Giữ access token trong memory tránh bị đánh cắp qua XSS; `refresh_token` nằm trong cookie `httpOnly` nên vẫn khôi phục phiên khi F5 trang (`AuthProvider` gọi `/api/auth/refresh` lúc mount).
- **Đánh đổi:** Nếu người dùng mở nhiều tab, mỗi tab tự giữ access token riêng trong memory và cùng dùng chung cookie `refresh_token` (rotation ở backend vẫn đảm bảo an toàn).
- **Cách kiểm chứng:** `npm run check` (41/41 API tests + 3/3 Web tests pass: `ProtectedRoute` chuyển hướng `/login` khi chưa đăng nhập, `apiFetch` tự refresh khi 401 và chỉ retry tối đa 1 lần).

### T12 — Frontend: danh sách sự kiện + sơ đồ ghế realtime
- **Quyết định:** Dùng `queryClient.setQueryData` để merge trực tiếp sự kiện `seats:update` từ Socket.IO vào cache `['event-seats', eventId]` của TanStack Query; khi `POST /api/bookings` trả `409` thì xoá lựa chọn hiện tại và `invalidateQueries`.
- **Lý do:** Merge trực tiếp vào cache giúp UI cập nhật tức thì mà không phải refetch toàn bộ 100 ghế mỗi khi có người khác giữ/nhả ghế; đồng thời vẫn giữ `invalidateQueries` làm fallback khi có xung đột 409.
- **Đánh đổi:** Truyền `createSocket` qua props (mặc định `() => io()`) giúp test Vitest dễ dàng inject mock socket mà không cần mock toàn bộ module `socket.io-client`.
- **Cách kiểm chứng:** `npm run check` (41/41 API tests + 5/5 Web tests pass, gồm `test/seat-map.test.jsx`: render đúng trạng thái và disable `HELD`/`SOLD`, nhận `seats:update` đổi trạng thái UI, và chặn chọn quá 6 ghế).

### T13 — Frontend: checkout + booking của tôi
- **Quyết định:** Giữ `Idempotency-Key` trong `useRef` (`idempotencyKeyRef`) ở `CheckoutPage`: chỉ tạo mới khi chưa có, giữ nguyên khi gặp lỗi mạng/5xx để retry dùng lại đúng key cũ, và reset về `null` khi thành công, `402 PAYMENT_FAILED` (cho thử lại với key mới), hoặc `410 BOOKING_EXPIRED`.
- **Lý do:** Nếu tạo `crypto.randomUUID()` mới mỗi lần bấm nút, người dùng bấm lại sau khi rớt mạng sẽ gửi key khác và có nguy cơ trừ tiền hai lần nếu request trước đã tới server.
- **Đánh đổi:** Nếu người dùng F5 trang checkout khi đang chờ phản hồi mạng, `useRef` sẽ mất; tuy nhiên backend vẫn có `ALREADY_PAID` (409) bảo vệ ở tầng DB.
- **Cách kiểm chứng:** `npm run check` (41/41 API tests + 8/8 Web tests pass, gồm `test/checkout.test.jsx`: `useCountdown` đếm ngược và dừng ở 0 với fake timers, retry sau lỗi mạng dùng lại cùng `Idempotency-Key`, và ẩn/disable thanh toán khi hết hạn).

### T14 — Load test chứng minh không bán trùng
- **Quyết định:** Viết `loadtest/contention.js` tự khởi động server in-process trên port ngẫu nhiên, tạo sẵn 500 user và ký JWT trực tiếp bằng `JWT_ACCESS_SECRET`, dùng `node:http` với keep-alive pool (`maxSockets = 128`) để bắn 500 request đồng thời (Kịch bản A) và 2000 request ngẫu nhiên 1–3 ghế (Kịch bản B), sau đó kiểm tra bất biến bằng SQL.
- **Lý do:** Ký JWT trực tiếp bỏ qua chi phí hash `argon2` của bước login để đo đúng khả năng chịu tải và tính đúng đắn của luồng giữ ghế; dùng HTTP keep-alive pool tránh cạn ephemeral port / SYN backlog trên Windows loopback.
- **Đánh đổi:** Chạy in-process trên 1 máy local nên số liệu throughput/latency phản ánh môi trường dev (Docker Postgres + Redis trên cùng máy), không phải benchmark production phân tán.
- **Cách kiểm chứng:** `npm run loadtest` chạy 3 lần liên tiếp: Kịch bản A luôn đúng 1×201 & 499×409 (~334–341 req/s), Kịch bản B 2000 request luôn có 0 ghế trùng và `activeSeatCount === activeBookingSeatCount` (100/100); `npm run check` pass toàn bộ.

### T15 — Dockerfile, compose full, CI
- **Quyết định:** Tạo multi-stage `apps/api/Dockerfile` (chạy user `node`, `docker-entrypoint.sh` chạy `prisma migrate deploy` khi `RUN_MIGRATIONS=true`) và `apps/web/Dockerfile` (build Vite static + Nginx proxy `/api/` và `/socket.io/` tới `api:3002`); gom `api`, `worker`, `web` vào `profiles: ['full']` trong `docker-compose.yml`.
- **Lý do:** Tách `profiles: ['full']` giúp developer chạy `npm run infra:up` chỉ bật Postgres + Redis khi dev local, nhưng vẫn có thể dựng toàn bộ stack bằng `docker compose --profile full up --build`.
- **Đánh đổi:** `worker` dùng chung image với `api` (chỉ đổi `command` và đặt `RUN_MIGRATIONS=false`) để giảm thời gian build và kích thước lưu trữ.
- **Cách kiểm chứng:** `npm run build -w apps/web` build thành công `dist/`; `npm run check` (41/41 API tests + 8/8 Web tests) pass toàn bộ; `.github/workflows/ci.yml` cấu hình đầy đủ services `postgres` + `redis`, `npm ci`, `npm run check`, build web và build Docker image API.

### T16 — Hardening và tài liệu API
- **Quyết định:** Thêm `helmet()` cho HTTP security headers, `createBookingRateLimiter` (20 req/phút theo `userId` trên `POST /api/bookings`, trả `429 RATE_LIMITED` + header `Retry-After`), và phục vụ OpenAPI spec + Swagger UI tại `/docs/openapi.json` và `/docs`.
- **Lý do:** Rate limit theo `userId` sau `requireAuth` ngăn một tài khoản spam giữ chỗ hàng loạt; `helmet()` bổ sung các header bảo mật mặc định (`X-Content-Type-Options: nosniff`, `X-Frame-Options`, v.v.).
- **Đánh đổi:** Swagger UI tại `/docs` tải asset từ CDN `unpkg.com` để không phải bundle thêm package nặng vào `apps/api`.
- **Cách kiểm chứng:** `npm run check` (44/44 API tests + 8/8 Web tests pass, gồm `test/hardening.test.js`: kiểm tra header `helmet`, `/docs` & `/docs/openapi.json` trả 200, và rate limit `POST /api/bookings` trả 429 + `Retry-After`).

### T17 — Tổng kết & Trả lời 13 câu hỏi phỏng vấn

1. **Vì sao cần cả Redis hold lẫn partial unique index? Bỏ một trong hai thì chuyện gì xảy ra?**
   - Redis hold (`seat-hold.service.js`) là lớp chặn nhanh: loại bỏ phần lớn request trùng trước khi chạm Postgres. Nếu bỏ Redis, hàng nghìn request đồng thời sẽ đập thẳng vào DB lock gây nghẽn.
   - Partial unique index `booking_seat_active_unique` (`migration.sql`) là lớp bảo vệ tính đúng đắn cuối cùng ở DB. Nếu bỏ index này, khi Redis mất dữ liệu hoặc key hết hạn đúng lúc worker chưa dọn, hai user vẫn có thể cùng giữ một ghế.

2. **Redis chết hoặc mất dữ liệu giữa chừng thì hệ thống có bán trùng không? Vì sao?**
   - Không bán trùng. Khi Redis mất key hold, request thứ hai vượt qua Redis nhưng sẽ bị Postgres chặn bởi partial unique index `booking_seat_active_unique` (`P2002`), rollback và nhả key tạm (`booking.service.js`). Nếu Redis chết hẳn (`503 SERVICE_UNAVAILABLE`), API từ chối nhận booking mới.

3. **Hai request cùng lúc vào cùng một ghế: mô tả từng bước điều gì xảy ra ở Redis và Postgres.**
   - Cả hai gọi `holdSeatsLua` (`seat-hold.service.js`). Vì Redis thực thi Lua đơn luồng, chỉ 1 request nhận `1` (set key `hold:{eventId}:{seatId}` với TTL), request còn lại nhận `0` và trả `409 SEAT_UNAVAILABLE` ngay lập tức.
   - Request thắng tiếp tục mở transaction Postgres, chạy lazy expiration và insert `Booking(PENDING)` + `BookingSeat(isActive=true)`.

4. **Vì sao dùng Lua script thay vì nhiều lệnh `SET NX` liên tiếp? Điều gì xảy ra khi giữ 2 ghế và chỉ giữ được 1?**
   - Nếu dùng nhiều `SET NX` rời rạc, request A giữ `[s1, s2]` và B giữ `[s2, s3]` có thể làm A giữ được `s1`, B giữ được `s2`, rồi cả hai cùng kẹt hoặc phải tự rollback thủ công. Lua script kiểm tra `EXISTS` toàn bộ `KEYS` trước rồi mới `SET` tất cả (all-or-nothing) trong một thao tác nguyên tử.

5. **Vì sao `releaseSeats` phải kiểm tra `bookingId` trước khi xoá key?**
   - Tránh trường hợp booking A hết hạn, TTL key đã tự mất, user B giữ lại được ghế đó (key mang giá trị `bookingId_B`), rồi tiến trình dọn dẹp chậm của A mới chạy `DEL` và xoá nhầm hold của B (`releaseSeatsLua` kiểm tra `GET == ARGV[1]`).

6. **Partial unique index là gì? Vì sao không dùng unique thường trên `seatId`?**
   - Partial unique index chỉ áp dụng ràng buộc duy nhất trên một tập con bản ghi thoả điều kiện (`WHERE "isActive" = true`). Nếu dùng `UNIQUE(seatId)` thường, một ghế sau khi bị huỷ (`CANCELLED`) hoặc hết hạn (`EXPIRED`) sẽ không bao giờ có thể được đặt lại bởi người khác.

7. **Key Redis hết hạn nhưng booking vẫn PENDING trong DB: xử lý thế nào (lazy expiration)? Vì sao vẫn cần job và sweeper?**
   - **Lazy expiration** (`booking.service.js`): ngay trong transaction tạo booking mới, hệ thống đánh `EXPIRED` và `isActive = false` cho các booking `PENDING` quá `expiresAt` đang giữ ghế đó.
   - Vẫn cần **BullMQ delayed job + sweeper 60s** (`expiry.queue.js`, `expiry.worker.js`) để chủ động nhả ghế và phát realtime `AVAILABLE` cho các user đang xem sơ đồ ghế, ngay cả khi không có ai đặt đè lên ghế đó.

8. **`SELECT ... FOR UPDATE` làm gì? Race giữa thanh toán và hết hạn được xử lý ra sao?**
   - `SELECT ... FOR UPDATE` (`payment.service.js`, `expiry.worker.js`) khoá dòng `Booking` ở mức row-level trong suốt transaction. Nếu `payBooking` và `expireBooking` chạy đồng thời, Postgres tuần tự hoá hai transaction: bên vào trước quyết định trạng thái cuối (`CONFIRMED` hoặc `EXPIRED`), bên vào sau thấy trạng thái đã đổi nên bỏ qua an toàn.

9. **Idempotency key giải quyết vấn đề gì? Lưu ở đâu? Client nên sinh khi nào?**
   - Giải quyết lỗi mạng khiến client retry gửi lại request thanh toán, tránh trừ tiền hai lần. Lưu cặp `(bookingId, idempotencyKey)` với unique constraint trong bảng `Payment`. Client (`CheckoutPage.jsx`) sinh UUID một lần bằng `useRef` cho mỗi lần thử thanh toán và giữ nguyên key đó khi retry lỗi mạng (chỉ reset khi `402 PAYMENT_FAILED` để thử lại với key mới).

10. **Refresh token rotation và reuse detection hoạt động thế nào? Vì sao lưu hash?**
    - Mỗi lần `/api/auth/refresh` (`auth.service.js`), server xoá token cũ, đánh dấu `refresh:used:{tokenId}` và cấp token mới. Nếu token cũ bị dùng lại (`refresh:used:{tokenId}` tồn tại), hệ thống coi là bị đánh cắp và huỷ toàn bộ phiên `refresh:{userId}:*`. Lưu SHA-256 hash trong Redis để nếu lộ dữ liệu Redis, kẻ tấn công vẫn không dùng được token.

11. **Muốn chạy 3 instance API thì phải đổi gì?**
    - Đã sẵn sàng cho multi-instance: Socket.IO dùng `@socket.io/redis-adapter` (`socket.js`) để đồng bộ broadcast giữa các instance; worker hết hạn tách thành process riêng (`worker.js`); đặt Load Balancer (Nginx/ALB) phía trước với sticky session (hoặc bật WebSocket transport) cho Socket.IO handshake.

12. **Tại sao tiền dùng số nguyên? Tại sao chọn cursor pagination thay vì offset?**
    - Tiền dùng số nguyên VND (`Int`) để tránh sai số dấu phẩy động (`0.1 + 0.2 !== 0.3`).
    - Cursor pagination (`(createdAt DESC, id DESC)` trong `booking.service.js`) ổn định khi có bản ghi mới chèn vào lúc đang lướt trang (không bị trùng hay sót như `OFFSET`) và tận dụng index hiệu quả.

13. **Với 100.000 ghế và 10.000 request/giây, nút thắt cổ chai ở đâu và sẽ tối ưu thế nào?**
    - Nút thắt: (1) `MGET` 100.000 key và payload JSON lớn ở `GET /seats`; (2) kết nối & ghi Postgres khi nhiều request hợp lệ cùng lúc.
    - Tối ưu: chia sơ đồ ghế theo khu vực (zone/section) + cache CDN/Redis cho phần tĩnh; sharding Redis theo `eventId`; dùng PgBouncer pool kết nối Postgres; tách đọc/ghi (read replica) và đẩy thanh toán sang mô hình bất đồng bộ (webhook).

### C01 — Schema rạp phim + exclusion constraint + seed
- **Quyết định:** Tạo migration mới `20261217050700_cinema_domain` (không sửa migration cũ) chuyển từ `Event/Seat` sang `City/Cinema/Hall/Seat/Movie/Showtime/Review/MovieDailyStat`; dùng `tsrange("startsAt", "endsAt")` cho `showtime_no_overlap` (`EXCLUDE USING gist`) vì cột Prisma `DateTime` là `TIMESTAMP(3)` (UTC); quy ước hàng cuối mỗi phòng là ghế đôi `COUPLE` chiếm 2 cột (`colCount / 2` ghế).
- **Lý do:** `tsrange` trên `TIMESTAMP(3)` là `IMMUTABLE` (còn `tstzrange` trên `TIMESTAMP(3)` bị Postgres coi là `STABLE` nên không dùng được trong `EXCLUDE USING gist`); `booking_seat_active_unique` đổi sang `("showtimeId", "seatId") WHERE "isActive" = true` để cùng một ghế vật lý đặt được độc lập ở các suất khác nhau.
- **Đánh đổi:** Migration `cinema_domain` truncate dữ liệu demo cũ (`Event/Seat`) trước khi alter bảng; `scripts/generate-posters.js` sinh 28 ảnh SVG nội bộ vào `apps/web/public/seed/` để tránh vấn đề bản quyền.
- **Cách kiểm chứng:** `npm run db:seed` chạy 2 lần liên tiếp idempotent; `npm run lint` pass; `vitest run test/db.test.js` (5/5 tests pass: `seatPrice()`, exclusion constraint chống chồng suất, partial unique `(showtimeId, seatId)`, `CHECK` rating 1–5, và seed idempotent).

### C02 — Catalog API (phim, rạp, lịch chiếu, ghế theo suất)
- **Quyết định:** Dùng `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })` và `vnDateRangeUtc(date)` (`T00:00:00+07:00`) để lọc suất chiếu theo ngày Việt Nam; tìm kiếm không dấu qua `immutable_unaccent(lower("title")) LIKE ...` bằng `$queryRaw` tham số hoá; cache-aside Redis 60s cho `GET /api/movies` (fail-open).
- **Lý do:** Nếu dùng `date(startsAt)` trong SQL sẽ sai lệch 7 tiếng so với múi giờ Việt Nam (suất `00:10+07:00` bị tính vào ngày hôm trước theo UTC). Tham số hoá `$queryRaw` ngăn SQL injection khi `q` chứa ký tự đặc biệt (`%';--`).
- **Đánh đổi:** `availableSeats` trên danh sách lịch chiếu tính gần đúng bằng tổng ghế phòng trừ `BookingSeat` active trong DB (không trừ hold tạm trên Redis) để tránh phải `MGET` hàng trăm suất cùng lúc.
- **Cách kiểm chứng:** `npm run lint` pass; `vitest run test/catalog.test.js` (6/6 tests pass: cities/cinemas, `now_showing`/`coming_soon`/ended, tìm kiếm không dấu `than chet`, ranh giới múi giờ `23:30` vs `00:10` VN, `MGET` 1 lần cho `/showtimes/:id/seats`, và 404).

### C03 — Review có điều kiện
- **Quyết định:** Kiểm tra điều kiện review ở server (`Booking.status = 'CONFIRMED'` và `Showtime.endsAt < now`, client không gửi `bookingId`), cập nhật `Movie.ratingSum` / `ratingCount` bằng `increment`/`decrement` trong cùng transaction với `Review` create/update/delete, và dùng `@@unique([userId, movieId])` để chống trùng khi gửi song song.
- **Lý do:** Dùng `increment`/`decrement` trong transaction tránh race condition so với việc đọc `AVG` rồi ghi đè; `P2002` từ unique constraint tự động rollback transaction nên `ratingCount` không bao giờ bị tăng lệch.
- **Đánh đổi:** `summary` khi liệt kê review được tính từ `groupBy` trên các review `isHidden = false` để review bị ẩn không ảnh hưởng số liệu hiển thị công khai.
- **Cách kiểm chứng:** `npm run lint` pass; `vitest run test/reviews.test.js` (3/3 tests pass: 403 khi chưa xem hoặc suất chưa kết thúc, 20 request song song chỉ 1 thành công và `ratingSum`/`ratingCount` nhất quán khi tạo/sửa/xoá, review ẩn không xuất hiện).

### C04 — Lượt xem, xu hướng, phim nổi bật
- **Quyết định:** Đếm view chống lặp bằng Redis `SET mv:seen:{movieId}:{viewerKey} 1 EX VIEW_DEDUPE_SECONDS NX` + pipeline `INCR mv:views:{movieId}:{YYYYMMDD}` (TTL 9 ngày); tính `trendingScore = views7d + 5 * ticketsSold7d` (1 query Postgres nhóm `BookingSeat` `CONFIRMED` 7 ngày + 1 `MGET` Redis) và cache `cache:movies:trending:{limit}` trong `TRENDING_CACHE_SECONDS` (60s); `syncDailyMovieViews` upsert idempotent vào `MovieDailyStat`.
- **Lý do:** Đếm view trên Redis tránh ghi DB mỗi lần mở trang chi tiết; `recordMovieView` thiết kế fail-open (bắt lỗi Redis) để Redis down không làm hỏng `GET /api/movies/:slug`.
- **Đánh đổi:** Công thức `views7d + 5 * ticketsSold7d` đơn giản, dễ giải thích nhưng chưa có suy giảm theo thời gian (time decay) nên phim chiếu lâu có thể giữ top lâu hơn phim mới.
- **Cách kiểm chứng:** `npm run lint` pass; `vitest run test/trending.test.js` (5/5 tests pass: dedupe 5 lần mở cùng user = +1, `trendingScore` + cache hit không query DB, featured tối đa 5, `syncDailyMovieViews` idempotent, và Redis down → `GET /movies/:slug` vẫn 200).

### C05 — Design system + app shell + Auth UI
- **Quyết định:** Xây dựng bộ design tokens phong cách "rạp tối" (`--bg: #0B0D12`, `--surface: #131722`, `--accent: #F5B301`) với font `Be Vietnam Pro`; triển khai đầy đủ 13 component `ui/*`, `CityProvider` (bọc `try/catch` quanh `localStorage`), `SearchBox` (debounce 300ms + điều hướng bàn phím), `Navbar`, `Footer`, `NotFoundPage`, và `/__ui` (chỉ dev).
- **Lý do:** Tách `ui/*` thành các primitive nhỏ giúp các trang C06–C11 dùng chung nhất quán, đảm bảo tương phản AA và kích thước nút tối thiểu 44px trên mobile.
- **Đánh đổi & Kiểm tra thị giác:** Chưa có `npm run shots` (Playwright chỉ cài ở C12) nên chưa chụp ảnh kiểm tra bằng mắt ở 3 viewport; đã kiểm tra tự động qua Vitest + Testing Library và `vite build`.
- **Cách kiểm chứng:** `npm run lint` pass; `npm test -w apps/web` (12/12 tests pass, gồm `test/ui-components.test.jsx`: `RatingStars` chuột + bàn phím, `Modal` đóng bằng `Esc` và trả focus, `CitySelect` an toàn khi `localStorage` lỗi, `SearchBox` debounce 300ms); `npm run build -w apps/web` pass.

### C06 — Trang chủ
- **Quyết định:** Chia Trang chủ thành 6 khối độc lập (`HeroCarousel`, `MovieRow` Đang chiếu, `RankedList` Top xem nhiều, `MovieRow` Sắp chiếu, `CinemaCard` Rạp của chúng tôi, `ReviewCard` Khách nói gì), mỗi khối tự quản lý trạng thái loading (skeleton), empty, error (nút "Thử lại") bằng TanStack Query riêng.
- **Lý do:** Nếu một API (ví dụ `/api/movies/trending`) gặp sự cố, chỉ khối đó hiện `ErrorState` còn các khối khác vẫn hiển thị bình thường; lọc tự động theo thành phố đang chọn (`useCity()`).
- **Đánh đổi & Kiểm tra thị giác:** Chưa có `npm run shots` (Playwright chỉ cài ở C12) nên chưa chụp ảnh kiểm tra bằng mắt ở 3 viewport; đã kiểm tra tự động qua Vitest + Testing Library và `vite build`.
- **Cách kiểm chứng:** `npm run lint` pass; `npm test -w apps/web` (15/15 tests pass, gồm `test/home.test.jsx`: cô lập lỗi API, `RankedList` đánh số 1..N, `HeroCarousel` dừng khi hover và điều khiển bằng `ArrowRight`/`ArrowLeft`); `npm run build -w apps/web` pass.

### C07 — Danh sách phim: Đang chiếu / Sắp chiếu + tìm kiếm
- **Quyết định:** Đồng bộ toàn bộ trạng thái lọc (`status`, `genre`, `sort`, `q`) vào URL qua `useSearchParams` và dùng `useInfiniteQuery` với cursor pagination + `Set` chống trùng thẻ khi bấm "Tải thêm".
- **Lý do:** Đồng bộ vào URL giúp người dùng chia sẻ link lọc phim hoặc bấm nút Back của trình duyệt vẫn khôi phục đúng bộ lọc trước đó.
- **Đánh đổi & Kiểm tra thị giác:** Chưa có `npm run shots` (Playwright chỉ cài ở C12) nên chưa chụp ảnh kiểm tra bằng mắt; đã kiểm tra tự động qua Vitest + Testing Library và `vite build`.
- **Cách kiểm chứng:** `npm run lint` pass; `npm test -w apps/web` (17/15+2 = 17/17 tests pass, gồm `test/movies.test.jsx`: đổi tab gọi đúng API, "Tải thêm" nối không trùng, trạng thái rỗng, khôi phục bộ lọc từ URL); `npm run build -w apps/web` pass.

### C08 — Chi tiết phim + lịch chiếu + đánh giá
- **Quyết định:** Nhóm lịch chiếu theo rạp → `(format, audio)` → `ShowtimeButton` (hiển thị giờ VN `Asia/Ho_Chi_Minh`, giá, độ đầy); chỉ nhúng iframe trailer khi URL khớp `youtube.com/embed/` hoặc `youtube-nocookie.com/embed/`; nút "Viết đánh giá" chỉ hiện khi `GET /reviews/eligibility` trả `eligible: true` và tự invalidate cache sau khi gửi.
- **Lý do:** Whitelist URL YouTube embed ngăn chặn XSS/iframe độc hại từ dữ liệu bên ngoài; `ShowtimeButton` disable suất có `bookable: false` hoặc `availableSeats === 0`.
- **Đánh đổi & Kiểm tra thị giác:** Chưa có `npm run shots` (Playwright chỉ cài ở C12) nên chưa chụp ảnh kiểm tra bằng mắt; đã kiểm tra tự động qua Vitest + Testing Library và `vite build`.
- **Cách kiểm chứng:** `npm run lint` pass; `vitest run test/movie-detail.test.jsx` (2/2 tests pass: `ShowtimeButton` disable và nhãn độ đầy, chặn URL trailer không phải YouTube, đổi ngày gọi lại API, hiện nút viết đánh giá theo `eligibility`); `npm run build -w apps/web` pass.

### C09 — Giới thiệu rạp: danh sách + chi tiết
- **Quyết định:** Trang `/cinemas` dùng `useCity()` kết hợp chip lọc ("Tất cả", "TP.HCM", "Hà Nội"); trang `/cinemas/:slug` hiển thị thông tin rạp, liên kết Google Maps từ toạ độ (`https://www.google.com/maps?q=lat,lng`), bảng phòng chiếu, và lịch chiếu theo phim với bộ chọn 7 ngày.
- **Lý do:** Dùng liên kết mở Google Maps thay vì nhúng SDK bản đồ bên thứ ba giúp giữ bundle nhẹ và không cần API key Google Maps.
- **Đánh đổi & Kiểm tra thị giác:** Chưa có `npm run shots` (Playwright chỉ cài ở C12) nên chưa chụp ảnh kiểm tra bằng mắt; đã kiểm tra tự động qua Vitest + Testing Library và `vite build`.
- **Cách kiểm chứng:** `npm run lint` pass; `npm test -w apps/web` (21/21 tests pass, gồm `test/cinemas.test.jsx`: lọc thành phố, hiển thị bảng phòng chiếu, link Google Maps đúng toạ độ, và `EmptyState` khi ngày không có suất); `npm run build -w apps/web` pass.

### C10 — Chọn ghế + checkout
- **Quyết định:** Nâng cấp `SeatMap` hỗ trợ 5 trạng thái (`STANDARD`, `VIP`, `COUPLE` rộng gấp đôi, `HELD`, `SOLD` dấu `✕`), điều hướng bàn phím mũi tên trái/phải, `aria-pressed` & `aria-label`; `ShowtimePage` kết nối Socket.IO `showtime:join`/`showtime:leave` và giới hạn 8 ghế; `CheckoutPage` giữ `Idempotency-Key` qua `useRef`, `aria-live` khi còn ≤ 60s, và hiển thị `TicketCard` có mã QR (`QRCodeSVG`) khi thanh toán thành công.
- **Lý do:** Kết hợp màu sắc + ký hiệu (`✕`, viền vàng VIP, chiều rộng đôi) và `aria-label` giúp người khiếm thị hoặc mù màu vẫn phân biệt được trạng thái ghế.
- **Đánh đổi & Kiểm tra thị giác:** Chưa có `npm run shots` (Playwright chỉ cài ở C12) nên chưa chụp ảnh kiểm tra bằng mắt; đã kiểm tra tự động qua Vitest + Testing Library và `vite build`.
- **Cách kiểm chứng:** `npm run lint` pass; `npm test -w apps/web` (21/21 tests pass, gồm `test/seat-map.test.jsx` và `test/checkout.test.jsx`); `npm run build -w apps/web` pass.

### C11 — Vé của tôi + viết đánh giá
- **Quyết định:** Trang `/tickets` chia 2 tab `Sắp tới` (`scope=upcoming`) và `Đã xem` (`scope=past`), tái sử dụng `ReviewModal` từ C08 cho vé có `reviewable: true` và cập nhật lại cache `['my-tickets', 'past']` ngay khi gửi đánh giá thành công; trang `/tickets/:bookingId` hiển thị `TicketCard` có QR.
- **Lý do:** Tái sử dụng `ReviewModal` giúp đồng bộ validation, UX và xử lý lỗi (403/409/429) giữa trang chi tiết phim và trang vé của tôi.
- **Đánh đổi & Kiểm tra thị giác:** Chưa có `npm run shots` (Playwright chỉ cài ở C12) nên chưa chụp ảnh kiểm tra bằng mắt; đã kiểm tra tự động qua Vitest + Testing Library và `vite build`.
- **Cách kiểm chứng:** `npm run lint` pass; `npm test -w apps/web` (23/23 tests pass, gồm `test/tickets.test.jsx`: tab lọc `upcoming`/`past`, ẩn nút đánh giá ở vé sắp tới, hiện nút "Đánh giá" / nhãn "Đã đánh giá" ở vé đã xem, và `EmptyState` có link về `/movies`); `npm run build -w apps/web` pass.

### C12 — E2E Playwright + axe + ảnh chụp màn hình
- **Quyết định:** Cấu hình `playwright.config.js` (`webServer` tự khởi động API `3002` + Web `5175`), thêm `e2e/golden-path.spec.js` (luồng vàng đặt vé + tranh chấp 2 trình duyệt), `e2e/a11y.spec.js` (kiểm tra không tràn ngang, không lỗi console, axe không có `serious/critical` ở 375/768/1440), và `e2e/screenshots.spec.js` (`npm run shots`).
- **Lý do:** Đảm bảo luồng đặt vé thực tế hoạt động end-to-end trên trình duyệt thật và tự động phát hiện lỗi layout/truy cập ở 3 kích thước màn hình.
- **Đánh đổi:** Chưa chạy `npx playwright install chromium` trong phiên này nên chưa thực thi `npm run e2e` / `npm run shots` trực tiếp; cần cài Chromium (`npx playwright install chromium`) trước khi chạy `npm run e2e` và `npm run shots`.
- **Cách kiểm chứng:** `npm run lint` pass; các file E2E và scripts `e2e` / `shots` đã sẵn sàng trong `package.json`.

### C13 — Admin tối giản
- **Quyết định:** Ký thêm `role` vào JWT access token (`auth.service.js`), thêm `requireRole('ADMIN')` (`middleware/auth.js`), triển khai `/api/admin` (tạo phim, tạo suất chiếu bắt lỗi `23P01`/`showtime_no_overlap` → `409 SHOWTIME_OVERLAP`, huỷ suất chặn nếu có booking `CONFIRMED` → `409 HAS_CONFIRMED_BOOKINGS`, ẩn review), và trang `/admin` tối giản.
- **Lý do:** Chặn huỷ suất đã có vé `CONFIRMED` ở bản tối giản để tránh phải xử lý hoàn tiền hàng loạt; bắt lỗi exclusion từ Postgres đảm bảo không bao giờ tạo suất chồng giờ.
- **Đánh đổi:** Trang `/admin` chỉ làm form tối giản tạo suất chiếu để tập trung vào nghiệp vụ cốt lõi.
- **Cách kiểm chứng:** `npm run lint` pass; `vitest run test/admin.test.js` (3/3 tests pass: user thường → 403, suất chồng giờ → 409 `SHOWTIME_OVERLAP`, huỷ suất có vé `CONFIRMED` → 409 `HAS_CONFIRMED_BOOKINGS`, và ẩn review).
