const periodSettings = {
  day: { count: 30, step: '1 day' },
  month: { count: 12, step: '1 month' },
  year: { count: 5, step: '1 year' },
};

export function getSalesHistory(prisma, period) {
  const { count, step } = periodSettings[period];

  // Prisma stores payment timestamps in UTC. Group them by the local calendar.
  return prisma.$queryRaw`
    WITH bounds AS (
      SELECT date_trunc(${period}, now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AS current_bucket,
             ${step}::interval AS step
    ),
    calendar AS (
      SELECT generate_series(current_bucket - (${count}::int - 1) * step, current_bucket, step) AS bucket
      FROM bounds
    ),
    sales AS (
      SELECT date_trunc(${period},
               (p."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh') AS bucket,
             SUM(p.amount)::double precision AS revenue,
             SUM(seats.count)::double precision AS "ticketsSold"
      FROM "Payment" p
      CROSS JOIN LATERAL (
        SELECT count(*) AS count
        FROM "BookingSeat" bs
        WHERE bs."bookingId" = p."bookingId" AND bs."isActive"
      ) seats
      WHERE p.status = 'SUCCEEDED'
        AND p."createdAt" >= ((SELECT min(bucket) FROM calendar)
          AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'UTC'
        AND p."createdAt" <= now() AT TIME ZONE 'UTC'
      GROUP BY 1
    )
    SELECT to_char(calendar.bucket, 'YYYY-MM-DD') AS date,
           COALESCE(sales.revenue, 0) AS revenue,
           COALESCE(sales."ticketsSold", 0) AS "ticketsSold"
    FROM calendar LEFT JOIN sales USING (bucket)
    ORDER BY calendar.bucket
  `;
}
