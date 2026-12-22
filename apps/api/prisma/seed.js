import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { Prisma, PrismaClient } from '@prisma/client';
import { seatPrice } from '../src/modules/bookings/pricing.js';

const DEMO_USERS = [
  {
    email: 'admin@ticketrush.dev',
    name: 'Quản trị viên',
    displayName: 'Admin',
    role: 'ADMIN',
    passwordHash: 'seeded-placeholder-hash',
  },
  {
    email: 'alice@ticketrush.dev',
    name: 'Nguyễn Thị An',
    displayName: 'Nguyễn A.',
    role: 'USER',
    passwordHash: 'seeded-placeholder-hash',
  },
  {
    email: 'bob@ticketrush.dev',
    name: 'Trần Văn Bình',
    displayName: 'Trần B.',
    role: 'USER',
    passwordHash: 'seeded-placeholder-hash',
  },
  {
    email: 'charlie@ticketrush.dev',
    name: 'Lê Minh Châu',
    displayName: 'Lê C.',
    role: 'USER',
    passwordHash: 'seeded-placeholder-hash',
  },
  {
    email: 'duc@ticketrush.dev',
    name: 'Phạm Hoàng Đức',
    displayName: 'Phạm Đ.',
    role: 'USER',
    passwordHash: 'seeded-placeholder-hash',
  },
];

const CITIES = [
  { name: 'Hà Nội', slug: 'ha-noi' },
  { name: 'TP.HCM', slug: 'ho-chi-minh' },
];

const CINEMAS = [
  {
    citySlug: 'ha-noi',
    name: 'Starlight Hoàn Kiếm',
    slug: 'starlight-hoan-kiem',
    address: '24 Hàng Bài, Hoàn Kiếm, Hà Nội',
    district: 'Hoàn Kiếm',
    phone: '024 3824 1001',
    description: 'Rạp chiếu phim trung tâm thủ đô với hệ thống âm thanh vòm Dolby Atmos.',
    amenities: ['Dolby Atmos', 'Ghế đôi', 'Quầy bắp nước'],
    openingHours: '08:30 - 23:30',
    imageUrl: '/seed/starlight-hoan-kiem.svg',
    latitude: 21.0245,
    longitude: 105.8522,
    halls: [
      { name: 'Phòng 1', format: 'TWO_D', rowCount: 8, colCount: 10 },
      { name: 'Phòng 2', format: 'IMAX', rowCount: 10, colCount: 14 },
      { name: 'Phòng 3', format: 'THREE_D', rowCount: 8, colCount: 12 },
    ],
  },
  {
    citySlug: 'ha-noi',
    name: 'Aurora Cầu Giấy',
    slug: 'aurora-cau-giay',
    address: '188 Trần Duy Hưng, Cầu Giấy, Hà Nội',
    district: 'Cầu Giấy',
    phone: '024 3784 2002',
    description: 'Không gian hiện đại, phòng chiếu 4DX sống động.',
    amenities: ['4DX', 'Bãi đậu xe', 'Ghế massage'],
    openingHours: '08:00 - 23:30',
    imageUrl: '/seed/aurora-cau-giay.svg',
    latitude: 21.0124,
    longitude: 105.7985,
    halls: [
      { name: 'Phòng 1', format: 'TWO_D', rowCount: 8, colCount: 10 },
      { name: 'Phòng 2', format: 'FOUR_DX', rowCount: 8, colCount: 12 },
    ],
  },
  {
    citySlug: 'ho-chi-minh',
    name: 'Lumière Quận 1',
    slug: 'lumiere-quan-1',
    address: '65 Lê Lợi, Bến Nghé, Quận 1, TP.HCM',
    district: 'Quận 1',
    phone: '028 3822 3003',
    description: 'Rạp chiếu phim cao cấp giữa lòng Sài Gòn với màn hình IMAX cực đại.',
    amenities: ['IMAX', 'Dolby Atmos', 'Phòng chờ VIP'],
    openingHours: '08:00 - 23:45',
    imageUrl: '/seed/lumiere-quan-1.svg',
    latitude: 10.7745,
    longitude: 106.7012,
    halls: [
      { name: 'Phòng 1', format: 'TWO_D', rowCount: 9, colCount: 12 },
      { name: 'Phòng 2', format: 'IMAX', rowCount: 12, colCount: 16 },
      { name: 'Phòng 3', format: 'THREE_D', rowCount: 8, colCount: 10 },
      { name: 'Phòng 4', format: 'FOUR_DX', rowCount: 8, colCount: 12 },
    ],
  },
  {
    citySlug: 'ho-chi-minh',
    name: 'Horizon Thủ Đức',
    slug: 'horizon-thu-duc',
    address: '216 Võ Văn Ngân, Bình Thọ, Thủ Đức, TP.HCM',
    district: 'Thủ Đức',
    phone: '028 3896 4004',
    description: 'Rạp trẻ trung, giá vé ưu đãi cho sinh viên và gia đình.',
    amenities: ['Bãi đậu xe', 'Ghế đôi', 'Dolby Atmos'],
    openingHours: '08:30 - 23:30',
    imageUrl: '/seed/horizon-thu-duc.svg',
    latitude: 10.8506,
    longitude: 106.7621,
    halls: [
      { name: 'Phòng 1', format: 'TWO_D', rowCount: 8, colCount: 10 },
      { name: 'Phòng 2', format: 'THREE_D', rowCount: 9, colCount: 12 },
    ],
  },
];

function daysFromToday(offsetDays) {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays));
}

function buildMovies() {
  return [
    // 6 now_showing
    {
      slug: 'anh-trang-cuoi-cung',
      title: 'Ánh Trăng Cuối Cùng',
      originalTitle: 'The Last Moonlight',
      synopsis: 'Câu chuyện tình yêu vượt thời gian giữa hai nghệ sĩ dương cầm.',
      durationMin: 122,
      genres: ['Tâm lý', 'Lãng mạn'],
      ageRating: 'T13',
      releaseDate: daysFromToday(-10),
      language: 'Tiếng Việt',
      director: 'Nguyễn Quang Huy',
      cast: ['Minh Hằng', 'Quốc Trường'],
      posterUrl: '/seed/anh-trang-cuoi-cung-poster.svg',
      backdropUrl: '/seed/anh-trang-cuoi-cung-backdrop.svg',
      trailerUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
      isFeatured: true,
      featuredOrder: 1,
      group: 'now_showing',
    },
    {
      slug: 'biet-doi-sao-hoa',
      title: 'Biệt Đội Sao Hỏa',
      originalTitle: 'Mars Squad',
      synopsis: 'Nhiệm vụ giải cứu trạm nghiên cứu trên hành tinh đỏ trước cơn bão bụi.',
      durationMin: 138,
      genres: ['Hành động', 'Viễn tưởng'],
      ageRating: 'T13',
      releaseDate: daysFromToday(-7),
      language: 'Tiếng Anh',
      director: 'Alex Mercer',
      cast: ['Chris Evans', 'Zendaya'],
      posterUrl: '/seed/biet-doi-sao-hoa-poster.svg',
      backdropUrl: '/seed/biet-doi-sao-hoa-backdrop.svg',
      trailerUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
      isFeatured: true,
      featuredOrder: 2,
      group: 'now_showing',
    },
    {
      slug: 'than-chet-tap-su',
      title: 'Thần Chết Tập Sự',
      originalTitle: null,
      synopsis: 'Một thực tập sinh hậu đậu vô tình làm rối tung sổ sinh tử.',
      durationMin: 108,
      genres: ['Hài', 'Giả tưởng'],
      ageRating: 'K',
      releaseDate: daysFromToday(-5),
      language: 'Tiếng Việt',
      director: 'Lê Thanh Sơn',
      cast: ['Trấn Thành', 'Kaity Nguyễn'],
      posterUrl: '/seed/than-chet-tap-su-poster.svg',
      backdropUrl: '/seed/than-chet-tap-su-backdrop.svg',
      trailerUrl: null,
      isFeatured: true,
      featuredOrder: 3,
      group: 'now_showing',
    },
    {
      slug: 'duong-dua-gio',
      title: 'Đường Đua Gió',
      originalTitle: 'Wind Circuit',
      synopsis: 'Tay đua trẻ trở lại giải vô địch sau chấn thương nghiêm trọng.',
      durationMin: 118,
      genres: ['Hành động', 'Thể thao'],
      ageRating: 'T13',
      releaseDate: daysFromToday(-4),
      language: 'Tiếng Anh',
      director: 'Kenji Sato',
      cast: ['Tom Holland', 'anh Khoa'],
      posterUrl: '/seed/duong-dua-gio-poster.svg',
      backdropUrl: '/seed/duong-dua-gio-backdrop.svg',
      trailerUrl: null,
      isFeatured: false,
      featuredOrder: null,
      group: 'now_showing',
    },
    {
      slug: 'tieng-vong-rung-sau',
      title: 'Tiếng Vọng Rừng Sâu',
      originalTitle: 'Echoes in the Woods',
      synopsis: 'Nhóm khảo cổ lạc vào khu rừng bị lãng quên và đối mặt bí ẩn cổ xưa.',
      durationMin: 105,
      genres: ['Kinh dị', 'Bí ẩn'],
      ageRating: 'T18',
      releaseDate: daysFromToday(-3),
      language: 'Tiếng Việt',
      director: 'Trần Hữu Tấn',
      cast: ['Hoàng Yến', 'Quang Tuấn'],
      posterUrl: '/seed/tieng-vong-rung-sau-poster.svg',
      backdropUrl: '/seed/tieng-vong-rung-sau-backdrop.svg',
      trailerUrl: null,
      isFeatured: false,
      featuredOrder: null,
      group: 'now_showing',
    },
    {
      slug: 'nhung-ngay-nang-ha',
      title: 'Những Ngày Nắng Hạ',
      originalTitle: 'Sunny Days',
      synopsis: 'Chuyến phiêu lưu mùa hè đáng nhớ của hai anh em ở làng chài.',
      durationMin: 95,
      genres: ['Gia đình', 'Hoạt hình'],
      ageRating: 'P',
      releaseDate: daysFromToday(-2),
      language: 'Tiếng Việt',
      director: 'Phạm Minh Ngọc',
      cast: ['Bé Bảo An', 'NSƯT Thành Lộc'],
      posterUrl: '/seed/nhung-ngay-nang-ha-poster.svg',
      backdropUrl: '/seed/nhung-ngay-nang-ha-backdrop.svg',
      trailerUrl: null,
      isFeatured: false,
      featuredOrder: null,
      group: 'now_showing',
    },
    // 4 coming_soon
    {
      slug: 'mat-ma-phuong-dong',
      title: 'Mật Mã Phương Đông',
      originalTitle: 'Eastern Cipher',
      synopsis: 'Cuộc truy tìm cổ vật thất lạc xuyên qua ba quốc gia châu Á.',
      durationMin: 126,
      genres: ['Trinh thám', 'Hành động'],
      ageRating: 'T16',
      releaseDate: daysFromToday(7),
      language: 'Tiếng Anh',
      director: 'park Chan',
      cast: ['Lee Min', 'Ngô Thanh Vân'],
      posterUrl: '/seed/mat-ma-phuong-dong-poster.svg',
      backdropUrl: '/seed/mat-ma-phuong-dong-backdrop.svg',
      trailerUrl: null,
      isFeatured: false,
      featuredOrder: null,
      group: 'coming_soon',
    },
    {
      slug: 'ban-giao-huong-im-lang',
      title: 'Bản Giao Hưởng Im Lặng',
      originalTitle: 'Silent Symphony',
      synopsis: 'Hành trình chinh phục sân khấu lớn của một nhạc công khiếm thính.',
      durationMin: 114,
      genres: ['Âm nhạc', 'Chính kịch'],
      ageRating: 'K',
      releaseDate: daysFromToday(12),
      language: 'Tiếng Pháp',
      director: 'Claire Moreau',
      cast: ['Léa Seydoux'],
      posterUrl: '/seed/ban-giao-huong-im-lang-poster.svg',
      backdropUrl: '/seed/ban-giao-huong-im-lang-backdrop.svg',
      trailerUrl: null,
      isFeatured: false,
      featuredOrder: null,
      group: 'coming_soon',
    },
    {
      slug: 'thanh-pho-khong-ngu',
      title: 'Thành Phố Không Ngủ',
      originalTitle: 'Sleepless City',
      synopsis: 'Thanh tra trẻ lần theo dấu vết đường dây tội phạm công nghệ cao.',
      durationMin: 130,
      genres: ['Tội phạm', 'Giật gân'],
      ageRating: 'T18',
      releaseDate: daysFromToday(15),
      language: 'Tiếng Anh',
      director: 'David Fincher II',
      cast: ['Ryan Gosling'],
      posterUrl: '/seed/thanh-pho-khong-ngu-poster.svg',
      backdropUrl: '/seed/thanh-pho-khong-ngu-backdrop.svg',
      trailerUrl: null,
      isFeatured: false,
      featuredOrder: null,
      group: 'coming_soon',
    },
    {
      slug: 'vuon-sao-bang-nho',
      title: 'Vườn Sao Băng Nhỏ',
      originalTitle: 'Little Meteor Garden',
      synopsis: 'Cô bé phát hiện một mảnh sao băng biết nói trong khu vườn sau nhà.',
      durationMin: 92,
      genres: ['Phiêu lưu', 'Gia đình'],
      ageRating: 'P',
      releaseDate: daysFromToday(20),
      language: 'Tiếng Nhật',
      director: 'Hayao K.',
      cast: ['Aoi Yuki'],
      posterUrl: '/seed/vuon-sao-bang-nho-poster.svg',
      backdropUrl: '/seed/vuon-sao-bang-nho-backdrop.svg',
      trailerUrl: null,
      isFeatured: false,
      featuredOrder: null,
      group: 'coming_soon',
    },
    // 2 ended (past releaseDate, no future showtimes)
    {
      slug: 'ky-uc-bien-xanh',
      title: 'Ký Ức Biển Xanh',
      originalTitle: 'Blue Ocean Memories',
      synopsis: 'Hành trình bảo vệ rạn san hô của các nhà hải dương học trẻ.',
      durationMin: 100,
      genres: ['Tài liệu', 'Thiên nhiên'],
      ageRating: 'P',
      releaseDate: daysFromToday(-45),
      language: 'Tiếng Việt',
      director: 'Đặng Nhật Minh',
      cast: ['Hải Yến'],
      posterUrl: '/seed/ky-uc-bien-xanh-poster.svg',
      backdropUrl: '/seed/ky-uc-bien-xanh-backdrop.svg',
      trailerUrl: null,
      isFeatured: false,
      featuredOrder: null,
      group: 'ended',
    },
    {
      slug: 'dem-trang-o-da-lat',
      title: 'Đêm Trắng Ở Đà Lạt',
      originalTitle: 'White Night in Dalat',
      synopsis: 'Bí mật gia đình được hé lộ trong căn biệt thự sương mù.',
      durationMin: 112,
      genres: ['Lãng mạn', 'Bí ẩn'],
      ageRating: 'T16',
      releaseDate: daysFromToday(-35),
      language: 'Tiếng Việt',
      director: 'Victor Vũ',
      cast: ['Jun Vũ', 'Lãnh Thanh'],
      posterUrl: '/seed/dem-trang-o-da-lat-poster.svg',
      backdropUrl: '/seed/dem-trang-o-da-lat-backdrop.svg',
      trailerUrl: null,
      isFeatured: false,
      featuredOrder: null,
      group: 'ended',
    },
  ];
}

const REVIEW_COMMENTS = [
  'Phim rất cảm động, âm thanh và hình ảnh đều tuyệt vời.',
  'Nhịp phim cuốn hút từ đầu đến cuối, rất đáng xem ở rạp.',
  'Diễn xuất tự nhiên, kịch bản có nhiều đoạn bất ngờ thú vị.',
  'Kỹ xảo mãn nhãn, xem IMAX cực kỳ đã mắt.',
  'Phim nhẹ nhàng, phù hợp đi xem cùng gia đình cuối tuần.',
  'Đoạn kết hơi vội nhưng tổng thể vẫn là một bộ phim hay.',
];

/**
 * Build physical seats for a hall.
 * Convention: last 2 rows are VIP; the very last row uses COUPLE seats (each occupies 2 columns, so colCount / 2 seats).
 */
function buildSeatsForHall(hallId, rowCount, colCount) {
  const seats = [];
  for (let r = 0; r < rowCount; r += 1) {
    const rowLabel = String.fromCharCode(65 + r);
    const isLastRow = r === rowCount - 1;
    const isVipRow = r >= rowCount - 2 && !isLastRow;

    if (isLastRow) {
      const coupleCount = Math.floor(colCount / 2);
      for (let c = 1; c <= coupleCount; c += 1) {
        seats.push({
          hallId,
          label: `${rowLabel}${c}`,
          row: rowLabel,
          number: c,
          type: 'COUPLE',
        });
      }
    } else {
      for (let c = 1; c <= colCount; c += 1) {
        seats.push({
          hallId,
          label: `${rowLabel}${c}`,
          row: rowLabel,
          number: c,
          type: isVipRow ? 'VIP' : 'STANDARD',
        });
      }
    }
  }
  return seats;
}

/**
 * Generate non-overlapping showtimes for a hall from -3 days to +7 days.
 */
async function generateShowtimesForHalls(prisma, halls, nowShowingMovies) {
  const basePrices = { TWO_D: 85000, THREE_D: 110000, IMAX: 150000, FOUR_DX: 160000 };
  const audios = ['Phụ đề Việt', 'Lồng tiếng', 'Gốc'];
  const occupied = await prisma.showtime.findMany({
    where: {
      hallId: { in: halls.map(({ id }) => id) },
      status: 'SCHEDULED',
      startsAt: { lt: daysFromToday(9) },
      endsAt: { gt: daysFromToday(-3) },
    },
    select: { hallId: true, startsAt: true, endsAt: true },
  });
  const newShowtimes = [];

  for (let hIdx = 0; hIdx < halls.length; hIdx += 1) {
    const hall = halls[hIdx];
    const basePrice = basePrices[hall.format] || 90000;

    for (let dayOffset = -3; dayOffset <= 7; dayOffset += 1) {
      const dayBase = daysFromToday(dayOffset);
      // Start at 09:00 Asia/Ho_Chi_Minh = 02:00 UTC
      let cursorMs = dayBase.getTime() + 2 * 60 * 60 * 1000;
      const slotsPerDay = 4 + (hIdx % 2); // 4 or 5 showtimes per day

      for (let s = 0; s < slotsPerDay; s += 1) {
        const movie = nowShowingMovies[(hIdx + dayOffset + 10 + s) % nowShowingMovies.length];
        const startsAt = new Date(cursorMs);
        const endsAt = new Date(cursorMs + (movie.durationMin + 15) * 60 * 1000);
        // 20 minutes turnaround between showtimes
        cursorMs = endsAt.getTime() + 20 * 60 * 1000;

        const overlaps = occupied.some((slot) =>
          slot.hallId === hall.id && startsAt < slot.endsAt && endsAt > slot.startsAt);
        if (overlaps) continue;
        newShowtimes.push({
          movieId: movie.id,
          hallId: hall.id,
          startsAt,
          endsAt,
          audio: audios[(hIdx + s) % audios.length],
          basePrice,
          status: 'SCHEDULED',
        });
      }
    }
  }
  await prisma.showtime.createMany({ data: newShowtimes });
}

/**
 * Idempotent database seed for BookTickets Cinema.
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {{ refreshShowtimes?: boolean }} [options]
 */
export async function seed(prisma, { refreshShowtimes = false } = {}) {
  const users = [];
  for (const u of DEMO_USERS) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { name: u.name, displayName: u.displayName, role: u.role },
      create: u,
    });
    users.push(user);
  }

  const cityBySlug = new Map();
  for (const c of CITIES) {
    const city = await prisma.city.upsert({
      where: { slug: c.slug },
      update: { name: c.name },
      create: c,
    });
    cityBySlug.set(c.slug, city);
  }

  const halls = [];
  for (const c of CINEMAS) {
    const city = cityBySlug.get(c.citySlug);
    const { halls: hallDefs, citySlug: _cs, ...cinemaData } = c;
    const cinema = await prisma.cinema.upsert({
      where: { slug: cinemaData.slug },
      update: { ...cinemaData, cityId: city.id },
      create: { ...cinemaData, cityId: city.id },
    });

    for (const h of hallDefs) {
      const hall = await prisma.hall.upsert({
        where: { cinemaId_name: { cinemaId: cinema.id, name: h.name } },
        update: { format: h.format, rowCount: h.rowCount, colCount: h.colCount },
        create: { ...h, cinemaId: cinema.id },
      });
      halls.push(hall);

      const seatData = buildSeatsForHall(hall.id, hall.rowCount, hall.colCount);
      await prisma.seat.createMany({ data: seatData, skipDuplicates: true });
    }
  }

  const movieDefs = buildMovies();
  const movies = [];
  for (const m of movieDefs) {
    const { group: _g, ...movieData } = m;
    const movie = await prisma.movie.upsert({
      where: { slug: movieData.slug },
      update: movieData,
      create: movieData,
    });
    movies.push({ ...movie, group: m.group });
  }

  const nowShowingMovies = movies.filter((m) => m.group === 'now_showing');

  if (refreshShowtimes) {
    await prisma.$transaction(async (tx) => {
      const scope = {
        hallId: { in: halls.map(({ id }) => id) },
        movieId: { in: nowShowingMovies.map(({ id }) => id) },
        status: 'SCHEDULED',
      };
      const candidates = await tx.showtime.findMany({ where: scope, select: { id: true } });
      if (candidates.length) {
        const ids = candidates.map(({ id }) => Prisma.sql`${id}::uuid`);
        await tx.$queryRaw`
          SELECT id FROM "Showtime" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE
        `;
        await tx.showtime.deleteMany({
          where: { ...scope, id: { in: candidates.map(({ id }) => id) }, bookings: { none: {} } },
        });
      }
      await generateShowtimesForHalls(tx, halls, nowShowingMovies);
    });
  } else if (await prisma.showtime.count() === 0) {
    await generateShowtimesForHalls(prisma, halls, nowShowingMovies);
  }

  // Seed past CONFIRMED bookings + ~30 Vietnamese reviews if none exist
  const existingReviews = await prisma.review.count();
  if (existingReviews === 0) {
    const now = new Date();
    const pastShowtimes = await prisma.showtime.findMany({
      where: { endsAt: { lt: now } },
      include: { hall: { include: { seats: { take: 6 } } } },
      take: 10,
    });

    const regularUsers = users.filter((u) => u.role === 'USER');
    let reviewCount = 0;

    for (let sIdx = 0; sIdx < pastShowtimes.length; sIdx += 1) {
      const st = pastShowtimes[sIdx];
      for (let uIdx = 0; uIdx < regularUsers.length && reviewCount < 30; uIdx += 1) {
        const user = regularUsers[uIdx];
        const seat = st.hall.seats[uIdx % st.hall.seats.length];
        if (!seat) continue;

        const alreadyReviewed = await prisma.review.findUnique({
          where: { userId_movieId: { userId: user.id, movieId: st.movieId } },
        });
        if (alreadyReviewed) continue;

        const price = seatPrice(st.basePrice, seat.type);
        const bookingId = randomUUID();

        await prisma.booking.create({
          data: {
            id: bookingId,
            userId: user.id,
            showtimeId: st.id,
            status: 'CONFIRMED',
            totalAmount: price,
            expiresAt: null,
            bookingSeats: {
              create: {
                showtimeId: st.id,
                seatId: seat.id,
                price,
                isActive: true,
              },
            },
          },
        });

        const rating = 3 + ((sIdx + uIdx) % 3); // 3, 4, or 5
        await prisma.review.create({
          data: {
            userId: user.id,
            movieId: st.movieId,
            bookingId,
            rating,
            title: rating >= 4 ? 'Rất đáng xem!' : 'Trải nghiệm ổn',
            content: REVIEW_COMMENTS[(sIdx + uIdx) % REVIEW_COMMENTS.length],
          },
        });



        reviewCount += 1;
      }
    }
  }
}

export function legacyMovieSeed() {
  return {
    movieSlugs: buildMovies().map(({ slug }) => slug),
    demoEmails: DEMO_USERS.filter(({ role }) => role === 'USER').map(({ email }) => email),
    reviewComments: REVIEW_COMMENTS,
    cinemaSlugs: CINEMAS.map(({ slug }) => slug),
  };
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const refreshShowtimes = process.argv.includes('--refresh-showtimes');
  const prisma = new PrismaClient();
  seed(prisma, { refreshShowtimes })
    .then(async () => {
      await prisma.$disconnect();
    })
    .catch(async (err) => {
      console.error(err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
