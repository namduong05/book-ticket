> ĐỌC THÊM SPEC_CINEMA.md. Khi hai file mâu thuẫn, SPEC_CINEMA.md thắng.

# TicketRush — Hệ thống đặt vé chống đặt trùng (SPEC cho AI Agent)

> File này là **nguồn sự thật duy nhất** của dự án. AI Agent đọc toàn bộ file, sau đó làm lần lượt từng task ở mục 8.
> Mỗi task = **implement → test → lint → cập nhật PROGRESS.md + docs/NOTES.md → commit**.

---

## 1. Mục tiêu và điểm nhấn cho CV

Bài toán: **nhiều người cùng giành một ghế** — hệ thống tuyệt đối không bán trùng, ghế giữ chỗ tự nhả sau khi hết hạn, thanh toán không bị trừ tiền hai lần.

Ba lớp phòng thủ (đây là phần phải hiểu sâu để phỏng vấn):

1. **Redis atomic hold** (Lua script, all-or-nothing, TTL): chặn nhanh, giảm tải cho DB.
2. **Postgres partial unique index** trên `BookingSeat(seatId) WHERE isActive`: lớp bảo vệ cuối cùng, đúng ngay cả khi Redis mất dữ liệu.
3. **Row lock `SELECT ... FOR UPDATE`** + **idempotency key** khi thanh toán: tránh race giữa "thanh toán" và "hết hạn", tránh trừ tiền hai lần.

Bằng chứng để ghi lên CV: script load test chứng minh N request đồng thời vào cùng một ghế → đúng 1 thành công, kết quả ghi ở `docs/LOADTEST.md`.

---

## 2. Quy tắc làm việc cho AI Agent (BẮT BUỘC)

### 2.1 Vòng lặp cho mỗi task
1. Đọc `PROGRESS.md`, chọn task chưa tick đầu tiên. Đọc kỹ mục tiêu, việc cần làm, acceptance, test bắt buộc của task đó.
2. Viết **test trước hoặc cùng lúc** với code. Test bắt buộc trong task là tối thiểu, được thêm test khác nếu cần.
3. Chạy `npm run check` (= `lint` + `test`). Tất cả phải xanh.
4. Với task có hành vi runtime (HTTP, Docker, UI), chạy thử thật (curl / `docker compose`) và xác nhận acceptance.
5. Cập nhật `PROGRESS.md` (tick `[x]`, ghi commit hash ở lần sau nếu cần) và thêm mục `### Txx` vào `docs/NOTES.md` (3-5 gạch đầu dòng: **Quyết định / Lý do / Đánh đổi / Cách kiểm chứng**). NOTES.md là tài liệu để chủ dự án ôn phỏng vấn, viết bằng tiếng Việt, dễ hiểu.
6. Commit (mục 2.2). Báo cáo ngắn gọn.

### 2.2 Git và commit
- Task T00 chạy `git init -b main`. Làm việc trực tiếp trên `main` (repo cá nhân), không tạo nhánh trừ khi người dùng yêu cầu.
- **Mỗi task tối thiểu 1 commit**, tối đa 3 commit nếu task lớn và mỗi commit đều build + test xanh.
- Chuẩn **Conventional Commits**, tiếng Anh, thể mệnh lệnh, chữ thường, không dấu chấm cuối, dòng đầu ≤ 72 ký tự:
  ```
  <type>(<scope>): <subject>

  - what changed (1-4 gạch đầu dòng, nói "cái gì" và "vì sao")

  Task: T05
  ```
  `type`: `feat`, `fix`, `test`, `refactor`, `docs`, `chore`, `ci`, `build`, `perf`. `scope`: `api`, `web`, `db`, `infra`, `loadtest`, `docs`.
- Commit message gợi ý có sẵn ở từng task, được tinh chỉnh cho đúng thực tế đã làm nhưng phải theo chuẩn trên.
- Trước khi commit: `git status` và `git diff --staged --stat`. Chỉ `git add` các file thuộc task. Dùng `git commit -F` hoặc nhiều `-m` để có body.
- **Tuyệt đối không** commit `.env`, `node_modules`, `dist`, file credential, log. Không `git push --force`, không `git reset --hard`, không rewrite history. Không push nếu người dùng chưa yêu cầu.

### 2.3 Chất lượng code
- **JavaScript ESM (ES2022)**: `"type": "module"`, dùng `import/export`, import nội bộ **bắt buộc có đuôi `.js`** (vd `import { prisma } from '../lib/prisma.js'`). Frontend dùng file `.jsx`. Dùng `const`/`let`, `===`, không `var`.
- Vì không có type checker, **Zod validate mọi ranh giới** (HTTP, biến môi trường, payload queue, payload socket) và viết **JSDoc** (`@param`, `@returns`, `@typedef`) cho hàm public của service và lib để editor gợi ý đúng.
- Mọi input HTTP validate bằng **Zod** (body, query, params). Biến môi trường validate fail-fast khi khởi động.
- Tách tầng: `routes` (HTTP) → `service` (nghiệp vụ) → `lib` (prisma, redis). Service nhận dependency qua tham số/factory để test dễ.
- Lỗi nghiệp vụ ném `AppError(code, httpStatus, message, details?)`. Không `console.log`, dùng logger `pino`.
- Thời gian luôn UTC. ID là UUID. **Tiền là số nguyên VND** (không float).
- Không thêm thư viện ngoài danh sách mục 3. Nếu thật sự cần, ghi lý do vào NOTES.md.
- Không tự mở rộng scope; ý tưởng thêm ghi vào mục "Backlog" cuối `PROGRESS.md`.
- Test là integration test dùng Postgres + Redis thật (qua Docker), DB `ticketrush_test`, Redis DB index `1`. Mỗi test file tự dọn dữ liệu (`resetDb()` + `flushdb`).

### 2.4 Khi bị kẹt
- Test đỏ sau **3 lần sửa** liên tiếp: dừng, ghi mục `Blocked` trong `PROGRESS.md` (lỗi gì, đã thử gì), hỏi người dùng. Không xoá/skip test để qua mặt.
- Không bịa API của thư viện: khi cấu hình Prisma, BullMQ, Socket.IO, Vite, đọc docs đúng phiên bản đang cài.

### 2.5 Mẫu PROGRESS.md (T00 tạo file này, chép nguyên danh sách bên dưới, không bỏ task nào)

```markdown
# Progress
## Tasks
- [ ] T00 Bootstrap monorepo [MUST]
- [ ] T01 Docker infra + API skeleton [MUST]
- [ ] T02 Prisma schema, migration, seed [MUST]
- [ ] T03 Auth [MUST]
- [ ] T04 Events và sơ đồ ghế (đọc) [MUST]
- [ ] T05 Seat hold service bằng Redis Lua [MUST]
- [ ] T06 Tạo booking (giữ chỗ) [MUST]
- [ ] T07 Hết hạn giữ chỗ (BullMQ) [MUST]
- [ ] T08 Thanh toán idempotent [MUST]
- [ ] T09 Huỷ booking và booking của tôi [MUST]
- [ ] T10 Realtime Socket.IO + Redis adapter [MUST]
- [ ] T11 Frontend bootstrap + Auth UI [MUST]
- [ ] T12 Frontend: danh sách sự kiện + sơ đồ ghế realtime [MUST]
- [ ] T13 Frontend: checkout + booking của tôi [MUST]
- [ ] T14 Load test chứng minh không bán trùng [MUST]
- [ ] T15 Dockerfile, compose full, CI [MUST]
- [ ] T16 Hardening và tài liệu API [NICE]
- [ ] T17 README, kiến trúc, tổng kết phỏng vấn [MUST]
## Blocked
(trống)
## Backlog
(ý tưởng ngoài scope)
```

---

## 3. Tech stack

| Hạng mục | Lựa chọn |
|---|---|
| Runtime / package | Node.js 22 LTS, npm workspaces |
| Ngôn ngữ | JavaScript (ESM, ES2022) + JSDoc, validate bằng Zod |
| API | Express 5, Zod, pino + pino-http, helmet, cors, cookie-parser |
| ORM / DB | Prisma (bản ổn định mới nhất) + PostgreSQL 16 |
| Cache / lock / queue | Redis 7, `ioredis`, BullMQ |
| Auth | JWT access (`jsonwebtoken`), refresh token rotation lưu Redis, `argon2` (nếu lỗi build native, dùng `bcryptjs`) |
| Realtime | Socket.IO + `@socket.io/redis-adapter` |
| Dev/chạy API | `node --watch --env-file=.env` (dev); **không cần bước build**, production chạy `node src/server.js` |
| Test | Vitest, Supertest, `socket.io-client` |
| Frontend | React 18+, Vite (JSX), Tailwind CSS, React Router, TanStack Query, socket.io-client |
| Load test | Script JavaScript dùng `undici` hoặc `autocannon` |
| DevOps | Docker, Docker Compose, GitHub Actions |

---

## 4. Cấu trúc thư mục

```
ticketrush/
├─ apps/
│  ├─ api/
│  │  ├─ prisma/ (schema.prisma, migrations/, seed.js)
│  │  ├─ src/
│  │  │  ├─ config/env.js
│  │  │  ├─ lib/ (prisma.js, redis.js, logger.js, errors.js)
│  │  │  ├─ middleware/ (auth.js, error-handler.js, validate.js, rate-limit.js)
│  │  │  ├─ modules/
│  │  │  │  ├─ auth/ (routes, service, schemas)
│  │  │  │  ├─ events/ (routes, service)
│  │  │  │  ├─ bookings/ (routes, service, seat-hold.service.js, expiry.queue.js, expiry.worker.js)
│  │  │  │  ├─ payments/ (payment.service.js, mock-gateway.js)
│  │  │  │  └─ realtime/ (socket.js, publisher.js)
│  │  │  ├─ app.js        # createApp(deps)
│  │  │  ├─ server.js     # http + socket.io + graceful shutdown
│  │  │  └─ worker.js     # entry cho BullMQ workers
│  │  ├─ test/ (setup.js, helpers.js)
│  │  ├─ vitest.config.js, package.json, Dockerfile
│  └─ web/ (Vite React, file .jsx)
├─ loadtest/ (contention.js, README.md)
├─ docker/postgres-init/01-create-test-db.sql
├─ docs/ (NOTES.md, ARCHITECTURE.md, LOADTEST.md)
├─ .github/workflows/ci.yml
├─ docker-compose.yml
├─ SPEC.md, PROGRESS.md, README.md
├─ package.json (khai báo `workspaces`), package-lock.json, eslint.config.js
├─ .prettierrc, .editorconfig, .gitignore, .nvmrc, .env.example, .env.test.example
```

Scripts ở root `package.json` (chạy bằng `npm run <tên>`): `infra:up` (`docker compose up -d postgres redis`), `infra:down`, `dev:api`, `dev:worker`, `dev:web`, `db:generate`, `db:migrate`, `db:seed`, `lint`, `test`, `check` (= lint + test), `loadtest`.

Cổng (map ra máy host): API `3002`, Web `5175`, Postgres `5434`, Redis `6381`. Trong container Postgres vẫn nghe 5432 và Redis 6379, chỉ cổng map ra host là số trên. Vite phải đặt `server: { port: 5175, strictPort: true }`.

Quy ước npm: dùng **npm workspaces** (`package.json` gốc có `"workspaces": ["apps/*"]`), commit `package-lock.json`, CI và Docker dùng `npm ci`. Script gốc ủy quyền xuống workspace, ví dụ `"dev:api": "npm run dev -w apps/api"`. Thêm dependency: `npm install <pkg> -w apps/api`. Không dùng pnpm/yarn. Script của `apps/api`: `dev` = `node --watch --env-file=.env src/server.js`, `dev:worker` = `node --watch --env-file=.env src/worker.js`, `start` = `node src/server.js`, `test` = `vitest run`.

---

## 5. Biến môi trường (`.env.example`)

```
NODE_ENV=development
PORT=3002
LOG_LEVEL=info
DATABASE_URL=postgresql://ticketrush:ticketrush@localhost:5434/ticketrush
REDIS_URL=redis://localhost:6381/0
JWT_ACCESS_SECRET=change-me-min-32-chars-change-me-min-32
JWT_ACCESS_TTL=15m
REFRESH_TTL_DAYS=7
HOLD_TTL_SECONDS=300
MAX_SEATS_PER_BOOKING=6
CORS_ORIGIN=http://localhost:5175
```

`.env.test.example`: giống trên nhưng `DATABASE_URL=.../ticketrush_test`, `REDIS_URL=redis://localhost:6381/1`, `HOLD_TTL_SECONDS=2`.

---

## 6. Thiết kế

### 6.1 Data model (Prisma, Agent hoàn thiện relation)

```prisma
enum BookingStatus { PENDING CONFIRMED CANCELLED EXPIRED }
enum PaymentStatus { SUCCEEDED FAILED }

model User {
  id           String   @id @default(uuid()) @db.Uuid
  email        String   @unique
  passwordHash String
  name         String
  createdAt    DateTime @default(now())
  bookings     Booking[]
}

model Event {
  id        String   @id @default(uuid()) @db.Uuid
  name      String
  venue     String
  startsAt  DateTime
  createdAt DateTime @default(now())
  seats     Seat[]
  bookings  Booking[]
}

model Seat {
  id      String @id @default(uuid()) @db.Uuid
  eventId String @db.Uuid
  label   String            // "A1"
  row     String            // "A"
  number  Int
  price   Int               // VND
  // relations...
  @@unique([eventId, label])
  @@index([eventId])
}

model Booking {
  id          String        @id @db.Uuid     // do app sinh (cần có trước khi hold Redis)
  userId      String        @db.Uuid
  eventId     String        @db.Uuid
  status      BookingStatus @default(PENDING)
  totalAmount Int
  expiresAt   DateTime?                      // null khi CONFIRMED
  createdAt   DateTime      @default(now())
  updatedAt   DateTime      @updatedAt
  // relations...
  @@index([userId, createdAt])
  @@index([status, expiresAt])
}

model BookingSeat {
  id        String  @id @default(uuid()) @db.Uuid
  bookingId String  @db.Uuid
  seatId    String  @db.Uuid
  isActive  Boolean @default(true)          // false khi booking CANCELLED/EXPIRED
  // relations...
  @@index([bookingId])
  @@index([seatId])
  // Partial unique index tạo bằng SQL thô trong migration (xem dưới)
}

model Payment {
  id             String        @id @default(uuid()) @db.Uuid
  bookingId      String        @db.Uuid
  amount         Int
  status         PaymentStatus
  idempotencyKey String
  createdAt      DateTime      @default(now())
  // relations...
  @@unique([bookingId, idempotencyKey])
}
```

Migration SQL thô (thêm vào file migration):

```sql
CREATE UNIQUE INDEX "booking_seat_active_unique"
  ON "BookingSeat" ("seatId") WHERE "isActive" = true;
```

### 6.2 Trạng thái ghế (tính khi đọc, không lưu cột riêng)
- `SOLD`: có `BookingSeat.isActive` thuộc booking `CONFIRMED`.
- `HELD`: không SOLD và có key Redis `hold:{eventId}:{seatId}`.
- `AVAILABLE`: còn lại.

Booking: `PENDING → CONFIRMED` (thanh toán OK) | `PENDING → CANCELLED` (user huỷ) | `PENDING → EXPIRED` (quá hạn). Trạng thái cuối không đổi nữa.

### 6.3 Redis keys

| Key | Giá trị | TTL | Ý nghĩa |
|---|---|---|---|
| `hold:{eventId}:{seatId}` | `bookingId` | `HOLD_TTL_SECONDS` | Ghế đang được giữ |
| `refresh:{userId}:{tokenId}` | hash của refresh token | `REFRESH_TTL_DAYS` | Refresh token hợp lệ |
| `refresh:used:{tokenId}` | `1` | `REFRESH_TTL_DAYS` | Phát hiện dùng lại token cũ (reuse detection) |
| BullMQ | `bull:*` | do BullMQ | Queue hết hạn booking |

### 6.4 Lua scripts (`seat-hold.service.js`)

Hold nhiều ghế, **tất cả hoặc không ghế nào**:

```lua
-- KEYS = các key hold; ARGV[1] = bookingId; ARGV[2] = ttl giây
for i = 1, #KEYS do
  if redis.call('EXISTS', KEYS[i]) == 1 then return 0 end
end
for i = 1, #KEYS do
  redis.call('SET', KEYS[i], ARGV[1], 'EX', ARGV[2])
end
return 1
```

Release chỉ xoá key nếu đúng chủ (tránh xoá nhầm hold của người khác sau khi TTL hết và có người mới giữ):

```lua
-- KEYS = các key hold; ARGV[1] = bookingId
for i = 1, #KEYS do
  if redis.call('GET', KEYS[i]) == ARGV[1] then redis.call('DEL', KEYS[i]) end
end
return 1
```

### 6.5 Luồng chính

**Tạo booking (giữ chỗ)** `POST /api/bookings`
1. Validate `seatIds` (1..`MAX_SEATS_PER_BOOKING`, không trùng, thuộc đúng event).
2. `bookingId = randomUUID()`.
3. Chạy Lua hold (holder = `bookingId`). Trả 0 → `409 SEAT_UNAVAILABLE`. Redis lỗi → `503 SERVICE_UNAVAILABLE`.
4. Transaction Postgres:
   - **Lazy expiration**: đánh `EXPIRED` các booking `PENDING` quá `expiresAt` có chứa các ghế này, set `BookingSeat.isActive=false` (xử lý trường hợp key Redis đã hết hạn nhưng job dọn chưa chạy).
   - Insert `Booking(PENDING, expiresAt = now + TTL)` + `BookingSeat(isActive=true)`.
   - Vi phạm partial unique index (Prisma `P2002` hoặc lỗi SQL `23505`) → rollback, **release Redis hold**, trả `409 SEAT_UNAVAILABLE`.
   - Lỗi khác → release Redis hold, ném tiếp.
5. Enqueue job `expire-booking` (delay = TTL + 1s, `jobId = bookingId` để dedupe).
6. Publish realtime `seats:update` (HELD). Trả `201`.

**Thanh toán** `POST /api/bookings/:id/pay` (header `Idempotency-Key` bắt buộc)
1. Interactive transaction: `SELECT * FROM "Booking" WHERE id=$1 FOR UPDATE`.
2. Đã có `Payment(bookingId, idempotencyKey)` → trả lại đúng kết quả cũ (idempotent replay).
3. Booking không phải của user → `403`. `CONFIRMED` (key khác) → `409 ALREADY_PAID`. `CANCELLED`/`EXPIRED` → `409 BOOKING_NOT_PENDING`.
4. `now > expiresAt` → chuyển `EXPIRED`, nhả ghế, trả `410 BOOKING_EXPIRED`.
5. Gọi mock gateway: `simulate=fail` → ghi `Payment(FAILED)` nhưng booking vẫn `PENDING`, trả `402 PAYMENT_FAILED` (cho phép thử lại với key mới).
6. Thành công: `Payment(SUCCEEDED)`, booking `CONFIRMED`, `expiresAt=null`. Sau commit: release Redis hold, publish `SOLD`.

**Hết hạn** (`expiry.worker.js`): job delay + sweeper lặp mỗi 60s làm lưới an toàn. Cả hai dùng chung hàm `expireBooking(id)`: lock row `FOR UPDATE`, chỉ xử lý nếu vẫn `PENDING` và quá hạn → `EXPIRED`, `isActive=false`, release Redis, publish `AVAILABLE`.

### 6.6 API

| Method | Path | Auth | Mô tả |
|---|---|---|---|
| GET | `/health` | - | Kiểm tra Postgres + Redis |
| POST | `/api/auth/register` | - | `{email,password,name}` → 201 |
| POST | `/api/auth/login` | - | → `{accessToken,user}` + cookie `refresh_token` (httpOnly, sameSite=lax) |
| POST | `/api/auth/refresh` | cookie | Xoay refresh token, trả access token mới |
| POST | `/api/auth/logout` | cookie | Huỷ refresh token |
| GET | `/api/auth/me` | Bearer | Thông tin user |
| GET | `/api/events` | - | Danh sách sự kiện |
| GET | `/api/events/:eventId` | - | Chi tiết |
| GET | `/api/events/:eventId/seats` | - | `[{id,label,row,number,price,status}]` |
| POST | `/api/bookings` | Bearer | `{eventId,seatIds[]}` → 201 `{id,status,expiresAt,totalAmount,seats}` |
| GET | `/api/bookings` | Bearer | Booking của tôi (cursor pagination) |
| GET | `/api/bookings/:id` | Bearer | Chi tiết (chỉ chủ sở hữu) |
| POST | `/api/bookings/:id/pay` | Bearer | Header `Idempotency-Key`, body `{simulate?: "success"\|"fail"}` |
| POST | `/api/bookings/:id/cancel` | Bearer | Huỷ booking `PENDING` |

Socket.IO: client emit `event:join {eventId}` / `event:leave`; server emit tới room `event:{eventId}` sự kiện `seats:update {eventId, seatIds, status}`.

### 6.7 Định dạng lỗi và mã lỗi

```json
{ "error": { "code": "SEAT_UNAVAILABLE", "message": "...", "details": {} } }
```

`VALIDATION_ERROR 400`, `IDEMPOTENCY_KEY_REQUIRED 400`, `UNAUTHORIZED 401`, `PAYMENT_FAILED 402`, `FORBIDDEN 403`, `NOT_FOUND 404`, `SEAT_UNAVAILABLE 409`, `ALREADY_PAID 409`, `BOOKING_NOT_PENDING 409`, `BOOKING_EXPIRED 410`, `RATE_LIMITED 429`, `INTERNAL 500`, `SERVICE_UNAVAILABLE 503`.

---

## 7. Docker Compose (khung, hoàn thiện ở T01 và T15)

```yaml
name: ticketrush
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: ticketrush
      POSTGRES_PASSWORD: ticketrush
      POSTGRES_DB: ticketrush
    ports: ["5434:5432"]
    volumes:
      - pgdata:/var/lib/postgresql/data
      - ./docker/postgres-init:/docker-entrypoint-initdb.d   # tạo DB ticketrush_test
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ticketrush"]
      interval: 5s
      timeout: 3s
      retries: 10
  redis:
    image: redis:7-alpine
    command: ["redis-server", "--appendonly", "yes"]
    ports: ["6381:6379"]
    volumes: [redisdata:/data]
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 10
  # T15 thêm: api, worker, web với profiles: ["full"]
volumes:
  pgdata:
  redisdata:
```

---

## 8. Danh sách task

Ký hiệu: **[MUST]** bắt buộc cho CV, **[NICE]** làm nếu còn thời gian. Mỗi task nhỏ để Agent hoàn thành trong 1 phiên.

### T00 — Bootstrap monorepo [MUST]
- **Mục tiêu:** khung repo sạch, công cụ chất lượng chạy được.
- **Việc cần làm:** `git init -b main`; `package.json` gốc (`"private": true`, `"workspaces": ["apps/*"]`, `"type": "module"`); `.nvmrc` (22); ESLint flat config (`@eslint/js` recommended + rule `eqeqeq`, `no-var`, `prefer-const`, `no-unused-vars` cho phép tiền tố `_`; `eslint-plugin-react-hooks` cho web); Prettier; `.editorconfig`; `.gitignore` (node_modules, dist, .env, .env.test, coverage); scripts root (mục 4); tạo `PROGRESS.md` (mẫu 2.5, liệt kê toàn bộ T00-T17), `docs/NOTES.md` (khung), `README.md` (tạm).
- **Acceptance:** `npm install` thành công (sinh `package-lock.json`, phải commit); `npm run lint` chạy xanh; `npm test` chạy được (dùng `--passWithNoTests`).
- **Commit:** `chore: bootstrap npm workspaces monorepo with eslint and prettier`

### T01 — Docker infra + API skeleton [MUST]
- **Mục tiêu:** API chạy được, kết nối Postgres + Redis, có health check.
- **Việc cần làm:** `docker-compose.yml` (mục 7) + `docker/postgres-init/01-create-test-db.sql`; `.env.example`, `.env.test.example`; `apps/api`: `env.js` (Zod, fail-fast), logger pino + request id (`x-request-id`), `prisma.js`/`redis.js` singleton, `AppError` + error handler (định dạng 6.7), `createApp()`, `server.js` (graceful shutdown SIGTERM: đóng http, redis, prisma); `GET /health` ping cả hai với timeout 1s (200 `{status:"ok",postgres:"up",redis:"up"}`, lỗi → 503); `vitest.config.js` (load `.env.test`, `fileParallelism:false`), `test/setup.js` (flush Redis DB 1).
- **Acceptance:** `npm run infra:up` rồi `npm run dev:api`, `curl localhost:3002/health` → 200; tắt Redis → 503.
- **Test bắt buộc:** health OK; route không tồn tại trả 404 đúng format; thiếu biến môi trường → `env` ném lỗi rõ ràng.
- **Commit:** `feat(api): add express skeleton, config validation and health check`

### T02 — Prisma schema, migration, seed [MUST]
- **Mục tiêu:** DB đúng thiết kế, có partial unique index, có dữ liệu mẫu.
- **Việc cần làm:** hoàn thiện schema mục 6.1; migration kèm SQL partial unique index; `seed.js`: 1 event "Concert Demo" với 10 hàng (A-J) x 10 ghế = 100 ghế (giá 500000-1500000 theo hàng), 3 user mẫu; script `db:generate` (`prisma generate`, cũng chạy trong `postinstall` của `apps/api` để dự án chạy được ngay sau `npm install`), `db:migrate`, `db:seed`; helper `resetDb()` cho test (TRUNCATE ... CASCADE); globalSetup test chạy `prisma migrate deploy` lên `ticketrush_test`.
- **Acceptance:** `npm run db:migrate && npm run db:seed` chạy được; `\d "BookingSeat"` thấy index `booking_seat_active_unique`.
- **Test bắt buộc:** insert 2 `BookingSeat` active cùng `seatId` → lỗi unique; một active + một `isActive=false` cùng `seatId` → được phép; seed idempotent (chạy 2 lần không nhân đôi).
- **Commit:** `feat(db): add prisma schema with partial unique index and seed data`

### T03 — Auth [MUST]
- **Mục tiêu:** đăng ký/đăng nhập an toàn, refresh token rotation.
- **Việc cần làm:** các endpoint auth (mục 6.6); hash `argon2`; access JWT (`JWT_ACCESS_TTL`); refresh token ngẫu nhiên 32 byte, lưu **hash** trong Redis (`refresh:{userId}:{tokenId}`), gửi qua cookie httpOnly; refresh = xoay token (xoá cũ, tạo mới); dùng lại token đã xoay → huỷ toàn bộ phiên của user (reuse detection, `refresh:used:*`); middleware `requireAuth`; rate limit đơn giản cho `/login` (INCR + EXPIRE theo IP+email, tối đa 10 lần/15 phút → 429).
- **Acceptance:** luồng register → login → me → refresh → logout chạy đúng bằng curl.
- **Test bắt buộc:** email trùng → 409/400 đúng format; sai mật khẩu → 401 (không lộ email có tồn tại hay không); `/me` không token → 401; token hết hạn → 401; refresh xoay token và token cũ không dùng lại được; reuse detection huỷ phiên; login quá giới hạn → 429; password không bao giờ xuất hiện trong response/log.
- **Commit:** `feat(api): add auth with argon2, jwt and refresh token rotation`

### T04 — Events và sơ đồ ghế (đọc) [MUST]
- **Mục tiêu:** API đọc sự kiện và trạng thái ghế.
- **Việc cần làm:** `GET /api/events`, `/:eventId`, `/:eventId/seats`. Trạng thái ghế theo 6.2: lấy ghế + ghế SOLD bằng 1 query, ghế HELD bằng **một lệnh `MGET`** các key hold (không gọi Redis từng ghế một).
- **Acceptance:** seats trả đủ 100 ghế; ghế `AVAILABLE` mặc định.
- **Test bắt buộc:** event không tồn tại → 404; ghế có key hold Redis → `HELD`; ghế có booking CONFIRMED → `SOLD`; số query DB cho `/seats` không phụ thuộc số ghế (không N+1).
- **Commit:** `feat(api): add events and seat map endpoints`

### T05 — Seat hold service bằng Redis Lua [MUST]
- **Mục tiêu:** giữ/nhả nhiều ghế nguyên tử.
- **Việc cần làm:** `seat-hold.service.js` với `holdSeats(eventId, seatIds, bookingId, ttl)` và `releaseSeats(eventId, seatIds, bookingId)` dùng 2 script Lua ở 6.4 (nạp bằng `defineCommand` hoặc `EVALSHA` có fallback).
- **Acceptance:** hold trả `true/false`, TTL đúng.
- **Test bắt buộc:** 200 lần `holdSeats` song song cùng 1 ghế với 200 `bookingId` khác nhau → **đúng 1 `true`**; A giữ `[s1,s2]` và B giữ `[s2,s3]` song song → đúng 1 bên thắng, bên thua **không** để lại key nào (s3 không bị giữ); key tự biến mất sau TTL; `releaseSeats` với sai `bookingId` không xoá key của người khác.
- **Commit:** `feat(api): add atomic seat hold and release with redis lua scripts`

### T06 — Tạo booking (giữ chỗ) [MUST]
- **Mục tiêu:** `POST /api/bookings` theo đúng luồng 6.5.
- **Việc cần làm:** `booking.service.js#createBooking`; lazy expiration trong transaction; bắt lỗi unique (`P2002`) → release Redis → 409; ghi `expiresAt`; trả danh sách ghế + `totalAmount`. (Enqueue job và publish realtime nối ở T07 và T10, tạm để interface rỗng/no-op.)
- **Acceptance:** booking tạo được, Redis có key hold, DB có `Booking PENDING` và `BookingSeat` active.
- **Test bắt buộc:** 50 user song song đặt **cùng 1 ghế** → đúng 1 × 201 và 49 × 409, DB chỉ có 1 `BookingSeat` active cho ghế đó; **mô phỏng mất Redis** (xoá key hold sau khi user A thành công, rồi user B đặt cùng ghế) → B vẫn bị 409 nhờ unique index, và key hold do B vừa tạo được release; ghế thuộc event khác → 400; > 6 ghế → 400; seatIds trùng nhau → 400; ghế SOLD → 409; Redis down → 503 và không để lại dữ liệu rác trong DB; lazy expiration: booking PENDING quá hạn (insert tay `expiresAt` quá khứ, không có key Redis) không chặn người khác đặt.
- **Commit:** `feat(api): add booking creation with redis hold and postgres unique guard`

### T07 — Hết hạn giữ chỗ (BullMQ) [MUST]
- **Mục tiêu:** ghế tự nhả đúng hạn, kể cả khi server khởi động lại.
- **Việc cần làm:** `expiry.queue.js` (delayed job `jobId=bookingId`, `removeOnComplete`), `expiry.worker.js` (hàm `expireBooking(id)` theo 6.5), sweeper repeatable job mỗi 60s (`sweepExpiredBookings` quét `PENDING AND expiresAt < now() LIMIT 500`), `worker.js` entry riêng (`npm run dev:worker`); gọi enqueue trong `createBooking`.
- **Test bắt buộc:** với `HOLD_TTL_SECONDS=2`: tạo booking → chờ ≈3s (worker chạy trong process test) → booking `EXPIRED`, `isActive=false`, key Redis không còn, user khác đặt lại được; sweeper xử lý booking quá hạn **không có job** (insert tay); `expireBooking` gọi 2 lần liên tiếp vẫn đúng (idempotent); booking đã `CONFIRMED` không bị expire.
- **Commit:** `feat(api): expire unpaid bookings with bullmq delayed jobs and sweeper`

### T08 — Thanh toán idempotent [MUST]
- **Mục tiêu:** `POST /api/bookings/:id/pay` đúng 6.5.
- **Việc cần làm:** `payment.service.js`, `mock-gateway.js` (`success`/`fail`, delay giả 100-300ms), validate header `Idempotency-Key` (UUID), lock `FOR UPDATE` bằng `$queryRaw` trong `$transaction`.
- **Test bắt buộc:** gọi 2 lần cùng key → cùng response, **chỉ 1 `Payment`**; 2 request song song khác key → 1 × 200 và 1 × 409 `ALREADY_PAID`; thiếu key → 400; `simulate=fail` → 402, booking vẫn PENDING, thử lại key mới thành công; thanh toán sau `expiresAt` → 410, booking `EXPIRED`, ghế nhả; **race pay vs expire**: chạy `payBooking` và `expireBooking` song song 20 lần ở thời điểm sát hạn → kết quả luôn nhất quán (hoặc CONFIRMED, hoặc EXPIRED, không bao giờ cả hai, không ghế nào bị mất khoá); user khác thanh toán booking không phải của mình → 403.
- **Commit:** `feat(api): add idempotent payment with row-level locking`

### T09 — Huỷ booking và booking của tôi [MUST]
- **Việc cần làm:** `POST /:id/cancel` (chỉ PENDING, lock row, `isActive=false`, release Redis); `GET /api/bookings` cursor pagination (`createdAt,id`), `GET /:id` chỉ chủ sở hữu.
- **Test bắt buộc:** huỷ rồi ghế đặt lại được; huỷ booking CONFIRMED → 409; huỷ 2 lần idempotent hoặc 409 rõ ràng; phân trang không trùng/sót bản ghi khi có booking mới chen vào; user khác xem booking → 403/404.
- **Commit:** `feat(api): add booking cancellation and cursor-paginated listing`

### T10 — Realtime Socket.IO + Redis adapter [MUST]
- **Mục tiêu:** sơ đồ ghế cập nhật tức thì giữa nhiều client và nhiều instance API.
- **Việc cần làm:** gắn Socket.IO vào `server.js`; Redis adapter (pub/sub client riêng); room `event:{eventId}`; `publisher.js` được gọi từ create/pay/cancel/expire (gửi `seats:update`). Worker process cũng publish được (dùng `@socket.io/redis-emitter` hoặc publish qua cùng adapter).
- **Test bắt buộc:** client A join room, user B tạo booking → A nhận `HELD`; B thanh toán → `SOLD`; hết hạn → `AVAILABLE`; client ở event khác không nhận; (nên có) hai instance io khác cổng dùng chung Redis adapter, client nối instance 1 vẫn nhận sự kiện phát từ instance 2.
- **Commit:** `feat(api): broadcast seat updates via socket.io with redis adapter`

### T11 — Frontend bootstrap + Auth UI [MUST]
- **Mục tiêu:** web chạy, đăng nhập được, gọi API có tự refresh token.
- **Việc cần làm:** Vite React (JavaScript, file `.jsx`) + Tailwind + React Router + TanStack Query; API client (access token giữ trong memory, tự gọi `/auth/refresh` khi gặp 401 rồi retry một lần, `credentials: "include"`); trang Login/Register; `AuthProvider`; route bảo vệ; layout tối giản, dùng được trên mobile.
- **Test bắt buộc (Vitest + Testing Library):** route bảo vệ chuyển hướng khi chưa đăng nhập; client tự refresh khi 401 và chỉ retry một lần (mock fetch).
- **Commit:** `feat(web): bootstrap react app with auth pages and token refresh`

### T12 — Frontend: danh sách sự kiện + sơ đồ ghế realtime [MUST]
- **Việc cần làm:** trang `/events`; trang `/events/:id` hiển thị lưới ghế theo hàng, màu theo trạng thái (AVAILABLE/HELD/SOLD/đang chọn), chọn tối đa 6 ghế, tổng tiền, nút "Giữ chỗ" → `POST /bookings` → chuyển sang `/checkout/:bookingId`; kết nối Socket.IO, cập nhật ghế theo `seats:update` (merge vào cache TanStack Query); xử lý 409 (hiện thông báo, làm mới sơ đồ).
- **Test bắt buộc:** `SeatMap` render đúng trạng thái và không cho chọn ghế HELD/SOLD; nhận `seats:update` thì UI đổi trạng thái (mock socket); chọn quá 6 ghế bị chặn.
- **Commit:** `feat(web): add event list and realtime seat map with hold flow`

### T13 — Frontend: checkout + booking của tôi [MUST]
- **Việc cần làm:** trang `/checkout/:bookingId` có đếm ngược từ `expiresAt` (hook `useCountdown`), nút "Thanh toán" tạo `Idempotency-Key` **một lần cho mỗi lần thử** (giữ bằng `useRef`, gửi lại cùng key khi lỗi mạng), nút "Huỷ", xử lý 410 (hết hạn) quay về sự kiện, 402 (thanh toán lỗi, cho thử lại); trang `/bookings` danh sách + trạng thái.
- **Test bắt buộc:** `useCountdown` đếm đúng và dừng ở 0 (fake timers); retry sau lỗi mạng dùng lại cùng Idempotency-Key; hết hạn thì disable nút thanh toán.
- **Commit:** `feat(web): add checkout with countdown, idempotent payment and my bookings`

### T14 — Load test chứng minh không bán trùng [MUST]
- **Mục tiêu:** bằng chứng định lượng cho CV.
- **Việc cần làm:** `loadtest/contention.js`: tạo sẵn N=500 user (ký JWT trực tiếp bằng `JWT_ACCESS_SECRET` để bỏ qua login chậm), seed event riêng. **Kịch bản A:** 500 request đồng thời vào cùng 1 ghế → kỳ vọng đúng 1 thành công. **Kịch bản B:** 2000 request, mỗi request chọn ngẫu nhiên 1-3 ghế trong 100 ghế → sau khi chạy, kiểm tra bất biến bằng SQL: không ghế nào có > 1 `BookingSeat` active; số ghế bị giữ khớp với tổng booking PENDING+CONFIRMED. Đo throughput, p50/p95/p99 latency. Ghi kết quả vào `docs/LOADTEST.md` (bảng + môi trường máy chạy + cách tái chạy bằng 1 lệnh `npm run loadtest`). Script thoát mã ≠ 0 nếu vi phạm bất biến.
- **Acceptance:** chạy 3 lần liên tiếp đều không vi phạm; ghi số liệu thật, không bịa.
- **Commit:** `test(loadtest): add contention load test proving no double booking`

### T15 — Dockerfile, compose full, CI [MUST]
- **Việc cần làm:** `apps/api/Dockerfile` multi-stage (cài bằng `npm ci`, không cần bước build vì chạy thẳng `node src/server.js`, chạy user non-root, `prisma migrate deploy` khi khởi động qua entrypoint), `apps/web/Dockerfile` (build static + nginx, proxy `/api` và `/socket.io`), mở rộng compose với service `api`, `worker`, `web` (`profiles: ["full"]`, `depends_on: condition: service_healthy`); `.github/workflows/ci.yml`: services postgres + redis, `npm ci`, `npm run check`, build web, build docker image api; chạy thử 2 instance api sau nginx hoặc compose `--scale api=2` để xác nhận realtime vẫn đúng.
- **Acceptance:** `docker compose --profile full up --build` rồi mở `http://localhost:5175` dùng được toàn bộ luồng.
- **Commit:** `build(infra): add multi-stage dockerfiles, full compose profile and ci workflow`

### T16 — Hardening và tài liệu API [NICE]
- **Việc cần làm:** helmet, CORS chặt theo `CORS_ORIGIN`, rate limit cho `POST /bookings` theo user (ví dụ 20/phút) trả 429 + `Retry-After`, giới hạn kích thước body, OpenAPI/Swagger UI (`/docs`) sinh từ schema Zod hoặc viết YAML, log có `requestId`/`userId`.
- **Test bắt buộc:** vượt giới hạn → 429; header bảo mật có mặt; `/docs` trả 200.
- **Commit:** `feat(api): add security headers, booking rate limit and openapi docs`

### T17 — README, kiến trúc, tổng kết phỏng vấn [MUST]
- **Việc cần làm:** `README.md`: giới thiệu 3 dòng, ảnh/GIF demo (người dùng tự chụp, Agent để placeholder rõ ràng), sơ đồ kiến trúc và 2 sequence diagram (đặt ghế, thanh toán) bằng **Mermaid** trong `docs/ARCHITECTURE.md`, cách chạy 1 lệnh, bảng kết quả load test (lấy từ T14), mục "Quyết định thiết kế và đánh đổi", mục "Hạn chế đã biết / hướng mở rộng". Hoàn thiện `docs/NOTES.md`: **trả lời đầy đủ các câu hỏi ở mục 10**, bằng ngôn ngữ dễ hiểu, kèm tham chiếu file/dòng code tương ứng.
- **Commit:** `docs: add readme, architecture diagrams and interview notes`

---

## 9. Definition of Done toàn dự án
- [ ] `docker compose --profile full up --build` chạy được từ máy sạch, README hướng dẫn đúng.
- [ ] `npm run check` xanh, CI xanh trên GitHub.
- [ ] Load test: 0 vi phạm bất biến qua 3 lần chạy; số liệu thật có trong `docs/LOADTEST.md`.
- [ ] Mỗi task có commit riêng theo chuẩn, `git log --oneline` đọc như một câu chuyện.
- [ ] `docs/NOTES.md` trả lời đủ mục 10.
- [ ] Không có secret trong repo (`git log -p | grep -i secret` sạch).

---

## 10. Câu hỏi phỏng vấn phải trả lời được (Agent điền vào `docs/NOTES.md`, T17)

1. Vì sao cần **cả** Redis hold lẫn partial unique index? Bỏ một trong hai thì chuyện gì xảy ra?
2. Redis chết hoặc mất dữ liệu giữa chừng thì hệ thống có bán trùng không? Vì sao?
3. Hai request cùng lúc vào cùng một ghế: mô tả từng bước điều gì xảy ra ở Redis và Postgres.
4. Vì sao dùng Lua script thay vì nhiều lệnh `SET NX` liên tiếp? Điều gì xảy ra khi giữ 2 ghế và chỉ giữ được 1?
5. Vì sao `releaseSeats` phải kiểm tra `bookingId` trước khi xoá key?
6. Partial unique index là gì? Vì sao không dùng unique thường trên `seatId`?
7. Key Redis hết hạn nhưng booking vẫn PENDING trong DB: xử lý thế nào (lazy expiration)? Vì sao vẫn cần job và sweeper?
8. `SELECT ... FOR UPDATE` làm gì? Race giữa thanh toán và hết hạn được xử lý ra sao?
9. Idempotency key giải quyết vấn đề gì? Lưu ở đâu? Client nên sinh khi nào?
10. Refresh token rotation và reuse detection hoạt động thế nào? Vì sao lưu hash?
11. Muốn chạy 3 instance API thì phải đổi gì? (Socket.IO Redis adapter, worker tách riêng, sticky session)
12. Tại sao tiền dùng số nguyên? Tại sao chọn cursor pagination thay vì offset?
13. Với 100.000 ghế và 10.000 request/giây, nút thắt cổ chai ở đâu và sẽ tối ưu thế nào?
