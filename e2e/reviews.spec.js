import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { PrismaClient } from '@prisma/client';

test('a viewer can review a completed screening and see the review on the film', async ({
  page, browser,
}) => {
  const prisma = new PrismaClient();
  const email = `review-${randomUUID()}@example.test`;
  const adminEmail = `admin-${email}`;
  try {
    await page.goto('/register');
    await page.getByLabel('Họ tên').fill('Người xem thử');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Mật khẩu (tối thiểu 8 ký tự)', { exact: true }).fill('Password123!');
    await page.getByRole('button', { name: 'Đăng ký', exact: true }).click();
    await expect(page).toHaveURL('/');
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const showtime = await prisma.showtime.findFirstOrThrow({
      where: { endsAt: { lt: new Date() }, status: 'SCHEDULED' },
      include: { movie: true },
    });
    const eligibility = page.waitForResponse(
      (response) => new URL(response.url()).pathname.endsWith('/reviews/eligibility')
    );
    await page.goto(`/movies/${showtime.movie.slug}`);
    expect(await (await eligibility).json()).toMatchObject({ eligible: false });
    await expect(page.getByRole('button', { name: 'Viết đánh giá' })).toHaveCount(0);
    await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        showtimeId: showtime.id,
        status: 'CONFIRMED',
        totalAmount: 90000,
      },
    });
    await page.goto(`/movies/${showtime.movie.slug}`);
    await page.getByRole('button', { name: 'Viết đánh giá' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: '5 sao', exact: true }).click();
    const content = 'Phim có nhịp kể và âm thanh rất tốt.';
    await dialog.locator('textarea').fill(content);
    await dialog.getByRole('button', { name: 'Gửi đánh giá' }).click();
    await expect(page.getByText(content, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Viết đánh giá' })).toHaveCount(0);
    await prisma.user.create({
      data: { email: adminEmail, name: 'QA Admin', role: 'ADMIN', passwordHash: user.passwordHash },
    });
    const admin = await browser.newPage({ baseURL: new URL(page.url()).origin });
    try {
      await admin.goto('/login');
      await admin.getByLabel('Email').fill(adminEmail);
      await admin.getByLabel('Mật khẩu', { exact: true }).fill('Password123!');
      await admin.getByRole('button', { name: 'Đăng nhập' }).click();
      await expect(admin).toHaveURL(/\/admin$/);
      await admin.getByRole('button', { name: 'Phim', exact: true }).click();
      const catalog = admin.locator('div').filter({
        has: admin.getByRole('heading', { name: 'Danh mục phim', exact: true }),
      }).filter({ has: admin.getByRole('button', { name: 'Sửa phim', exact: true }) });
      const rows = catalog.last().locator('ul > li');
      await expect(rows.nth(1)).toBeVisible();
      const ageOffsets = await rows.evaluateAll((items) =>
        items.map((item) => item.querySelector(':scope > span').getBoundingClientRect().left)
      );
      expect(new Set(ageOffsets).size).toBe(1);
      await expect(rows.first().locator('..')).toHaveCSS('scrollbar-width', 'thin');
      await admin.getByRole('button', { name: 'Đánh giá', exact: true }).click();
      const movieGroup = admin.locator('section').filter({
        has: admin.getByRole('heading', { name: showtime.movie.title, exact: true }),
      }).filter({ hasText: content });
      await expect(movieGroup.getByText(content, { exact: true })).toBeVisible();
    } finally {
      await admin.context().close();
    }
  } finally {
    await prisma.user.deleteMany({ where: { email: { in: [email, adminEmail] } } });
    await prisma.$disconnect();
  }
});
