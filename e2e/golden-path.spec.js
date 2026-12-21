import { expect, test } from '@playwright/test';

async function openBookableShowtime(page, seatsNeeded) {
  await page.goto('/movies?status=now_showing');
  const movieLinks = page.locator('main a[href^="/movies/"]');
  await expect(movieLinks.first()).toBeVisible();
  const moviePaths = await movieLinks.evaluateAll((links) =>
    [...new Set(links.map((link) => link.getAttribute('href')))]
  );
  const { city, days } = await page.evaluate(() => {
    const timeZone = 'Asia/Ho_Chi_Minh';
    const dateFormat = new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    });
    const labelFormat = new Intl.DateTimeFormat('vi-VN', {
      timeZone, weekday: 'short', day: '2-digit', month: '2-digit',
    });
    const now = Date.now();
    return {
      city: globalThis.localStorage.getItem('booktickets_city') || 'ho-chi-minh',
      days: Array.from({ length: 7 }, (_, offset) => {
        const day = new Date(now + offset * 86_400_000);
        return { date: dateFormat.format(day), label: offset === 0 ? 'Hôm nay' : labelFormat.format(day) };
      }),
    };
  });

  for (const path of moviePaths) {
    for (const { date, label } of days) {
      const response = await page.request.get(`/api${path}/showtimes`, { params: { city, date } });
      expect(response.ok(), `Load showtimes for ${path} on ${date}`).toBe(true);
      const { showtimes } = await response.json();
      const slot = showtimes
        .flatMap(({ groups }) => groups.flatMap(({ times }) => times))
        .find(({ bookable, availableSeats }) => bookable && availableSeats >= seatsNeeded);
      if (!slot) continue;

      await movieLinks.and(page.locator(`a[href="${path}"]`)).first().click();
      await page.getByRole('button', { name: label, exact: true }).click();
      await page.locator(`a[href="/showtimes/${slot.showtimeId}"]`).click();
      await expect(page).toHaveURL(`/showtimes/${slot.showtimeId}`);
      return `/showtimes/${slot.showtimeId}`;
    }
  }
  throw new Error(`No bookable showtime in ${city} with ${seatsNeeded} available seat(s) in the next seven days.`);
}

test.describe('BookTickets Cinema E2E', () => {
  test('golden path: register, browse movie, pick 2 seats, hold, pay, and view QR ticket', async ({
    page,
  }) => {
    const email = `e2e-${Date.now()}@ticketrush.dev`;

    await page.goto('/register');
    await page.getByLabel('Họ tên').fill('E2E Tester');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Mật khẩu (tối thiểu 8 ký tự)', { exact: true }).fill('Password123!');
    await page.getByRole('button', { name: 'Đăng ký' }).click();

    await expect(page).toHaveURL('/');

    await openBookableShowtime(page, 2);

    // Pick 2 available seats
    const availableSeats = page.locator('button[data-status="AVAILABLE"]:not([disabled])');
    await expect(availableSeats.first()).toBeVisible();
    await availableSeats.nth(0).click();
    await availableSeats.nth(1).click();

    await page.getByRole('button', { name: 'Giữ chỗ' }).click();
    await expect(page).toHaveURL(/\/checkout\//);

    await page.getByRole('button', { name: 'Thanh toán' }).click();
    await expect(page.getByText('Đặt vé thành công!')).toBeVisible();
    const movieTitle = await page.getByRole('heading', { level: 2 }).textContent();
    await page.getByRole('link', { name: 'Xem vé của tôi' }).click();
    await expect(page.getByText(movieTitle, { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Xem vé QR' }).click();
    await expect(page).toHaveURL(/\/tickets\//);
    await expect(page.getByRole('heading', { name: movieTitle })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('img', { name: 'Mã QR vé xem phim' })).toBeVisible();
  });

  test('seat contention: two browsers race for the same seat, only one wins', async ({
    browser,
  }) => {
    const ctx1 = await browser.newContext();
    const ctx2 = await browser.newContext();
    const page1 = await ctx1.newPage();
    const page2 = await ctx2.newPage();

    const registerUser = async (page, suffix) => {
      await page.goto('/register');
      await page.getByLabel('Họ tên').fill(`User ${suffix}`);
      await page.getByLabel('Email').fill(`race-${Date.now()}-${suffix}@ticketrush.dev`);
      await page.getByLabel('Mật khẩu (tối thiểu 8 ký tự)', { exact: true }).fill('Password123!');
      await page.getByRole('button', { name: 'Đăng ký' }).click();
      await expect(page).toHaveURL('/');
    };

    await Promise.all([registerUser(page1, '1'), registerUser(page2, '2')]);

    const showtimeHref = await openBookableShowtime(page1, 1);
    await page2.goto(showtimeHref);

    const seat1 = page1.locator('button[data-status="AVAILABLE"]:not([disabled])').first();
    const seatId = await seat1.getAttribute('data-seat-id');

    await page1.locator(`button[data-seat-id="${seatId}"]`).click();
    await page2.locator(`button[data-seat-id="${seatId}"]`).click();

    const clients = [page1, page2];
    let releaseRequests;
    const bothRequested = new Promise((resolve) => { releaseRequests = resolve; });
    let requestCount = 0;
    await Promise.all(clients.map((client) => client.route('**/api/bookings', async (route) => {
      requestCount += 1;
      if (requestCount === clients.length) releaseRequests();
      await bothRequested;
      await route.continue();
    })));

    const bookingResponses = Promise.all(clients.map((client) =>
      client.waitForResponse((response) =>
        new URL(response.url()).pathname === '/api/bookings' && response.request().method() === 'POST'
      )
    ));
    await Promise.all(clients.map((client) => client.getByRole('button', { name: 'Giữ chỗ' }).click()));
    expect((await bookingResponses).map((response) => response.status()).sort()).toEqual([201, 409]);

    await expect.poll(() =>
      [page1, page2].filter((page) => new URL(page.url()).pathname.startsWith('/checkout/')).length
    ).toBe(1);

    const losingPage = [page1, page2].find((page) => new URL(page.url()).pathname.startsWith('/showtimes/'));
    await expect(losingPage.getByRole('button', { name: 'Giữ chỗ' })).toBeDisabled();

    await ctx1.close();
    await ctx2.close();
  });
});
