import { expect, test } from '@playwright/test';

test.describe('TicketRush Cinema E2E', () => {
  test('golden path: register, browse movie, pick 2 seats, hold, pay, and view QR ticket', async ({
    page,
  }) => {
    const email = `e2e-${Date.now()}@ticketrush.dev`;

    await page.goto('/register');
    await page.getByLabel('Họ tên').fill('E2E Tester');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(/Mật khẩu/).fill('Password123!');
    await page.getByRole('button', { name: 'Đăng ký' }).click();

    await expect(page).toHaveURL('/');

    // Go to movies and pick the first now_showing movie
    await page.goto('/movies?status=now_showing');
    const firstMovie = page.locator('a[href^="/movies/"]').first();
    await firstMovie.click();

    // Pick first available showtime
    const firstSlot = page.locator('a[href^="/showtimes/"]').first();
    await firstSlot.click();

    // Pick 2 available seats
    const availableSeats = page.locator('button[data-status="AVAILABLE"]:not([disabled])');
    await expect(availableSeats.first()).toBeVisible();
    await availableSeats.nth(0).click();
    await availableSeats.nth(1).click();

    await page.getByRole('button', { name: 'Giữ chỗ' }).click();
    await expect(page).toHaveURL(/\/checkout\//);

    await page.getByRole('button', { name: 'Thanh toán' }).click();
    await expect(page.getByText('Đặt vé thành công!')).toBeVisible();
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
      await page.getByLabel(/Mật khẩu/).fill('Password123!');
      await page.getByRole('button', { name: 'Đăng ký' }).click();
      await expect(page).toHaveURL('/');
    };

    await Promise.all([registerUser(page1, '1'), registerUser(page2, '2')]);

    await page1.goto('/movies?status=now_showing');
    await page1.locator('a[href^="/movies/"]').first().click();
    const showtimeHref = await page1.locator('a[href^="/showtimes/"]').first().getAttribute('href');

    await Promise.all([page1.goto(showtimeHref), page2.goto(showtimeHref)]);

    const seat1 = page1.locator('button[data-status="AVAILABLE"]:not([disabled])').first();
    const seatId = await seat1.getAttribute('data-seat-id');

    await page1.locator(`button[data-seat-id="${seatId}"]`).click();
    await page2.locator(`button[data-seat-id="${seatId}"]`).click();

    await Promise.all([
      page1.getByRole('button', { name: 'Giữ chỗ' }).click(),
      page2.getByRole('button', { name: 'Giữ chỗ' }).click(),
    ]);

    const results = await Promise.all([
      page1.waitForURL(/\/checkout\//).then(() => 'checkout').catch(() => 'conflict'),
      page2.waitForURL(/\/checkout\//).then(() => 'checkout').catch(() => 'conflict'),
    ]);

    expect(results.filter((r) => r === 'checkout')).toHaveLength(1);

    await ctx1.close();
    await ctx2.close();
  });
});
