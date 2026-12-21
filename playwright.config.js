import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/setup.js',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  use: {
    baseURL: 'http://localhost:5176',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'node apps/api/src/server.js',
      env: { PORT: '3003', HOLD_TTL_SECONDS: '300', CORS_ORIGIN: 'http://localhost:5176' },
      url: 'http://localhost:3003/health',
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: 'node ../../node_modules/vite/bin/vite.js --port 5176',
      cwd: 'apps/web',
      env: { BOOKTICKETS_API_PROXY: 'http://localhost:3003' },
      url: 'http://localhost:5176',
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
