import { defineConfig, devices } from '@playwright/test';

// Use the real Node production build. Each test gets an empty browser profile;
// no credentials or Firebase services are needed.
const ELEMENTS_OPEN = JSON.stringify(Object.fromEntries(
  ['walls', 'doors', 'windows', 'furniture', 'entourage', 'stairs', 'columns', 'guides', 'measurements', 'annotations', 'textAnnotations', 'rooms'].map(key => [key, true]),
));

export default defineConfig({
  testDir: './tests/browser',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // Finish with reports before the job's 25-minute limit, even if a runner
  // cannot provide graphics or many workflows fail for the same reason.
  // A shard with many 3D tests took over 12 minutes on busy runners (#103).
  globalTimeout: process.env.CI ? 20 * 60_000 : undefined,
  maxFailures: process.env.CI ? 5 : undefined,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4188',
    // The Elements panel starts with its groups folded (#134). Tests that pick items from it start
    // with the top-level groups open; elements-panel.spec.ts checks the folded start itself.
    storageState: { cookies: [], origins: [{ origin: 'http://127.0.0.1:4188', localStorage: [{ name: 'o3d_elements_open', value: ELEMENTS_OPEN }] }] },
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 },
        launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
      },
    },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: [
    {
      command: 'node build/index.js',
      url: 'http://127.0.0.1:4188',
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        NODE_ENV: 'production', HOST: '127.0.0.1', PORT: '4188',
        ORIGIN: 'http://127.0.0.1:4188', PUBLIC_ENABLE_ANALYTICS: 'false',
        HANDOFF_UPLOADS_ENABLED: 'false', HANDOFF_BUCKET: '',
        BODY_SIZE_LIMIT: '2M',
        // The fork's embed specs (tests/browser/embed-*.spec.ts) frame the editor from a page of its own origin,
        // as DomusVox does under /plan.
        PUBLIC_EMBED_ALLOWED_ORIGINS: 'self',
      },
    },
    // The same build with production's settings (apphosting.yaml): sharing on, analytics not turned off,
    // no ORIGIN. The bucket does not exist; tests/browser/server-environment.spec.ts never gets as far as storage.
    {
      command: 'node build/index.js',
      url: 'http://127.0.0.1:4189',
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        NODE_ENV: 'production', HOST: '127.0.0.1', PORT: '4189',
        HANDOFF_UPLOADS_ENABLED: 'true', HANDOFF_BUCKET: 'bucket.invalid',
        ASSISTANT_SHARES_ENABLED: 'true', BODY_SIZE_LIMIT: '68M',
      },
    },
    // A self-hosted copy with embed mode on (docs/embedding-v1.md). tests/browser/embed-mode.spec.ts starts
    // its own host pages on 4199 (allowed) and 4198 (not allowed). The wildcard entry is refused at start.
    // Not 4190: Firefox and WebKit refuse that port.
    {
      command: 'node build/index.js',
      url: 'http://127.0.0.1:4191',
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        NODE_ENV: 'production', HOST: '127.0.0.1', PORT: '4191',
        PUBLIC_ENABLE_ANALYTICS: 'false', HANDOFF_UPLOADS_ENABLED: 'false', HANDOFF_BUCKET: '',
        PUBLIC_EMBED_ALLOWED_ORIGINS: 'self,http://127.0.0.1:4199,https://*.refused.test',
      },
    },
  ],
});
