import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect } from '@playwright/test';

export async function prepareCinemaPages(request, { signedIn = false } = {}) {
  const prisma = new PrismaClient();
  let email;
  try {
    const showtime = await prisma.showtime.findFirstOrThrow({
      where: { status: 'SCHEDULED', startsAt: { gt: new Date(Date.now() + 20 * 60_000) } },
      include: { movie: true, hall: { include: { cinema: true, seats: { take: 2 } } } },
    });
    const pages = [
      { name: 'home', path: '/' },
      { name: 'movies', path: '/movies' },
      { name: 'movie-detail', path: `/movies/${showtime.movie.slug}` },
      { name: 'cinemas', path: '/cinemas' },
      { name: 'cinema-detail', path: `/cinemas/${showtime.hall.cinema.slug}` },
      { name: 'seat-map', path: `/showtimes/${showtime.id}` },
      { name: 'login', path: '/login' },
    ];
    if (signedIn) {
      email = `qa-${randomUUID()}@example.test`;
      const password = 'QaPassword123!';
      const data = { email, password, name: 'Kiểm thử giao diện' };
      expect((await request.post('/api/auth/register', { data })).ok()).toBeTruthy();
      expect((await request.post('/api/auth/login', { data })).ok()).toBeTruthy();
      const user = await prisma.user.findUniqueOrThrow({ where: { email } });
      const [confirmed, pending] = await Promise.all(['CONFIRMED', 'PENDING'].map((status, index) =>
        prisma.booking.create({ data: {
          id: randomUUID(), userId: user.id, showtimeId: showtime.id, status, totalAmount: 90000,
          expiresAt: status === 'PENDING' ? new Date(Date.now() + 600_000) : null,
          bookingSeats: { create: { showtimeId: showtime.id, seatId: showtime.hall.seats[index].id, price: 90000, isActive: false } },
        } })
      ));
      pages.push(
        { name: 'checkout', path: `/checkout/${pending.id}` },
        { name: 'tickets', path: '/tickets' },
        { name: 'ticket-qr', path: `/tickets/${confirmed.id}` }
      );
    }
    return {
      pages,
      cleanup: async () => {
        if (email) {
          await request.post('/api/auth/logout');
          await prisma.user.deleteMany({ where: { email } });
        }
        await prisma.$disconnect();
      },
    };
  } catch (error) {
    if (email) await prisma.user.deleteMany({ where: { email } });
    await prisma.$disconnect();
    throw error;
  }
}
