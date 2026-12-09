import { defineConfig, devices } from '@playwright/test';
import { loadPaymentUiEnvironment } from './utils/payment-ui-environment';
import { requireBaseUrl } from './utils/load-env';

process.env.TEST_ENV = process.env.TEST_ENV?.trim() || 'preview8';
loadPaymentUiEnvironment();

/** Admin event creation only (no registrant registration). */
export default defineConfig({
  testDir: './tests/Admin',
  testMatch: /event-creation\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 600_000,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/event-creation' }]],
  use: {
    baseURL: requireBaseUrl(),
    actionTimeout: 15_000,
    navigationTimeout: 45_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'on',
    ...devices['Desktop Chrome'],
  },
});