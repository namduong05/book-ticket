import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/ui/index.js';
import { apiFetch } from '../../lib/api.js';

const periods = {
  day: { label: 'Ngày', range: '30 ngày gần nhất' },
  month: { label: 'Tháng', range: '12 tháng gần nhất' },
  year: { label: 'Năm', range: '5 năm gần nhất' },
};
const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const number = new Intl.NumberFormat('vi-VN');
const compact = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 });

function formatBucket(date, period) {
  const [year, month, day] = date.split('-');
  if (period === 'year') return year;
  if (period === 'month') return `${month}/${year}`;
  return `${day}/${month}`;
}

export function AdminSalesCharts({ userId }) {
  const [period, setPeriod] = useState('day');
  const history = useQuery({
    queryKey: ['admin-sales-history', userId, period],
    queryFn: ({ signal }) => apiFetch(`/api/admin/sales-history?period=${period}`, { signal }),
  });
  const points = history.data?.points || [];
  const revenue = points.reduce((sum, point) => sum + point.revenue, 0);
  const tickets = points.reduce((sum, point) => sum + point.ticketsSold, 0);

  return (
    <section aria-labelledby="sales-heading" className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="sales-heading" className="text-xl font-semibold">
            Thống kê bán vé
          </h2>
          <p className="text-sm text-subtle">{periods[period].range} · Giờ Việt Nam</p>
        </div>
        <div role="group" aria-label="Kỳ thống kê" className="flex gap-2">
          {Object.entries(periods).map(([value, { label }]) => (
            <Button
              key={value}
              size="sm"
              variant={period === value ? 'primary' : 'secondary'}
              aria-pressed={period === value}
              onClick={() => setPeriod(value)}
            >
              {label}
            </Button>
          ))}
        </div>
      </header>
      {history.isPending && <p role="status">Đang tải thống kê bán vé…</p>}
      {history.isError && (
        <div className="flex flex-wrap items-center gap-3" role="alert">
          <p>Không thể tải thống kê bán vé.</p>
          <Button variant="secondary" onClick={() => history.refetch()}>
            Thử lại
          </Button>
        </div>
      )}
      {history.isSuccess && (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <SalesChart
              title="Doanh thu (VND)"
              total={currency.format(revenue)}
              points={points}
              metric="revenue"
              period={period}
              formatValue={currency.format}
            />
            <SalesChart
              title="Vé đã bán"
              total={number.format(tickets)}
              points={points}
              metric="ticketsSold"
              period={period}
              formatValue={(value) => `${number.format(value)} vé`}
            />
          </div>
          {revenue === 0 && tickets === 0 && (
            <p className="text-sm text-subtle">
              Chưa có giao dịch thanh toán thành công trong kỳ này.
            </p>
          )}
          <details className="rounded-2xl border border-outline bg-panel p-4">
            <summary className="cursor-pointer text-sm font-semibold">Xem dữ liệu chi tiết</summary>
            <table className="mt-3 w-full text-left text-sm">
              <thead className="text-subtle">
                <tr>
                  <th scope="col">Thời gian</th>
                  <th scope="col">Doanh thu</th>
                  <th scope="col">Vé đã bán</th>
                </tr>
              </thead>
              <tbody>
                {points.map((point) => (
                  <tr key={point.date} className="border-t border-outline">
                    <td className="py-2">{formatBucket(point.date, period)}</td>
                    <td>{currency.format(point.revenue)}</td>
                    <td>{number.format(point.ticketsSold)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}

function SalesChart({ title, total, points, metric, period, formatValue }) {
  const width = 520;
  const left = 56;
  const bottom = 175;
  const top = 16;
  const plotWidth = width - left - 24;
  const slot = plotWidth / Math.max(points.length, 1);
  const maxValue = Math.max(1, ...points.map((point) => point[metric]));
  const step = Math.ceil(maxValue / 3);
  const y = (value) => bottom - (value / (3 * step)) * (bottom - top);
  const coordinates = points.map((point, index) => ({
    ...point,
    x: left + (index + 0.5) * slot,
    y: y(point[metric]),
  }));
  const bar = metric === 'revenue';
  const labelEvery = Math.ceil(points.length / 5);

  return (
    <figure className="min-w-0 rounded-2xl border border-outline bg-panel p-4">
      <figcaption>
        <h3 className="text-sm text-subtle">{title}</h3>
        <p className="mt-1 text-2xl font-bold">{total}</p>
      </figcaption>
      <svg
        viewBox={`0 0 ${width} 204`}
        className="mt-3 w-full"
        role="img"
        aria-label={`Biểu đồ ${title.toLowerCase()} theo ${periods[period].label.toLowerCase()}`}
      >
        {[0, 1, 2, 3].map((tick) => (
          <g key={tick}>
            <line
              x1={left}
              x2={width - 24}
              y1={y(tick * step)}
              y2={y(tick * step)}
              stroke="var(--color-outline)"
            />
            <text
              x={left - 8}
              y={y(tick * step)}
              dy=".35em"
              textAnchor="end"
              fill="var(--color-subtle)"
              fontSize="12"
            >
              {compact.format(tick * step)}
            </text>
          </g>
        ))}
        {!bar && (
          <polyline
            points={coordinates.map((point) => `${point.x},${point.y}`).join(' ')}
            fill="none"
            stroke="var(--color-chart-line)"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        )}
        {coordinates.map((point, index) => (
          <g key={point.date}>
            {bar ? (
              <rect
                x={point.x - slot * 0.32}
                y={point.y}
                width={slot * 0.64}
                height={bottom - point.y}
                rx="2"
                fill="#F5B301"
              >
                <title>
                  {formatBucket(point.date, period)} · {formatValue(point[metric])}
                </title>
              </rect>
            ) : (
              <circle cx={point.x} cy={point.y} r="3" fill="var(--color-chart-line)">
                <title>
                  {formatBucket(point.date, period)} · {formatValue(point[metric])}
                </title>
              </circle>
            )}
            {(index % labelEvery === 0 || index === coordinates.length - 1) &&
              (index === coordinates.length - 1 ||
                coordinates.length - 1 - index >= labelEvery / 2) && (
                <text x={point.x} y={bottom + 20} textAnchor="middle" fill="var(--color-subtle)" fontSize="11">
                  {formatBucket(point.date, period)}
                </text>
              )}
          </g>
        ))}
      </svg>
    </figure>
  );
}
