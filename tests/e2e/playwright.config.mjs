// E2E pack for the public website. Run: npm run e2e (builds nothing: run ./build.sh first; CI does).
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT || 4173);
const CI = process.env.CI === 'true';

// iPhone screens (most of the site's visitors): the iPhone user agent, touch, mobile viewport rules and DPR 3. Chromium
// everywhere; WebKit (Safari's engine) too in CI, where its system libraries are installed.
const IPHONE = { isMobile: true, hasTouch: true, deviceScaleFactor: 3, userAgent: devices['iPhone 15'].userAgent };
// On WebKit, only what Safari users touch: phone layout, booking form, quote and its cars, brand and header.
const WEBKIT_SPECS = /(phone|booking|quote|brand|cars)\.spec\.mjs$/;
const PHONES = [['iphone-se', 375, 667], ['iphone-15', 393, 852]];
const iphones = PHONES.flatMap(([name, width, height]) => [
  { name, use: { ...IPHONE, viewport: { width, height } } },
  ...(CI ? [{ name: `${name}-webkit`, testMatch: WEBKIT_SPECS, use: { ...IPHONE, viewport: { width, height }, browserName: 'webkit' } }] : []),
]);

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.mjs/,
  fullyParallel: true,
  forbidOnly: CI,
  retries: 0, // a flaky test is a bug: fix it, don't retry it
  outputDir: 'test-results',
  reporter: CI ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]] : 'list',
  timeout: 60_000,
  use: {
    baseURL: `http://127.0.0.1:${PORT}/black-crown-website/docs/`,
    browserName: 'chromium',
    // Locally (containers without user namespaces) chromium's sandbox can't start; CI keeps it on.
    launchOptions: CI ? {} : { chromiumSandbox: false },
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
    ...iphones,
  ],
  webServer: {
    command: 'node server.mjs',
    url: `http://127.0.0.1:${PORT}/black-crown-website/docs/index.html`,
    reuseExistingServer: !CI,
    env: { E2E_PORT: String(PORT) },
  },
});
