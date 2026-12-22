# BookTickets — Đặc tả hệ thống đặt vé xem phim

> File này hợp nhất đặc tả đặt vé ban đầu và đặc tả rạp phim. Phụ lục A mô tả miền rạp phim và lộ trình cập nhật, được ưu tiên cho các nội dung trùng lặp. Các chỉ dẫn liên quan đến tương tác Git, phân quyền và kiểm tra cần tuân theo yêu cầu hiện hành của người dùng và môi trường.
> Mỗi task = **implement → test → lint → cập nhật PROGRESS.md + docs/NOTES.md → commit**.

---

## 1. Mục tiêu và điểm nhấn cho CV

Bài toán: **nhiều người cùng giành một ghế** — hệ thống tuyệt đối không bán trùng, ghế giữ chỗ tự nhả sau khi hết hạn, thanh toán không bị trừ tiền hai lần.

Ba lớp phòng thủ chính (đây là phần phải hiểu sâu để phỏng vấn):

1. **Redis atomic hold** (Lua script, all-or-nothing, TTL): chặn nhanh, giảm tải cho DB.
2. **Postgres partial unique index** trên `BookingSeat(showtimeId, seatId) WHERE isActive`: lớp bảo vệ cuối cùng, đúng ngay cả khi Redis mất dữ liệu.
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
booktickets/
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
DATABASE_URL=postgresql://ticketrush:ticketrush@127.0.0.1:5434/ticketrush
REDIS_URL=redis://localhost:6381/0
JWT_ACCESS_SECRET=change-me-min-32-chars-change-me-min-32
JWT_ACCESS_TTL=15m
REFRESH_TTL_DAYS=7
HOLD_TTL_SECONDS=300
MAX_SEATS_PER_BOOKING=8
CORS_ORIGIN=http://localhost:5175
```

`.env.test.example`: giống trên nhưng `DATABASE_URL=.../ticketrush_test`, `REDIS_URL=redis://localhost:6381/1`, `HOLD_TTL_SECONDS=2`.

---

## 6. Thiết kế

### 6.1 Data model (Prisma, Agent hoàn thiện relation và index)

```prisma
enum Role           { USER ADMIN }
enum AgeRating      { P K T13 T16 T18 }          // quy ước phân loại phim VN
enum HallFormat     { TWO_D THREE_D IMAX FOUR_DX }
enum SeatType       { STANDARD VIP COUPLE }
enum ShowtimeStatus { SCHEDULED CANCELLED }
enum BookingStatus  { PENDING CONFIRMED CANCELLED EXPIRED }
enum PaymentStatus  { SUCCEEDED FAILED }

model User {
  id String @id @default(uuid()) @db.Uuid
  email String @unique
  passwordHash String
  name String
  displayName String @default("")
  role Role @default(USER)
  createdAt DateTime @default(now())
  bookings Booking[]
  reviews Review[]
}

model City   { id String @id @default(uuid()) @db.Uuid  name String  slug String @unique  cinemas Cinema[] }

model Cinema {
  id String @id @default(uuid()) @db.Uuid
  cityId String @db.Uuid
  name String
  slug String @unique
  address String
  district String
  phone String
  description String
  amenities String[]            // ["Dolby Atmos","Ghế massage","Bãi đậu xe"]
  openingHours String           // "08:00 - 23:30"
  imageUrl String
  latitude Float?  longitude Float?
  halls Hall[]
  @@index([cityId])
}

model Hall {
  id String @id @default(uuid()) @db.Uuid
  cinemaId String @db.Uuid
  name String                   // "Phòng 3"
  format HallFormat
  rowCount Int
  colCount Int
  seats Seat[]
  showtimes Showtime[]
  @@unique([cinemaId, name])
}

model Seat {
  id String @id @default(uuid()) @db.Uuid
  hallId String @db.Uuid
  label String                  // "F7"
  row String
  number Int
  type SeatType @default(STANDARD)
  @@unique([hallId, label])
}

model Movie {
  id String @id @default(uuid()) @db.Uuid
  slug String @unique
  tmdbId Int? @unique           // ID TMDB, dùng khi nhập và cập nhật phim
  title String
  originalTitle String?
  synopsis String
  durationMin Int
  genres String[]
  ageRating AgeRating
  releaseDate DateTime @db.Date
  language String               // ngôn ngữ gốc
  director String
  cast String[]
  posterUrl String
  backdropUrl String
  trailerUrl String?            // chỉ nhận URL YouTube embed; có thể rỗng
  isFeatured Boolean @default(false)
  featuredOrder Int?
  ratingSum Int @default(0)     // tổng sao, trung bình = ratingSum / ratingCount
  ratingCount Int @default(0)
  showtimes Showtime[]
  reviews Review[]
  @@index([releaseDate])
}

model Showtime {
  id String @id @default(uuid()) @db.Uuid
  movieId String @db.Uuid
  hallId String @db.Uuid
  startsAt DateTime
  endsAt DateTime               // startsAt + durationMin + quảng cáo (15 phút)
  audio String                  // "Phụ đề Việt" | "Lồng tiếng" | "Gốc"
  basePrice Int                 // giá ghế STANDARD, VND
  status ShowtimeStatus @default(SCHEDULED)
  @@index([movieId, startsAt])
  @@index([hallId, startsAt])
}

model Booking {
  id String @id @db.Uuid
  userId String @db.Uuid
  showtimeId String @db.Uuid
  status BookingStatus @default(PENDING)
  totalAmount Int
  expiresAt DateTime?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  bookingSeats BookingSeat[]
  payments Payment[]
  review Review?
  @@index([userId, createdAt])
  @@index([status, expiresAt])
}

model Payment {
  id String @id @default(uuid()) @db.Uuid
  bookingId String @db.Uuid
  amount Int
  status PaymentStatus
  idempotencyKey String
  createdAt DateTime @default(now())
  @@unique([bookingId, idempotencyKey])
}

model BookingSeat {
  id String @id @default(uuid()) @db.Uuid
  bookingId String @db.Uuid
  showtimeId String @db.Uuid     // phi chuẩn hoá có chủ ý để tạo partial unique
  seatId String @db.Uuid
  price Int                      // giá đã chụp tại thời điểm đặt
  isActive Boolean @default(true)
  @@index([bookingId])
}

model Review {
  id String @id @default(uuid()) @db.Uuid
  userId String @db.Uuid
  movieId String @db.Uuid
  bookingId String @unique @db.Uuid   // bằng chứng đã mua vé
  rating Int                          // 1..5
  title String?
  content String
  isHidden Boolean @default(false)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@unique([userId, movieId])         // mỗi người 1 review / phim
  @@index([movieId, createdAt])
  @@index([movieId, rating])
}

model MovieDailyStat {            // snapshot lượt xem từ Redis (C04)
  movieId String @db.Uuid
  date DateTime @db.Date
  views Int @default(0)
  @@id([movieId, date])
}
```

SQL thô thêm vào migration:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1) Hai suất chiếu không được chồng giờ trong cùng một phòng (suất đã huỷ thì bỏ qua)
ALTER TABLE "Showtime" ADD CONSTRAINT showtime_no_overlap
  EXCLUDE USING gist ("hallId" WITH =, tsrange("startsAt", "endsAt") WITH &&)
  WHERE ("status" = 'SCHEDULED');

-- 2) Chống bán trùng ghế TRONG CÙNG suất chiếu
CREATE UNIQUE INDEX "booking_seat_active_unique"
  ON "BookingSeat" ("showtimeId", "seatId") WHERE "isActive" = true;

-- 3) Rating hợp lệ
ALTER TABLE "Review" ADD CONSTRAINT review_rating_range CHECK ("rating" BETWEEN 1 AND 5);

-- 4) Tìm kiếm không dấu (hàm immutable bọc unaccent để dùng được trong index)
CREATE OR REPLACE FUNCTION immutable_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$ SELECT public.unaccent('public.unaccent', $1) $$;
CREATE INDEX movie_title_trgm ON "Movie" USING gin (immutable_unaccent(lower("title")) gin_trgm_ops);
```

> Lưu ý: image `postgres:16-alpine` có sẵn các extension trong `contrib`. Nếu `CREATE EXTENSION` lỗi, Agent kiểm tra và đổi sang `postgres:16` (ghi vào NOTES).

---

### 6.2 Trạng thái ghế (tính khi đọc, không lưu cột riêng)
- `SOLD`: có `BookingSeat.isActive` thuộc booking `CONFIRMED`.
- `HELD`: không SOLD và có key Redis `hold:{showtimeId}:{seatId}`.
- `AVAILABLE`: còn lại.

Booking: `PENDING → CONFIRMED` (thanh toán OK) | `PENDING → CANCELLED` (user huỷ) | `PENDING → EXPIRED` (quá hạn). Trạng thái cuối không đổi nữa.

### 6.3 Redis keys

| Key | Giá trị | TTL | Ý nghĩa |
|---|---|---|---|
| `hold:{showtimeId}:{seatId}` | `bookingId` | `HOLD_TTL_SECONDS` | Ghế đang được giữ |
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
1. Validate `seatIds` (1..`MAX_SEATS_PER_BOOKING`, không trùng, thuộc đúng phòng của suất chiếu).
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
| POST | `/api/bookings` | Bearer | `{showtimeId,seatIds[]}` → 201 `{id,status,expiresAt,totalAmount,seats}` |
| GET | `/api/bookings` | Bearer | Booking của tôi (`scope=upcoming|past`, cursor pagination) |
| GET | `/api/bookings/:id` | Bearer | Chi tiết (chỉ chủ sở hữu) |
| POST | `/api/bookings/:id/pay` | Bearer | Header `Idempotency-Key`, body `{simulate?: "success"\|"fail"}` |
| POST | `/api/bookings/:id/cancel` | Bearer | Huỷ booking `PENDING` |

Socket.IO: client emit `showtime:join {showtimeId}` / `showtime:leave`; server emit tới room `showtime:{showtimeId}` sự kiện `seats:update {showtimeId, seatIds, status}`.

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

## 8. Danh sách task ban đầu (lưu trữ)

Các task thay thế và yêu cầu cập nhật nằm trong phụ lục A, mục 9–10.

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


---

# Phụ lục A — Đặc tả rạp phim và giao diện

> Nội dung này được hợp nhất từ đặc tả rạp phim. Các yêu cầu về rạp phim trong phần này được ưu tiên khi đối chiếu với lộ trình sự kiện ban đầu.

---

## 0. Prompt dùng với Agent (lưu trữ)

### Prompt A — chạy MỘT LẦN để tích hợp phần mở rộng (làm trước mọi task khác)

```text
Đọc SPEC.md ở thư mục gốc repo. Phụ lục A được ưu tiên khi mâu thuẫn.
Thực hiện task C00 trong phụ lục A (mục 10): hợp nhất đặc tả rạp phim vào SPEC.md, viết lại PROGRESS.md
theo "Thứ tự task mới" (mục 9; giữ nguyên dấu [x] cho task đã làm xong), cập nhật .env.example, rồi commit.
Chỉ làm C00 rồi dừng, báo cáo ngắn. KHÔNG viết code ứng dụng trong lần này.
```

### Prompt chạy từng task (dùng như cũ, không đổi)
Prompt ở mục 0 của `SPEC.md` vẫn đúng: Agent đọc `SPEC.md` (đã hợp nhất đặc tả rạp phim) và làm task chưa tick đầu tiên trong `PROGRESS.md`. Với task giao diện (C05-C12), Agent bắt buộc chạy vòng "kiểm tra thị giác" ở mục 2.2 của file này.

### Prompt C — chỉnh giao diện khi bạn chưa ưng (dùng bất cứ lúc nào sau C05)

```text
Đọc mục 8 (Thiết kế giao diện) của phụ lục A. Chạy app với dữ liệu seed, dùng Playwright chụp màn hình các trang
Trang chủ, Danh sách phim, Chi tiết phim, Danh sách rạp, Chi tiết rạp, Chọn ghế, Checkout, Vé của tôi ở 3 kích thước
375x812, 768x1024, 1440x900, lưu vào docs/screenshots/. Xem từng ảnh, đối chiếu với mục 8.
Liệt kê tối đa 10 vấn đề thị giác nghiêm trọng nhất (tràn ngang, chữ khó đọc, khoảng cách lộn xộn, ảnh vỡ/nhảy layout,
thiếu trạng thái loading/empty/error, nút quá nhỏ trên mobile, độ tương phản thấp, không nhất quán màu/bo góc/font).
Sửa lần lượt, chụp lại, lặp tối đa 3 vòng cho đến khi hết vấn đề. Không đổi logic nghiệp vụ, không đổi API.
Chạy `npm run check` và `npm run e2e` (nếu đã có), rồi commit riêng: `style(web): polish ui ...`. Báo cáo: trước/sau và còn tồn đọng gì.
```

---

## 1. Mục tiêu và điểm nhấn thêm cho CV

Biến BookTickets thành **web đặt vé xem phim**: nhiều thành phố, nhiều rạp, nhiều phòng chiếu (2D/3D/IMAX/4DX), nhiều suất chiếu mỗi ngày; trang chủ có phim nổi bật, xem nhiều, đang chiếu, sắp chiếu; trang giới thiệu rạp; **chỉ khách đã đặt vé và đã xem xong mới được review**.

Phần lõi chống đặt trùng của `SPEC.md` giữ nguyên (Redis Lua hold + partial unique index + `FOR UPDATE` + idempotency). Điểm kỹ thuật mới để nói khi phỏng vấn:

1. **Postgres exclusion constraint** (`btree_gist` + `tsrange`): CSDL tự chặn hai suất chiếu chồng giờ trong cùng một phòng, không phụ thuộc code.
2. **Ghế vật lý dùng chung nhiều suất**: khoá chống trùng phải là `(showtimeId, seatId)`, không phải `seatId`.
3. **Xếp hạng "xem nhiều"** bằng Redis (đếm view có chống đếm lặp, `SET NX EX`) kết hợp số vé bán thật từ Postgres, cache 60 giây.
4. **Tìm kiếm tiếng Việt không dấu** (`unaccent` + `pg_trgm`): gõ "than chet" ra "Thần Chết".
5. **Múi giờ**: lưu UTC, lọc ngày theo `Asia/Ho_Chi_Minh`; test ranh giới 23:30.
6. **Review có điều kiện** (đã mua vé, suất đã kết thúc, mỗi người một review/phim), rating tổng hợp cập nhật nguyên tử.
7. **Kiểm thử E2E bằng Playwright + axe** cho luồng đặt vé hoàn chỉnh và ảnh chụp màn hình cho README.

---

## 2. Quy tắc bổ sung cho Agent

### 2.1 Chung
- Vẫn JavaScript ESM (import có đuôi `.js`, frontend `.jsx`), Zod ở mọi ranh giới, JSDoc cho hàm public.
- Thư viện **được thêm** (ngoài danh sách `SPEC.md` mục 3): web: `lucide-react`, `clsx`, `embla-carousel-react`, `qrcode.react`; dev: `@playwright/test`, `@axe-core/playwright`, `@testing-library/user-event`. Không thêm UI kit nặng (MUI, Ant, Chakra). Ngày giờ dùng `Intl.DateTimeFormat` với `timeZone: "Asia/Ho_Chi_Minh"`, không thêm thư viện ngày.
- **Dữ liệu seed hoàn toàn hư cấu**: tên phim, đạo diễn, diễn viên, rạp đều bịa. Poster/backdrop cho dữ liệu seed sinh bằng script `scripts/generate-posters.js` (SVG gradient + tiêu đề + thể loại, lưu ở `apps/web/public/seed/`). Phim thật có thể nhập qua TMDB theo cấu hình và điều khoản của dịch vụ, kèm ghi nguồn.
- Tiền là số nguyên VND, làm tròn bội số 1000. Thời gian lưu UTC, hiển thị `Asia/Ho_Chi_Minh`.
- Thông báo, nhãn, nội dung seed, lỗi hiển thị cho người dùng cuối: **tiếng Việt có dấu**. Mã lỗi API vẫn là mã tiếng Anh như `SPEC.md`.

### 2.2 Vòng kiểm tra thị giác (BẮT BUỘC cho task C05-C12)
Sau khi test xanh, Agent phải:
1. Chạy `npm run infra:up`, seed, `npm run dev:api` và `npm run dev:web`.
2. Chạy `npm run shots` (Playwright chụp các trang liên quan ở 375x812, 768x1024, 1440x900 vào `docs/screenshots/<trang>-<viewport>.png`).
3. **Xem từng ảnh** (đọc file ảnh) và đối chiếu mục 8. Nếu môi trường không xem được ảnh, dựa vào kiểm tra tự động ở bước 4 và ghi rõ trong NOTES là chưa kiểm tra bằng mắt.
4. Kiểm tra tự động (đưa vào e2e/test): không tràn ngang (`document.documentElement.scrollWidth <= window.innerWidth`), không lỗi console, ảnh có `width/height` hoặc `aspect-ratio` (không nhảy layout), axe không có vi phạm `serious`/`critical`.
5. Sửa lỗi thị giác rồi chụp lại, tối đa 3 vòng. Ghi trong NOTES: đã sửa gì, còn tồn đọng gì.
6. Commit ảnh chụp chỉ khi nằm trong `docs/screenshots/` và nhỏ (< 400KB/ảnh, dùng viewport 1440 cho README).

### 2.3 Ánh xạ khi áp dụng task cũ
Khi làm các task `T05`-`T10`, `T14`, `T15`, `T17` của `SPEC.md`, áp dụng bảng ánh xạ ở mục 3 và các **bổ sung test** ở mục 10.9.

---

## 3. Ánh xạ từ SPEC.md sang miền nghiệp vụ rạp phim

| `SPEC.md` (sự kiện chung) | Bản rạp phim |
|---|---|
| `Event` | `Showtime` (suất chiếu: một phim, một phòng, một giờ bắt đầu) |
| `eventId` ở mọi nơi | `showtimeId` (Booking, Redis, Socket.IO, API, route web) |
| `Seat` thuộc event | `Seat` thuộc **`Hall`** (ghế vật lý, dùng chung cho mọi suất của phòng đó) |
| Partial unique `BookingSeat(seatId) WHERE isActive` | `BookingSeat(showtimeId, seatId) WHERE isActive` |
| Redis `hold:{eventId}:{seatId}` | `hold:{showtimeId}:{seatId}` (Lua script giữ nguyên) |
| Socket room `event:{eventId}`, `event:join` | room `showtime:{showtimeId}`, `showtime:join` / `showtime:leave`; payload `seats:update {showtimeId, seatIds, status}` |
| `Seat.price` | Giá tính theo công thức mục 5.1 và **chụp lại** vào `BookingSeat.price` |
| `GET /api/events*` | Thay bằng catalog API mục 7 |
| `MAX_SEATS_PER_BOOKING=6` | `8` |
| Trang web `/events`, `/events/:id` | `/movies`, `/movies/:slug`, `/showtimes/:id` |
| T02, T04, T11, T12, T13 | Được thay bằng C01, C02, C05, C10, C11 (+ C06-C09 mới) |

Nếu repo **đã có code** theo mô hình `Event/Seat` (task T02+ đã xong): C01 là **migration mới** (đổi tên/tách bảng, chuyển dữ liệu seed, giữ nguyên các migration cũ, cập nhật test cũ theo ánh xạ), tuyệt đối không sửa file migration đã commit.

---

## 4. Data model

Mô hình dữ liệu rạp phim và các ràng buộc nằm tại mục 6.1 của tài liệu này.

---

## 5. Quy tắc nghiệp vụ

### 5.1 Giá vé (hàm thuần `seatPrice(basePrice, seatType)`, có unit test)
- `STANDARD`: `basePrice`.
- `VIP`: `basePrice + 30000`.
- `COUPLE`: `basePrice * 2` (một ghế đôi chiếm 2 cột, tính là 1 ghế khi giới hạn số lượng).
- Kết quả làm tròn xuống bội số 1000. `Booking.totalAmount = Σ BookingSeat.price`.

### 5.2 Trạng thái phim (tính khi đọc, không lưu cột)
- **Đang chiếu (`now_showing`)** là phim có ít nhất một suất `SCHEDULED` với `startsAt >= bây giờ`. Nếu lọc theo `city`, suất đó phải thuộc một rạp trong thành phố được chọn.
- **Sắp chiếu (`coming_soon`)** là phim không có suất `SCHEDULED` với `startsAt >= bây giờ` tại bất kỳ thành phố nào. Phim chưa từng có suất, phim đã hết suất và phim chỉ còn suất bị hủy đều thuộc nhóm này.
- `releaseDate` vẫn dùng để hiển thị và sắp xếp. Phân loại dựa trên lịch chiếu thực tế.
- **Nổi bật**: `isFeatured = true`, sắp theo `featuredOrder`, tối đa 5 phim, chỉ lấy phim đang chiếu hoặc sắp chiếu.

### 5.3 Đặt vé (bổ sung cho `SPEC.md` mục 6.5)
- Suất phải `SCHEDULED`. Đóng bán vé trước giờ chiếu `BOOKING_CLOSE_MINUTES` (mặc định 15): sau đó trả `409 BOOKING_CLOSED`.
- Mọi `seatIds` phải thuộc `showtime.hallId`, sai → `400 SEAT_NOT_IN_HALL`.
- Cùng một ghế vật lý ở **hai suất khác nhau** phải đặt được độc lập (test bắt buộc).
- Giá chụp vào `BookingSeat.price` lúc tạo booking, thay đổi `basePrice` sau đó không ảnh hưởng booking cũ.
- `availableSeats` trong danh sách lịch chiếu = tổng ghế phòng trừ số `BookingSeat` active của suất (gần đúng, không tính hold Redis; ghi rõ trong NOTES).

### 5.4 Review
- Điều kiện: user có booking `CONFIRMED` cho **một suất của phim đó đã kết thúc** (`endsAt < now`). Server tự tìm booking đủ điều kiện (client **không** gửi `bookingId`), ưu tiên suất kết thúc gần nhất.
- Không đủ điều kiện → `403 NOT_ELIGIBLE_TO_REVIEW`. Đã review phim này → `409 ALREADY_REVIEWED`.
- Nội dung 10-2000 ký tự, `title` ≤ 100, rating 1-5; loại ký tự điều khiển; rate limit 5 review/giờ/user. React tự escape khi hiển thị (không dùng `dangerouslySetInnerHTML`).
- Tạo/sửa/xoá review cập nhật `Movie.ratingSum/ratingCount` **trong cùng transaction** bằng `increment`/`decrement` (không đọc rồi ghi lại).
- Hiển thị: tên rút gọn ("Nguyễn V."), nhãn **"Đã xem tại {tên rạp}"**, không lộ email.
- Review `isHidden` không tính vào thống kê hiển thị công khai (admin ẩn; ở bản không có admin thì chỉ có cờ trong DB).

### 5.5 Lượt xem và "xem nhiều"
- Mỗi lần mở trang chi tiết phim, API tăng view **một lần/phiên 30 phút** cho mỗi người xem (`viewerKey = userId` hoặc `hash(ip)`).
- Điểm xu hướng 7 ngày: `trendingScore = views7d + 5 * ticketsSold7d`. `ticketsSold7d` = số `BookingSeat` thuộc booking `CONFIRMED` tạo trong 7 ngày, nhóm theo phim, **một truy vấn**.
- Kết quả cache Redis `TRENDING_CACHE_SECONDS` (60s). Phim không có dữ liệu xếp cuối theo `releaseDate` mới nhất.

---

## 6. Redis keys bổ sung

| Key | Giá trị | TTL | Ý nghĩa |
|---|---|---|---|
| `hold:{showtimeId}:{seatId}` | `bookingId` | `HOLD_TTL_SECONDS` | Giữ chỗ (đổi tên từ `eventId`) |
| `mv:views:{movieId}:{YYYYMMDD}` | số nguyên (INCR) | 9 ngày | Lượt xem theo ngày |
| `mv:seen:{movieId}:{viewerKey}` | `1` (`SET NX EX`) | `VIEW_DEDUPE_SECONDS` (1800) | Chống đếm lặp |
| `cache:movies:trending` | JSON | `TRENDING_CACHE_SECONDS` | Cache xếp hạng |
| `cache:home:{citySlug}` | JSON | 60s | Cache dữ liệu trang chủ (nếu cần) |

Biến môi trường thêm: `BOOKING_CLOSE_MINUTES=15`, `MAX_SEATS_PER_BOOKING=8`, `VIEW_DEDUPE_SECONDS=1800`, `TRENDING_CACHE_SECONDS=60`, `APP_TIMEZONE=Asia/Ho_Chi_Minh`.

---

## 7. API bổ sung / thay thế

| Method | Path | Auth | Mô tả |
|---|---|---|---|
| GET | `/api/cities` | - | Danh sách thành phố |
| GET | `/api/cinemas?city=<slug>` | - | Danh sách rạp (kèm số phòng, định dạng có) |
| GET | `/api/cinemas/:slug` | - | Chi tiết rạp: thông tin, phòng (tên, format, số ghế), **suất chiếu hôm nay nhóm theo phim** (`?date=`) |
| GET | `/api/movies` | - | `?status=now_showing\|coming_soon&genre=&q=&sort=popular\|rating\|newest&city=&cursor=&limit=` (cursor pagination) |
| GET | `/api/movies/featured` | - | Phim nổi bật (carousel trang chủ) |
| GET | `/api/movies/trending` | - | Top xem nhiều 7 ngày, `?limit=10` |
| GET | `/api/movies/:slug` | opt | Chi tiết phim + `ratingAvg`, `ratingCount`; **tăng view** (mục 5.5) |
| GET | `/api/movies/:slug/showtimes` | - | `?date=YYYY-MM-DD&city=<slug>` → nhóm theo rạp → theo (format, audio) → danh sách giờ |
| GET | `/api/movies/:slug/reviews` | - | `?sort=newest\|highest&cursor=` + `summary {avg,count,distribution{1..5}}` |
| POST | `/api/movies/:slug/reviews` | Bearer | `{rating,title?,content}` (mục 5.4) |
| PATCH / DELETE | `/api/movies/:slug/reviews/me` | Bearer | Sửa / xoá review của mình |
| GET | `/api/movies/:slug/reviews/eligibility` | Bearer | `{eligible, reason?, alreadyReviewed}` để UI hiện nút |
| GET | `/api/reviews/featured` | - | 6 review mới nhất rating ≥ 4 (trang chủ "Khách nói gì") |
| GET | `/api/showtimes/:id` | - | Suất chiếu + phim + rạp + phòng + bảng giá theo loại ghế |
| GET | `/api/showtimes/:id/seats` | - | `[{id,label,row,number,type,price,status}]` (logic MGET như T04) |
| POST | `/api/bookings` | Bearer | `{showtimeId, seatIds[]}` |
| GET | `/api/bookings` | Bearer | Thêm `?scope=upcoming\|past` và trường `reviewable` |
| DELETE | `/api/admin/movies/:id` | Bearer, ADMIN | Xóa phim theo điều kiện C13, trả 204 khi thành công |

Mã lỗi thêm: `BOOKING_CLOSED 409`, `SEAT_NOT_IN_HALL 400`, `NOT_ELIGIBLE_TO_REVIEW 403`, `ALREADY_REVIEWED 409`.

Định dạng `/api/movies/:slug/showtimes`:
```json
[{
  "cinema": { "id": "...", "name": "...", "slug": "...", "address": "..." },
  "groups": [{
    "format": "IMAX", "audio": "Phụ đề Việt",
    "times": [{ "showtimeId": "...", "startsAt": "2026-12-18T12:30:00Z", "basePrice": 120000, "availableSeats": 87, "totalSeats": 150, "bookable": true }]
  }]
}]
```
`date` được hiểu theo `Asia/Ho_Chi_Minh`: khoảng `[date 00:00+07:00, date+1 00:00+07:00)`. Suất đã qua giờ đóng bán có `bookable:false`.

---

## 8. Thiết kế giao diện

### 8.1 Định hướng
Phong cách **"rạp tối"**: nền gần đen, poster là nhân vật chính, một màu nhấn vàng hổ phách cho hành động chính, đỏ chỉ cho cảnh báo/huy hiệu. Gọn, sang, không rối. Không dùng template mặc định, không gradient tím-xanh chung chung.

### 8.2 Design tokens (khai báo một nơi trong `tailwind.config.js` + biến CSS)
| Token | Giá trị gợi ý |
|---|---|
| `--bg` | `#0B0D12` |
| `--surface` / `--surface-2` | `#131722` / `#1B2030` |
| `--border` | `#262C3F` |
| `--text` / `--muted` | `#F3F4F8` / `#9AA3B8` (đạt tương phản AA trên `--bg`) |
| `--accent` (nút chính, ghế đang chọn) | `#F5B301`, chữ trên nút màu `#1A1300` |
| `--danger` (huy hiệu hot, lỗi) | `#E5484D` |
| `--success` | `#30A46C` |
| Bo góc | thẻ 16px, nút/ô nhập 12px, chip 999px |
| Khoảng cách | thang 4/8/12/16/24/32/48/64 |
| Font | **Be Vietnam Pro** (Google Fonts, hỗ trợ tiếng Việt tốt) trọng số 400/500/700/800; `font-display: swap` |
| Chuyển động | 150-250ms ease-out; tôn trọng `prefers-reduced-motion` |
| Container | tối đa 1200px, lề 16px mobile, 24px desktop |
| Tỉ lệ ảnh | poster 2:3, backdrop 16:9, ảnh rạp 16:9 (luôn đặt `aspect-ratio`) |

Màu ghế: Trống (viền `--border`, nền `--surface-2`), Đang chọn (nền `--accent`), Đang giữ (xám, gạch chéo nhẹ), Đã bán (tối, dấu X), VIP (viền vàng), Đôi (rộng gấp đôi). **Không chỉ dùng màu** để phân biệt: kèm hình (X, gạch, viền) và `aria-label`.

### 8.3 Thành phần dùng chung (`apps/web/src/components/ui`)
`Button` (primary/secondary/ghost, trạng thái loading), `Badge` (độ tuổi P/K/T13/T16/T18, 2D/3D/IMAX/4DX), `Chip`, `Modal` (focus trap, đóng bằng Esc), `Tabs`, `Toast`, `Skeleton` (poster, hàng, thẻ), `EmptyState`, `ErrorState` (nút "Thử lại"), `RatingStars` (hiển thị + nhập, bàn phím được), `RatingBars` (phân bố 1-5 sao), `Spinner`, `Avatar` (chữ cái đầu).
Thành phần nghiệp vụ: `Navbar`, `Footer`, `CitySelect`, `SearchBox` (debounce 300ms, gợi ý, điều hướng bàn phím), `HeroCarousel` (embla, tự chạy 6s, dừng khi hover/focus, có dấu chấm và nút), `MovieCard`, `MovieRow` (cuộn ngang snap + nút trái/phải), `RankedList` (số xếp hạng to kiểu Top 10), `ShowtimeButton`, `CinemaCard`, `ReviewCard`, `SeatMap`, `BookingSummaryBar` (dính đáy trên mobile), `Countdown`, `TicketCard` (có QR).

### 8.4 Sơ đồ bố cục (rút gọn)

```
TRANG CHỦ                                   CHI TIẾT PHIM
┌──────────────────────────────────┐        ┌──────────────────────────────────┐
│ Logo  [TP.HCM v] [Tìm phim...] 👤│        │ (backdrop mờ + gradient tối)     │
├──────────────────────────────────┤        │ ┌────┐ Tiêu đề  [T16] 2h18  ★4.6 │
│  HERO CAROUSEL (phim nổi bật)    │        │ │post│ Thể loại · Khởi chiếu       │
│  tiêu đề · [Đặt vé] [Trailer]    │        │ │ er │ [Đặt vé ngay] [Trailer]     │
├──────────────────────────────────┤        │ └────┘ Đạo diễn · Diễn viên        │
│ Đang chiếu            Xem tất cả→│        ├──────────────────────────────────┤
│ [card][card][card][card] ──►     │        │ Nội dung phim                    │
│ Top xem nhiều tuần này           │        ├──────────────────────────────────┤
│ 1 [card] 2 [card] 3 [card] ...   │        │ LỊCH CHIẾU  [T6 18/12][T7][CN].. │
│ Sắp chiếu  [card]... ──►         │        │ Rạp A (địa chỉ)                  │
│ Rạp của chúng tôi [cinema cards] │        │   IMAX · Phụ đề  [10:30][13:00]  │
│ Khách nói gì [review cards] ──►  │        │ Rạp B ...                        │
│ Footer                           │        ├──────────────────────────────────┤
└──────────────────────────────────┘        │ ĐÁNH GIÁ  4.6 ★ ▇▇▇▇ phân bố     │
                                            │ [Viết đánh giá] (nếu đủ điều kiện)│
CHỌN GHẾ                                    │ ReviewCard · "Đã xem tại Rạp A"   │
┌──────────────────────────────────┐        └──────────────────────────────────┘
│ Phim · Rạp · Phòng · 19:30 T6    │
│        ▁▁▁▁ MÀN HÌNH ▁▁▁▁ (cong) │   Mobile: SeatMap cuộn/zoom ngang, thanh
│ A [ ][ ][ ][ ]   [ ][ ][ ][ ]    │   tổng tiền dính đáy: "A5, A6 · 180.000đ [Giữ chỗ]"
│ ...  chú thích: trống/chọn/giữ.. │
└──────────────────────────────────┘
```

### 8.5 Yêu cầu chất lượng giao diện
- **Responsive** 375 / 768 / 1280+: không tràn ngang, nút bấm ≥ 44px trên mobile, SeatMap dùng được trên màn hình nhỏ (cuộn ngang, không vỡ).
- **Mọi màn hình có đủ 4 trạng thái**: loading (skeleton đúng hình dạng), empty (có lời nhắn và lối đi tiếp), error (có "Thử lại"), success.
- **Ảnh**: `loading="lazy"` (trừ hero), `aspect-ratio` cố định, `alt` mô tả, ảnh lỗi có nền dự phòng.
- **Truy cập**: HTML ngữ nghĩa (`header/nav/main/footer`), một `h1` mỗi trang, focus ring rõ, điều hướng bàn phím toàn bộ (carousel, modal, SeatMap dùng phím mũi tên + Space/Enter), `aria-live` cho đếm ngược và cập nhật ghế realtime.
- **Hiệu năng**: code-split theo route (`React.lazy`), danh sách dài không render quá 60 thẻ một lần ("Tải thêm"), không có layout shift khi ảnh tải.
- **Văn bản**: tiếng Việt có dấu, định dạng tiền `120.000 ₫`, giờ `19:30`, ngày `Thứ Sáu, 18/12`.
- Mục tiêu đo (ghi số thật vào `docs/UI_QA.md`, không bịa): Lighthouse Accessibility ≥ 95, Performance ≥ 80 (mobile) cho Trang chủ và Chi tiết phim.

### 8.6 Routes web
`/` · `/movies` (`?status=now_showing|coming_soon&genre=&q=&sort=`) · `/movies/:slug` · `/cinemas` · `/cinemas/:slug` · `/showtimes/:id` (chọn ghế) · `/checkout/:bookingId` · `/tickets` (vé của tôi, tab Sắp tới / Đã xem) · `/tickets/:bookingId` · `/login` · `/register` · `*` (404). Thành phố đang chọn lưu `localStorage` (bọc try/catch) và mặc định `ho-chi-minh`.

---

## 9. Thứ tự task mới (chép vào PROGRESS.md ở C00; giữ `[x]` cho task đã xong)

```markdown
- [ ] T00 Bootstrap monorepo [MUST]
- [ ] T01 Docker infra + API skeleton [MUST]
- [ ] C01 Schema rạp phim + exclusion constraint + seed (thay T02) [MUST]
- [ ] T03 Auth [MUST]
- [ ] C02 Catalog API: phim, rạp, lịch chiếu, ghế theo suất (thay T04) [MUST]
- [ ] T05 Seat hold service bằng Redis Lua [MUST]
- [ ] T06 Tạo booking cho suất chiếu [MUST]
- [ ] T07 Hết hạn giữ chỗ (BullMQ) [MUST]
- [ ] T08 Thanh toán idempotent [MUST]
- [ ] T09 Huỷ booking và vé của tôi [MUST]
- [ ] T10 Realtime Socket.IO + Redis adapter [MUST]
- [ ] C03 Review có điều kiện [MUST]
- [ ] C04 Lượt xem, xu hướng, phim nổi bật [MUST]
- [ ] T14 Load test chứng minh không bán trùng [MUST]
- [ ] C05 Design system + app shell + Auth UI (thay T11) [MUST]
- [ ] C06 Trang chủ [MUST]
- [ ] C07 Danh sách phim: Đang chiếu / Sắp chiếu + tìm kiếm [MUST]
- [ ] C08 Chi tiết phim + lịch chiếu + đánh giá [MUST]
- [ ] C09 Giới thiệu rạp: danh sách + chi tiết [MUST]
- [ ] C10 Chọn ghế + checkout (thay T12, T13) [MUST]
- [ ] C11 Vé của tôi + viết đánh giá [MUST]
- [ ] C12 E2E Playwright + axe + ảnh chụp màn hình [MUST]
- [ ] T15 Dockerfile, compose full, CI [MUST]
- [ ] T16 Hardening và tài liệu API [NICE]
- [ ] C13 Admin tối giản [NICE]
- [ ] T17 README, kiến trúc, tổng kết phỏng vấn [MUST]
```

**Nếu thiếu thời gian**, cắt theo thứ tự: bỏ C13, T16, phần "Quick booking bar" của C06, phần Lighthouse của C12, bản C09 làm đơn giản (danh sách + chi tiết tĩnh). Không cắt C01, C02, T05-T10, C03, C05-C08, C10, C11, T14.

---

## 10. Danh sách task

### C00 — Tích hợp phần mở rộng [MUST]
- **Việc cần làm:** hợp nhất đặc tả rạp phim vào `SPEC.md`; viết lại danh sách task trong `PROGRESS.md` theo mục 9 (task đã có dấu `[x]` giữ nguyên; thêm mục `## Backlog` giữ nội dung cũ); thêm biến môi trường mục 6 vào `.env.example`/`.env.test.example` (không sửa code); nếu repo đã có code theo `Event/Seat`, ghi vào `PROGRESS.md` mục `## Ghi chú` rằng C01 là migration (mục 3).
- **Acceptance:** `git diff --stat` chỉ chạm `SPEC.md`, `PROGRESS.md`, các file `.env*.example`.
- **Commit:** `docs: extend spec for cinema booking domain and reorder tasks`

### C01 — Schema rạp phim + seed (thay T02) [MUST]
- **Mục tiêu:** CSDL đúng mục 4, có ràng buộc chống chồng suất và chống bán trùng theo suất, có dữ liệu mẫu phong phú.
- **Việc cần làm:** hoàn thiện schema và SQL thô mục 4; `scripts/generate-posters.js` sinh SVG poster/backdrop cho phim và ảnh rạp vào `apps/web/public/seed/`; `seed.js` **idempotent** (upsert theo `slug`/khoá tự nhiên): 2 thành phố (Hà Nội, TP.HCM), 4 rạp (mỗi thành phố 2), mỗi rạp 2-4 phòng (kết hợp 2D/3D/IMAX/4DX; sơ đồ 8-12 hàng x 10-16 cột, 2 hàng cuối là VIP, hàng cuối có ghế đôi), **12 phim hư cấu** (6 có suất sắp tới, 4 chưa có suất, 2 đã hết suất; 3 phim `isFeatured`), thể loại và độ tuổi đa dạng; **suất chiếu** sinh theo ngày hiện tại: từ 3 ngày trước đến 7 ngày sau, mỗi phòng 4-6 suất/ngày không chồng giờ (giờ từ 09:00 đến 23:00, nghỉ 20 phút giữa suất); 5 user mẫu (1 `ADMIN`); các booking `CONFIRMED` quá khứ + ~30 review tiếng Việt đa dạng điểm (để trang review không trống và "Đã xem tại" hoạt động); lệnh `seed --refresh-showtimes` sinh lại suất theo ngày hôm nay. Hàm thuần `seatPrice()` (mục 5.1).
- **Acceptance:** `npm run db:migrate && npm run db:seed` chạy được 2 lần liên tiếp không lỗi/nhân đôi; `npm run db:seed -- --refresh-showtimes` hoạt động.
- **Test bắt buộc:** hai suất chồng giờ cùng phòng → lỗi exclusion; hai suất liền kề (kết thúc đúng lúc suất sau bắt đầu) và cùng giờ khác phòng → được phép; suất `CANCELLED` không chặn suất mới cùng giờ; hai `BookingSeat` active cùng `(showtimeId, seatId)` → lỗi unique; **cùng `seatId` ở hai `showtimeId` khác nhau → được phép**; `rating = 0` và `6` bị `CHECK` chặn; `seatPrice()` đúng cho 3 loại ghế và làm tròn; seed idempotent; mọi phòng có số ghế = `rowCount x colCount` (trừ ghế đôi nếu chiếm 2 cột, ghi rõ quy ước).
- **Commit:** `feat(db): add cinema domain schema, overlap exclusion constraint and rich seed data`

### C02 — Catalog API (thay T04) [MUST]
- **Việc cần làm:** các endpoint đọc ở mục 7: cities, cinemas (list/detail), movies (list/featured/detail), `movies/:slug/showtimes`, `showtimes/:id`, `showtimes/:id/seats`. Trạng thái ghế: SOLD từ DB, HELD bằng **một** `MGET` các key `hold:{showtimeId}:*`. Lọc `status` theo mục 5.2; tìm kiếm `q` không dấu bằng `immutable_unaccent(lower(title)) ILIKE` + `pg_trgm`; sắp xếp `popular|rating|newest`; cursor pagination ổn định. Cache-aside Redis 60 giây cho danh sách phim (key gồm tham số), huỷ cache khi seed refresh.
- **Test bắt buộc:** `now_showing` có suất hợp lệ theo phạm vi thành phố; `coming_soon` không có suất hợp lệ ở bất kỳ thành phố nào, kể cả phim đã hết suất; `GET /movies/:slug` vẫn trả 200 cho phim đã hết suất; lọc theo `genre` và `city` đúng; tìm `than chet` ra phim "Thần Chết..."; tìm `q` rỗng/ký tự đặc biệt không gây lỗi SQL; `showtimes?date=` **ranh giới múi giờ** (suất 23:30 giờ VN thuộc đúng ngày VN, suất 00:10 thuộc ngày hôm sau) ; nhóm đúng theo rạp → (format, audio) → giờ, sắp xếp tăng dần; suất đã qua giờ đóng bán có `bookable:false`; `availableSeats` đúng và **số truy vấn DB không phụ thuộc số suất/rạp (không N+1)**; ghế có key hold → `HELD`, đã mua → `SOLD`; giá ghế trong `/seats` khớp `seatPrice()`; slug/suất không tồn tại → 404 đúng định dạng; phân trang không trùng/sót.
- **Commit:** `feat(api): add movie, cinema and showtime catalog endpoints with accent-insensitive search`

### Bổ sung bắt buộc khi làm T05-T10 (xem 10.9)

### C03 — Review có điều kiện [MUST]
- **Việc cần làm:** các endpoint review mục 7, quy tắc mục 5.4; `eligibility`; cập nhật `ratingSum/ratingCount` trong transaction; `reviews/featured`; `summary.distribution`; rate limit 5/giờ/user; rút gọn tên hiển thị; thêm trường `watchedAt: { cinemaName }` từ suất đủ điều kiện.
- **Test bắt buộc:** user chưa đặt vé → 403; có booking `PENDING`/`CANCELLED`/`EXPIRED` → 403; booking `CONFIRMED` nhưng suất **chưa kết thúc** → 403; đủ điều kiện → 201 và `ratingCount/ratingSum` tăng đúng; review lần 2 cùng phim → 409; **20 request tạo review song song của cùng user → đúng 1 thành công, thống kê không lệch**; sửa review đổi `ratingSum` đúng chênh lệch; xoá review trừ đúng; `rating` ngoài 1-5, nội dung ngắn/dài quá → 400; sort `highest/newest` và phân trang đúng; review `isHidden` không xuất hiện và không tính vào `summary`; response không chứa email/`passwordHash`; quá giới hạn → 429.
- **Commit:** `feat(api): add gated movie reviews with atomic rating aggregation`

### C04 — Lượt xem, xu hướng, phim nổi bật [MUST]
- **Việc cần làm:** đếm view theo mục 5.5 (pipeline `SET NX EX` + `INCR` + `EXPIRE` ngày); `GET /movies/trending` theo công thức, cache `TRENDING_CACHE_SECONDS`; `GET /movies/featured` theo mục 5.2; job BullMQ lặp mỗi 10 phút đồng bộ `mv:views:*` hôm nay vào `MovieDailyStat` (upsert, idempotent); Redis lỗi → bỏ qua đếm view, không làm hỏng trang chi tiết (fail-open).
- **Test bắt buộc:** cùng user mở chi tiết 5 lần trong phiên → view tăng đúng 1; hai user khác nhau → 2; sau khi hết `VIEW_DEDUPE_SECONDS` (đặt = 1-2 giây trong test) đếm lại; `trendingScore` đúng với dữ liệu dựng sẵn (phim ít view nhiều vé có thể vượt phim nhiều view ít vé); trending cache: lần 2 không truy vấn DB (đếm query), hết TTL thì tính lại; featured chỉ gồm phim đang/sắp chiếu, tối đa 5, đúng thứ tự `featuredOrder`; job sync chạy 2 lần liên tiếp không nhân đôi số liệu; **Redis down → `GET /movies/:slug` vẫn 200**.
- **Commit:** `feat(api): add deduplicated view counting, trending ranking and featured movies`

### T14 — Load test (chạy sau C04) [MUST]
Áp dụng mục 10.9 (kịch bản thêm: cùng ghế ở hai suất khác nhau, 500 request mỗi suất).

### C05 — Design system + app shell + Auth UI (thay T11) [MUST]
- **Việc cần làm:** Vite React + Tailwind; token mục 8.2; font Be Vietnam Pro; thành phần `ui/*` mục 8.3; `Navbar` (logo, `CitySelect`, `SearchBox`, menu người dùng), `Footer`, layout, 404; API client (token trong memory, tự refresh khi 401, retry một lần, `credentials: "include"`); trang Login/Register; route bảo vệ; TanStack Query với mặc định hợp lý (`staleTime`, retry 1); trang `/__ui` (chỉ dev) hiển thị tất cả thành phần để kiểm tra bằng mắt.
- **Test bắt buộc (Vitest + Testing Library):** `RatingStars` chọn bằng chuột và bàn phím; `Modal` đóng bằng Esc và trả focus; `CitySelect` lưu/đọc `localStorage` an toàn khi storage ném lỗi; route bảo vệ chuyển hướng; client refresh khi 401 và chỉ retry một lần; `SearchBox` debounce (fake timers).
- **Kiểm tra thị giác:** mục 2.2 cho `/__ui`, Login, Register ở 3 viewport.
- **Commit:** `feat(web): add cinema design system, app shell and auth pages`

### C06 — Trang chủ [MUST]
- **Việc cần làm:** `HeroCarousel` (từ `/movies/featured`), hàng **Đang chiếu**, **Top xem nhiều tuần này** (`RankedList` từ `/movies/trending`), hàng **Sắp chiếu**, mục **Rạp của chúng tôi** (4 `CinemaCard`), mục **Khách nói gì** (`/reviews/featured`); mọi hàng có skeleton/empty/error riêng (một khối lỗi không làm hỏng cả trang); lọc theo thành phố đang chọn; (NICE) "Đặt vé nhanh": chọn phim → rạp → ngày → suất → chuyển tới `/showtimes/:id`.
- **Test bắt buộc:** từng khối render đúng dữ liệu mẫu và hiển thị skeleton khi đang tải; một API lỗi chỉ làm khối đó hiển thị `ErrorState` có nút "Thử lại"; `RankedList` đánh số 1..N đúng thứ tự; carousel dừng khi hover và điều khiển được bằng bàn phím.
- **Kiểm tra thị giác:** mục 2.2 cho Trang chủ.
- **Commit:** `feat(web): add home page with featured carousel, trending, now showing and coming soon`

### C07 — Danh sách phim + tìm kiếm [MUST]
- **Việc cần làm:** `/movies` với tab **Đang chiếu / Sắp chiếu** (đồng bộ vào URL `?status=`), lọc thể loại, sắp xếp (phổ biến, đánh giá cao, mới nhất), ô tìm không dấu, lưới thẻ phim responsive, "Tải thêm" (cursor), khôi phục vị trí khi quay lại; trang kết quả rỗng có gợi ý.
- **Test bắt buộc:** đổi tab/lọc cập nhật URL và gọi đúng tham số API; tải thêm nối đúng dữ liệu, không trùng thẻ; trạng thái rỗng; dùng nút Back trình duyệt khôi phục bộ lọc.
- **Kiểm tra thị giác:** mục 2.2.
- **Commit:** `feat(web): add movie listing with tabs, filters, sorting and search`

### C08 — Chi tiết phim + lịch chiếu + đánh giá [MUST]
- **Việc cần làm:** `/movies/:slug`: hero backdrop, thông tin, modal trailer (chỉ nhúng URL YouTube hợp lệ, `loading="lazy"`), **bộ chọn ngày** (7 ngày, cuộn ngang) + chọn thành phố, danh sách rạp → (format, audio) → các nút giờ (`ShowtimeButton` hiển thị giá và độ đầy: còn nhiều / sắp hết / hết; suất không còn bán bị vô hiệu hoá), bấm vào chuyển `/showtimes/:id`; khối đánh giá: điểm trung bình, `RatingBars`, danh sách `ReviewCard` (sort, tải thêm), nhãn "Đã xem tại {rạp}", nút "Viết đánh giá" chỉ hiện khi `eligibility.eligible` (mở modal, gửi bằng C03; xử lý 409/403/429).
- **Test bắt buộc:** đổi ngày gọi lại API đúng `date`; giờ đã qua bị vô hiệu hoá; hiển thị đúng nhãn độ đầy; phim không có suất ngày đó → `EmptyState` gợi ý ngày kế tiếp có suất; nút viết đánh giá ẩn/hiện đúng theo `eligibility`; gửi review thành công cập nhật danh sách và điểm trung bình ngay (cập nhật cache Query); trailer URL không phải YouTube không được render.
- **Kiểm tra thị giác:** mục 2.2.
- **Commit:** `feat(web): add movie detail with showtime picker, reviews and trailer modal`

### C09 — Giới thiệu rạp [MUST]
- **Việc cần làm:** `/cinemas` (lọc theo thành phố, thẻ rạp: ảnh, địa chỉ, tiện ích, định dạng phòng có); `/cinemas/:slug`: ảnh bìa, mô tả, tiện ích (icon), giờ mở cửa, địa chỉ + liên kết mở Google Maps từ toạ độ (không nhúng bản đồ bên thứ ba), bảng **phòng chiếu** (tên, format, số ghế), **lịch chiếu hôm nay theo phim** với bộ chọn ngày.
- **Test bắt buộc:** lọc thành phố đúng; chi tiết rạp hiển thị đủ phòng và giờ chiếu nhóm theo phim; ngày không có suất → `EmptyState`; liên kết Maps đúng toạ độ.
- **Kiểm tra thị giác:** mục 2.2.
- **Commit:** `feat(web): add cinema listing and cinema detail pages`

### C10 — Chọn ghế + checkout (thay T12, T13) [MUST]
- **Việc cần làm:** `/showtimes/:id`: tiêu đề (phim, rạp, phòng, giờ), `SeatMap` (màn hình cong, hàng/cột có nhãn, 5 trạng thái mục 8.2, chú thích, chọn tối đa 8, ghế đôi, điều hướng phím mũi tên, `aria-pressed`), cập nhật realtime qua Socket.IO (merge vào cache Query), `BookingSummaryBar` (liệt kê ghế, tổng tiền, nút "Giữ chỗ"), xử lý 409 (làm mới sơ đồ và báo ghế nào vừa bị giữ), 409 `BOOKING_CLOSED`. `/checkout/:bookingId`: đếm ngược theo `expiresAt` (`aria-live` thông báo khi còn 60 giây), `Idempotency-Key` tạo **một lần cho mỗi lần thử** (`useRef`, gửi lại cùng key khi lỗi mạng), nút Huỷ, xử lý 402/410, trang thành công hiển thị `TicketCard` có QR (`qrcode.react`, nội dung là `bookingId`).
- **Test bắt buộc:** `SeatMap` render đúng 5 trạng thái, không cho chọn ghế HELD/SOLD, chặn chọn quá 8, chọn bằng bàn phím; nhận `seats:update` đổi trạng thái; `useCountdown` đếm đúng và dừng ở 0 (fake timers); retry sau lỗi mạng dùng lại cùng Idempotency-Key; hết hạn thì khoá nút thanh toán; tổng tiền hiển thị khớp công thức giá.
- **Kiểm tra thị giác:** mục 2.2 cho Chọn ghế (cả trạng thái đã chọn), Checkout, Thành công.
- **Commit:** `feat(web): add seat selection with realtime updates, checkout countdown and ticket`

### C11 — Vé của tôi + viết đánh giá [MUST]
- **Việc cần làm:** `/tickets` với tab **Sắp tới / Đã xem** (`scope`), thẻ vé (poster, phim, rạp, phòng, giờ, ghế, trạng thái); `/tickets/:bookingId` chi tiết + QR; tab "Đã xem" hiển thị nút **"Đánh giá"** cho vé `reviewable` (mở cùng modal ở C08) hoặc "Đã đánh giá".
- **Test bắt buộc:** tab lọc đúng; vé chưa kết thúc không có nút đánh giá; sau khi đánh giá nút đổi thành "Đã đánh giá"; trạng thái rỗng có liên kết về `/movies`.
- **Kiểm tra thị giác:** mục 2.2.
- **Commit:** `feat(web): add my tickets page with upcoming and watched tabs and review action`

### C12 — E2E Playwright + axe + ảnh chụp [MUST]
- **Việc cần làm:** cấu hình Playwright (`webServer` khởi động API + web, dùng DB seed riêng); script `npm run e2e` và `npm run shots`; **luồng vàng**: Trang chủ → chọn phim → chọn ngày/giờ → chọn 2 ghế → giữ chỗ → thanh toán → thấy vé; luồng review: user có vé quá khứ viết đánh giá và thấy ngay trong chi tiết phim; luồng tranh chấp: **hai trình duyệt** cùng chọn một ghế, đúng một người giữ được, người kia thấy thông báo và sơ đồ cập nhật; kiểm tra tự động cho mỗi trang chính ở 375/768/1440: không tràn ngang, không lỗi console, axe không có `serious/critical`; `shots` lưu ảnh vào `docs/screenshots/`; (NICE) đo Lighthouse Trang chủ + Chi tiết phim, ghi số thật vào `docs/UI_QA.md`.
- **Acceptance:** `npm run e2e` xanh 3 lần liên tiếp (không flaky); `docs/screenshots/` có đủ ảnh trang chính.
- **Commit:** `test(e2e): add playwright golden path, review flow, seat contention and accessibility checks`

### C13 — Admin tối giản [NICE]
- **Việc cần làm:** role `ADMIN`, middleware `requireRole`, API tạo/sửa/xóa phim, tạo suất chiếu (bắt lỗi exclusion → `409 SHOWTIME_OVERLAP`, thông báo thân thiện), huỷ suất (suất đã có booking `CONFIRMED` thì chặn hoặc yêu cầu xác nhận), ẩn review; giao diện `/admin` đơn giản (bảng + form).
- **Xóa phim:** admin xác nhận xóa trong danh mục phim. API trả `409 MOVIE_HAS_SHOWTIMES` nếu còn suất `SCHEDULED` có `startsAt >= bây giờ`, hoặc `409 MOVIE_HAS_BOOKINGS` nếu bất kỳ suất nào của phim có lịch sử đặt vé, kể cả vé đã hủy hoặc hết hạn. Phim không còn suất sắp tới và không có lịch sử đặt vé được xóa cùng dữ liệu phụ thuộc. Phim không tồn tại trả `404 NOT_FOUND`. Sau khi tạo/hủy suất hoặc xóa phim, làm mới bộ đệm danh sách phim.
- **Test bắt buộc:** user thường gọi API admin → 403; xóa phim không còn suất và không có lịch sử đặt vé → 204; còn suất hoặc có lịch sử đặt vé → 409; tạo suất chồng giờ → 409; huỷ suất có vé → bị chặn đúng quy ước đã chọn (ghi NOTES); ẩn review làm số liệu công khai cập nhật đúng.
- **Commit:** `feat(admin): add minimal admin api and ui for movies, showtimes and review moderation`

### 10.9 Bổ sung khi làm task cũ

| Task | Bổ sung bắt buộc |
|---|---|
| **T05** | Đổi tên key `hold:{showtimeId}:{seatId}`; test Lua giữ nguyên. |
| **T06** | Test thêm: suất `CANCELLED` → 409; sau giờ đóng bán → `409 BOOKING_CLOSED`; ghế thuộc phòng khác → `400 SEAT_NOT_IN_HALL`; **cùng ghế vật lý ở hai suất khác nhau: cả hai đặt thành công đồng thời**; `totalAmount = Σ BookingSeat.price` và đổi `basePrice` sau đó không đổi booking cũ; 50 user giành cùng 1 ghế của 1 suất → đúng 1 thành công (như cũ). |
| **T07/T08/T09** | Giữ nguyên logic; đổi `eventId` thành `showtimeId`; T09 thêm `?scope=upcoming\|past` (theo `endsAt` của suất) và trường `reviewable`. |
| **T10** | Room `showtime:{showtimeId}`; event `showtime:join/leave`; test client ở suất khác không nhận. |
| **T14** | Thêm **kịch bản C**: hai suất khác nhau của cùng phòng, 500 request mỗi suất vào cùng nhãn ghế `A1` → mỗi suất đúng 1 thành công (tổng 2), bất biến SQL `GROUP BY showtimeId, seatId HAVING count(*) > 1` rỗng. |
| **T15** | Compose `postgres` dùng image có đủ extension; `api` chạy migration + seed lần đầu có điều kiện (`SEED_ON_START=true` chỉ cho demo); `web` phục vụ `/seed/*` (poster SVG). |
| **T17** | README thêm: ảnh chụp từ `docs/screenshots/` (bản 1440), sơ đồ ERD (Mermaid) cho miền rạp phim, mô tả 4 lớp bảo vệ chống trùng (Redis hold, partial unique theo suất, `FOR UPDATE`, idempotency) + exclusion constraint chống chồng suất; mục "Dữ liệu hư cấu và cách thay ảnh". |

---

## 11. Definition of Done bổ sung
- [ ] `npm run db:seed` rồi mở web: Trang chủ có hero, Đang chiếu, Top xem nhiều, Sắp chiếu, Rạp, Khách nói gì đều có dữ liệu.
- [ ] Đặt vé trọn luồng từ Trang chủ đến Vé của tôi bằng chuột trên cả desktop và mobile.
- [ ] `npm run e2e` xanh; ảnh chụp 8 trang chính có trong `docs/screenshots/`.
- [ ] Không có ảnh/thương hiệu thật trong repo; mọi dữ liệu seed hư cấu.
- [ ] `docs/NOTES.md` trả lời đủ mục 12 ngoài các câu của `SPEC.md` mục 10.

---

## 12. Câu hỏi phỏng vấn bổ sung (Agent điền vào `docs/NOTES.md` ở T17)
1. Vì sao khoá chống trùng là `(showtimeId, seatId)` chứ không phải `seatId`? Chuyện gì xảy ra nếu quên `showtimeId`?
2. Exclusion constraint với `tsrange` hoạt động thế nào? Vì sao đáng tin hơn kiểm tra trong code? `btree_gist` để làm gì?
3. Vì sao chụp giá vào `BookingSeat.price` thay vì tính lại từ `basePrice`? Vì sao tiền dùng số nguyên?
4. `ratingSum/ratingCount` với `increment` khác gì "đọc AVG rồi ghi"? Có thể lệch khi nào và sửa bằng cách nào?
5. Cách chống đếm lặp lượt xem bằng `SET NX EX`? Nếu Redis mất dữ liệu thì mất gì, job đồng bộ giúp gì?
6. Công thức `views + 5 * ticketsSold` có nhược điểm gì? Cách cải thiện (suy giảm theo thời gian, chuẩn hoá)?
7. Lọc suất theo ngày VN trong khi lưu UTC: sai ở đâu nếu so sánh bằng `date(startsAt)`?
8. Tìm kiếm không dấu: `unaccent` + `pg_trgm` hoạt động ra sao, vì sao cần hàm `IMMUTABLE` bọc để đánh index?
9. Ai được review và được kiểm tra ở đâu (client hay server)? Làm sao ngăn spam và XSS trong review?
10. Với 50 rạp và 5.000 suất/ngày, bảng `BookingSeat` và truy vấn "số ghế còn" cần tối ưu gì (index, partition, materialized view, cache)?
11. Vì sao dùng `aria-live` và điều hướng bàn phím cho sơ đồ ghế? Đã kiểm tra bằng công cụ nào?
