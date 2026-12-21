import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { PrismaClient } from '@prisma/client';

test('a viewer can review a completed screening and see the review on the film', async ({
  page,
}) => {
  const prisma = new PrismaClient();
  const email = `review-${randomUUID()}@example.test`;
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
  } finally {
    await prisma.user.deleteMany({ where: { email } });
    await prisma.$disconnect();
  }
});
