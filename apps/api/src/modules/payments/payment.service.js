import { AppError } from '../../lib/errors.js';
import { chargeMockGateway } from './mock-gateway.js';

/**
 * Create PaymentService with row-level locking and idempotency support.
 * @param {object} deps
 * @param {import('@prisma/client').PrismaClient} deps.prisma
 * @param {ReturnType<import('../bookings/seat-hold.service.js').createSeatHoldService>} deps.seatHoldService
 * @param {{ publishSeatUpdate?: (showtimeId: string, seatIds: string[], status: string) => Promise<void> }} [deps.realtimePublisher]
 */
export function createPaymentService({ prisma, seatHoldService, realtimePublisher = {} }) {
  return {
    /**
     * Pay for a PENDING booking idempotently using SELECT ... FOR UPDATE.
     * @param {object} input
     * @param {string} input.bookingId
     * @param {string} input.userId
     * @param {string} input.idempotencyKey
     * @param {'success' | 'fail'} [input.simulate='success']
     */
    async payBooking({ bookingId, userId, idempotencyKey, simulate = 'success' }) {
      const now = new Date();

      const txResult = await prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw`
          SELECT id, "userId", "showtimeId", status, "totalAmount", "expiresAt"
          FROM "Booking"
          WHERE id = ${bookingId}::uuid
          FOR UPDATE
        `;

        const booking = rows[0];
        if (!booking) {
          throw new AppError('NOT_FOUND', 404, 'Booking not found');
        }

        if (booking.userId !== userId) {
          throw new AppError('FORBIDDEN', 403, 'You do not own this booking');
        }

        const existingPayment = await tx.payment.findUnique({
          where: {
            bookingId_idempotencyKey: {
              bookingId,
              idempotencyKey,
            },
          },
          select: {
            id: true,
            amount: true,
            status: true,
            idempotencyKey: true,
            createdAt: true,
          },
        });

        if (existingPayment) {
          if (existingPayment.status === 'FAILED') {
            throw new AppError('PAYMENT_FAILED', 402, 'Payment failed');
          }
          return {
            outcome: 'REPLAY',
            booking: {
              id: booking.id,
              status: booking.status,
              totalAmount: booking.totalAmount,
              expiresAt: booking.expiresAt,
            },
            payment: existingPayment,
          };
        }

        if (booking.status === 'CONFIRMED') {
          throw new AppError('ALREADY_PAID', 409, 'Booking is already paid');
        }

        if (booking.status === 'CANCELLED' || booking.status === 'EXPIRED') {
          throw new AppError('BOOKING_NOT_PENDING', 409, `Booking is ${booking.status}`);
        }

        if (booking.expiresAt && new Date(booking.expiresAt) <= now) {
          const activeSeats = await tx.bookingSeat.findMany({
            where: { bookingId, isActive: true },
            select: { seatId: true },
          });
          await tx.booking.update({
            where: { id: bookingId },
            data: { status: 'EXPIRED' },
          });
          await tx.bookingSeat.updateMany({
            where: { bookingId, isActive: true },
            data: { isActive: false },
          });
          return {
            outcome: 'EXPIRED',
            showtimeId: booking.showtimeId,
            seatIds: activeSeats.map((s) => s.seatId),
          };
        }

        const [showtime] = await tx.$queryRaw`
          SELECT status FROM "Showtime" WHERE id = ${booking.showtimeId}::uuid FOR SHARE
        `;
        if (showtime?.status !== 'SCHEDULED') {
          throw new AppError('BOOKING_CLOSED', 409, 'Suất chiếu đã đóng đặt vé');
        }

        const gatewayRes = await chargeMockGateway({
          amount: booking.totalAmount,
          simulate,
        });

        if (!gatewayRes.ok) {
          await tx.payment.create({
            data: {
              bookingId,
              amount: booking.totalAmount,
              status: 'FAILED',
              idempotencyKey,
            },
          });
          return { outcome: 'FAILED' };
        }

        const payment = await tx.payment.create({
          data: {
            bookingId,
            amount: booking.totalAmount,
            status: 'SUCCEEDED',
            idempotencyKey,
          },
          select: {
            id: true,
            amount: true,
            status: true,
            idempotencyKey: true,
            createdAt: true,
          },
        });

        const updatedBooking = await tx.booking.update({
          where: { id: bookingId },
          data: {
            status: 'CONFIRMED',
            expiresAt: null,
          },
          select: {
            id: true,
            status: true,
            totalAmount: true,
            expiresAt: true,
          },
        });

        const activeSeats = await tx.bookingSeat.findMany({
          where: { bookingId, isActive: true },
          select: { seatId: true },
        });

        return {
          outcome: 'SUCCEEDED',
          showtimeId: booking.showtimeId,
          seatIds: activeSeats.map((s) => s.seatId),
          booking: updatedBooking,
          payment,
        };
      });

      if (txResult.outcome === 'EXPIRED') {
        if (txResult.seatIds.length > 0) {
          await seatHoldService.releaseSeats(txResult.showtimeId, txResult.seatIds, bookingId);
          await realtimePublisher.publishSeatUpdate?.(
            txResult.showtimeId,
            txResult.seatIds,
            'AVAILABLE'
          );
        }
        throw new AppError('BOOKING_EXPIRED', 410, 'Booking has expired');
      }

      if (txResult.outcome === 'FAILED') {
        throw new AppError('PAYMENT_FAILED', 402, 'Payment failed');
      }

      if (txResult.outcome === 'SUCCEEDED' && txResult.seatIds.length > 0) {
        await seatHoldService.releaseSeats(txResult.showtimeId, txResult.seatIds, bookingId);
        await realtimePublisher.publishSeatUpdate?.(txResult.showtimeId, txResult.seatIds, 'SOLD');
      }

      return {
        booking: txResult.booking,
        payment: txResult.payment,
      };
    },
  };
}
