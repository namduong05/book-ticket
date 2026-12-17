import { test } from '@playwright/test';

const VIEWPORTS = [
  { name: '375', width: 375, height: 812 },
  { name: '768', width: 768, height: 1024 },
  { name: '1440', width: 1440, height: 900 },
];

const PAGES = [
  { name: 'home', path: '/' },
  { name: 'movies', path: '/movies' },
  { name: 'cinemas', path: '/cinemas' },
  { name: 'login', path: '/login' },
];

test('capture screenshots across viewports', async ({ page }) => {
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const pg of PAGES) {
      await page.goto(pg.path, { waitUntil: 'networkidle' });
      await page.screenshot({
        path: `docs/screenshots/${pg.name}-${vp.name}.png`,
        fullPage: false,
      });
    }
  }
});
