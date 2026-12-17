import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: 'mobile', width: 375, height: 812 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
];

const PAGES = [
  { name: 'home', path: '/' },
  { name: 'movies', path: '/movies' },
  { name: 'cinemas', path: '/cinemas' },
  { name: 'login', path: '/login' },
];

test.describe('Accessibility & Layout Checks', () => {
  for (const vp of VIEWPORTS) {
    for (const pg of PAGES) {
      test(`${pg.name} at ${vp.width}x${vp.height} has no horizontal overflow, console errors, or serious axe violations`, async ({
        page,
      }) => {
        const consoleErrors = [];
        page.on('console', (msg) => {
          if (msg.type() === 'error') consoleErrors.push(msg.text());
        });

        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto(pg.path, { waitUntil: 'networkidle' });

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(overflow).toBe(false);
        expect(consoleErrors).toEqual([]);

        const axeResults = await new AxeBuilder({ page }).analyze();
        const seriousOrCritical = axeResults.violations.filter(
          (v) => v.impact === 'serious' || v.impact === 'critical'
        );
        expect(seriousOrCritical).toEqual([]);
      });
    }
  }
});
