import { defineConfig, devices } from '@playwright/test';

// Smoke test of the static site (#45): a few minutes at most, against the static
// build served like GitHub Pages, or against a live address with SMOKE_URL.
const live = process.env.SMOKE_URL;
const base = process.env.OPENPLAN3D_BASE_PATH ?? '';
const local = `http://127.0.0.1:4190${base}/`;

export default defineConfig({
  testDir: './tests/smoke',
  testMatch: '**/*.spec.ts',
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: live ?? local,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 },
        launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } },
    },
  ],
  webServer: live ? undefined : {
    command: `node tooling/serve-static.mjs build 4190 ${base}`,
    url: local,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
