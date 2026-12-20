// E2E pack for the public website. Run: npm run e2e (builds nothing: run ./build.sh first; CI does).
import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT || 4173);
const CI = process.env.CI === 'true';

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
  ],
  webServer: {
    command: 'node server.mjs',
    url: `http://127.0.0.1:${PORT}/black-crown-website/docs/index.html`,
    reuseExistingServer: !CI,
    env: { E2E_PORT: String(PORT) },
  },
});
