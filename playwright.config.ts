import { defineConfig, devices } from '@playwright/test';

/** `wrangler pages dev` serves dist/ the way Cloudflare Pages does, applying dist/_headers. */
const PAGES_PORT = 8788;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4321',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /headers\.spec\.ts/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testIgnore: /headers\.spec\.ts/ },
    {
      name: 'headers',
      testMatch: /headers\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${PAGES_PORT}` },
    },
    {
      name: 'headers-webkit',
      testMatch: /headers\.spec\.ts/,
      use: { ...devices['Desktop Safari'], baseURL: `http://127.0.0.1:${PAGES_PORT}` },
    },
  ],
  // Started in order: the first builds dist/ (including dist/_headers), the second serves it.
  webServer: [
    {
      command: 'npm run build && npm run preview -- --port 4321',
      port: 4321,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      // No analytics beacon in the test build, even if the shell has a token: the privacy loop expects no third-party request.
      env: { PUBLIC_CF_BEACON_TOKEN: '' },
    },
    {
      command: `npx wrangler pages dev dist --port ${PAGES_PORT} --ip 127.0.0.1`,
      url: `http://127.0.0.1:${PAGES_PORT}/`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { WRANGLER_SEND_METRICS: 'false' },
    },
  ],
});
