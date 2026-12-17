import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../apps/web/public/seed');

const MOVIES = [
  { slug: 'anh-trang-cuoi-cung', title: 'Ánh Trăng Cuối Cùng', genre: 'Tâm lý · Lãng mạn', c1: '#1E1B4B', c2: '#E11D48' },
  { slug: 'biet-doi-sao-hoa', title: 'Biệt Đội Sao Hỏa', genre: 'Hành động · Viễn tưởng', c1: '#0F172A', c2: '#EA580C' },
  { slug: 'than-chet-tap-su', title: 'Thần Chết Tập Sự', genre: 'Hài · Giả tưởng', c1: '#18181B', c2: '#9333EA' },
  { slug: 'duong-dua-gio', title: 'Đường Đua Gió', genre: 'Hành động · Thể thao', c1: '#064E3B', c2: '#F59E0B' },
  { slug: 'tieng-vong-rung-sau', title: 'Tiếng Vọng Rừng Sâu', genre: 'Kinh dị · Bí ẩn', c1: '#090D16', c2: '#991B1B' },
  { slug: 'nhung-ngay-nang-ha', title: 'Những Ngày Nắng Hạ', genre: 'Gia đình · Hoạt hình', c1: '#0369A1', c2: '#FBBF24' },
  { slug: 'mat-ma-phuong-dong', title: 'Mật Mã Phương Đông', genre: 'Trinh thám · Hành động', c1: '#111827', c2: '#0D9488' },
  { slug: 'ban-giao-huong-im-lang', title: 'Bản Giao Hưởng Im Lặng', genre: 'Âm nhạc · Chính kịch', c1: '#312E81', c2: '#EC4899' },
  { slug: 'thanh-pho-khong-ngu', title: 'Thành Phố Không Ngủ', genre: 'Tội phạm · Giật gân', c1: '#1F2937', c2: '#DC2626' },
  { slug: 'vuon-sao-bang-nho', title: 'Vườn Sao Băng Nhỏ', genre: 'Phiêu lưu · Gia đình', c1: '#1E3A8A', c2: '#38BDF8' },
  { slug: 'ky-uc-bien-xanh', title: 'Ký Ức Biển Xanh', genre: 'Tài liệu · Thiên nhiên', c1: '#0C4A6E', c2: '#10B981' },
  { slug: 'dem-trang-o-da-lat', title: 'Đêm Trắng Ở Đà Lạt', genre: 'Lãng mạn · Bí ẩn', c1: '#27272A', c2: '#F5B301' },
];

const CINEMAS = [
  { slug: 'starlight-hoan-kiem', name: 'Starlight Hoàn Kiếm', city: 'Hà Nội', c1: '#18181B', c2: '#F5B301' },
  { slug: 'aurora-cau-giay', name: 'Aurora Cầu Giấy', city: 'Hà Nội', c1: '#0F172A', c2: '#38BDF8' },
  { slug: 'lumiere-quan-1', name: 'Lumière Quận 1', city: 'TP.HCM', c1: '#1E1B4B', c2: '#F59E0B' },
  { slug: 'horizon-thu-duc', name: 'Horizon Thủ Đức', city: 'TP.HCM', c1: '#064E3B', c2: '#34D399' },
];

function escapeXml(str) {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function makeSvg({ width, height, c1, c2, title, subtitle }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${c1}" />
      <stop offset="100%" stop-color="${c2}" />
    </linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#g)" />
  <rect x="0" y="${Math.round(height * 0.62)}" width="100%" height="${Math.round(height * 0.38)}" fill="rgba(11,13,18,0.68)" />
  <text x="${Math.round(width * 0.08)}" y="${Math.round(height * 0.78)}" fill="#F3F4F8" font-family="sans-serif" font-weight="700" font-size="${Math.round(width * 0.065)}">${escapeXml(title)}</text>
  <text x="${Math.round(width * 0.08)}" y="${Math.round(height * 0.87)}" fill="#F5B301" font-family="sans-serif" font-weight="500" font-size="${Math.round(width * 0.036)}">${escapeXml(subtitle)}</text>
</svg>
`;
}

export function generateSeedAssets() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  for (const m of MOVIES) {
    fs.writeFileSync(
      path.join(OUT_DIR, `${m.slug}-poster.svg`),
      makeSvg({ width: 400, height: 600, c1: m.c1, c2: m.c2, title: m.title, subtitle: m.genre }),
      'utf8'
    );
    fs.writeFileSync(
      path.join(OUT_DIR, `${m.slug}-backdrop.svg`),
      makeSvg({ width: 1280, height: 720, c1: m.c1, c2: m.c2, title: m.title, subtitle: m.genre }),
      'utf8'
    );
  }

  for (const c of CINEMAS) {
    fs.writeFileSync(
      path.join(OUT_DIR, `${c.slug}.svg`),
      makeSvg({ width: 1280, height: 720, c1: c.c1, c2: c.c2, title: c.name, subtitle: c.city }),
      'utf8'
    );
  }
}

generateSeedAssets();
console.log(`Generated ${MOVIES.length * 2 + CINEMAS.length} SVG assets in ${OUT_DIR}`);
