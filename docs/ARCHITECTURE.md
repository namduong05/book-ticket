# Kiến trúc BookTickets

## 1. Sơ đồ tổng quan

```mermaid
flowchart LR
  Web["Web (React + Vite / Nginx)"] -->|HTTP /api| API["API Server (Express 5)"]
  Web -->|WebSocket /socket.io| API
  API -->|Lua Hold / Refresh / RateLimit| Redis["Redis 7"]
  API -->|Transactions + Partial Unique Index| PG["PostgreSQL 16"]
  API -->|Delayed Expiry Jobs| BullMQ["BullMQ Queue (Redis)"]
  BullMQ --> Worker["Expiry Worker (worker.js)"]
  Worker -->|FOR UPDATE + Expire| PG
  Worker -->|Release Hold| Redis
  Worker -->|"@socket.io/redis-emitter"| Redis
  Redis -->|"@socket.io/redis-adapter"| API
```

## 2. Sequence Diagram — Đặt ghế (Giữ chỗ)

```mermaid
sequenceDiagram
  actor User
  participant Web
  participant API
  participant Redis
  participant PG as PostgreSQL
  participant Queue as BullMQ

  User->>Web: Chọn tối đa 8 ghế & bấm Giữ chỗ
  Web->>API: POST /api/bookings {showtimeId, seatIds}
  API->>Redis: EVAL holdSeatsLua (all-or-nothing, TTL)
  alt Ghế đã bị giữ
    Redis-->>API: 0
    API-->>Web: 409 SEAT_UNAVAILABLE
  else Giữ thành công
    Redis-->>API: 1
    API->>PG: BEGIN TX + Lazy expire + INSERT Booking & BookingSeat(isActive=true)
    alt Vi phạm partial unique index (23505/P2002)
      PG-->>API: Error
      API->>Redis: EVAL releaseSeatsLua (bookingId)
      API-->>Web: 409 SEAT_UNAVAILABLE
    else Commit thành công
      PG-->>API: OK
      API->>Queue: Enqueue expire-booking (delay = TTL + 1s)
      API->>Redis: Publish seats:update (HELD)
      API-->>Web: 201 Created {id, expiresAt, totalAmount}
    end
  end
```

## 3. Sequence Diagram — Thanh toán idempotent

```mermaid
sequenceDiagram
  actor User
  participant Web
  participant API
  participant PG as PostgreSQL
  participant GW as Mock Gateway
  participant Redis

  User->>Web: Bấm Thanh toán
  Web->>API: POST /api/bookings/:id/pay (Idempotency-Key)
  API->>PG: BEGIN TX + SELECT ... FROM Booking FOR UPDATE
  alt Đã có Payment(bookingId, idempotencyKey)
    PG-->>API: Existing Payment
    API-->>Web: Replay kết quả cũ (200 / 402)
  else Booking đã quá expiresAt
    API->>PG: UPDATE Booking=EXPIRED, BookingSeat.isActive=false
    API->>Redis: releaseSeatsLua + Publish AVAILABLE
    API-->>Web: 410 BOOKING_EXPIRED
  else Hợp lệ (PENDING)
    API->>GW: Charge(amount, simulate)
    alt Thanh toán thất bại
      GW-->>API: fail
      API->>PG: INSERT Payment(FAILED) (Booking vẫn PENDING)
      API-->>Web: 402 PAYMENT_FAILED
    else Thành công
      GW-->>API: success
      API->>PG: INSERT Payment(SUCCEEDED) + UPDATE Booking=CONFIRMED, expiresAt=null
      API->>Redis: releaseSeatsLua + Publish SOLD
      API-->>Web: 200 OK {booking, payment}
    end
  end
```


## Mô hình dữ liệu rạp phim

```mermaid
erDiagram
    CITY ||--o{ CINEMA : contains
    CINEMA ||--o{ HALL : contains
    HALL ||--o{ SEAT : contains
    HALL ||--o{ SHOWTIME : hosts
    MOVIE ||--o{ SHOWTIME : screens
    USER ||--o{ BOOKING : places
    SHOWTIME ||--o{ BOOKING : receives
    BOOKING ||--o{ BOOKING_SEAT : reserves
    SEAT ||--o{ BOOKING_SEAT : appears_in
    SHOWTIME ||--o{ BOOKING_SEAT : scopes
    BOOKING ||--o{ PAYMENT : attempts
    BOOKING ||--o| REVIEW : verifies
    MOVIE ||--o{ REVIEW : receives
    USER ||--o{ REVIEW : writes
    MOVIE ||--o{ MOVIE_DAILY_STAT : tracks
```
