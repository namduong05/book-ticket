import { test } from '@playwright/test';
import { prepareCinemaPages } from './cinema-pages.js';

const viewports = [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];

test('capture main pages across viewports', async ({ page }) => {
  test.setTimeout(120_000);
  const { pages, cleanup } = await prepareCinemaPages(page.request, { signedIn: true });
  try {
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      for (const { name, path } of pages) {
        await page.goto(path, { waitUntil: 'networkidle' });
        await page.screenshot({
          path: `docs/screenshots/${name}-${viewport.width}.png`,
          fullPage: false,
        });
      }
    }
  } finally {
    await cleanup();
  }
});
