import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { prepareCinemaPages } from './cinema-pages.js';

const viewports = [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];

for (const viewport of viewports) {
  test(`main pages at ${viewport.width}px meet layout and accessibility checks`, async ({ page }) => {
    test.setTimeout(90_000);
    const { pages, cleanup } = await prepareCinemaPages(page.request, { signedIn: true });
    try {
      await page.setViewportSize(viewport);
      const consoleErrors = [];
      page.on('pageerror', (error) => consoleErrors.push(error.message));
      page.on('console', (message) => {
        if (message.type() !== 'error') return;
        if (message.location().url.endsWith('/api/auth/refresh') && message.text().includes('401')) return;
        consoleErrors.push(message.text());
      });
      for (const { name, path } of pages) {
        await test.step(name, async () => {
          await page.goto(path, { waitUntil: 'networkidle' });
          await expect(page).toHaveURL(new RegExp(`${path}$`));
          expect.soft(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
          expect.soft(consoleErrors.splice(0)).toEqual([]);
          const results = await new AxeBuilder({ page }).analyze();
          expect.soft(results.violations.filter(({ impact }) => ['serious', 'critical'].includes(impact))
            .map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) }))).toEqual([]);
        });
      }
    } finally {
      await cleanup();
    }
  });
}
