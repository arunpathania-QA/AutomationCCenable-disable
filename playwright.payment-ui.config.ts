import { defineConfig, devices } from '@playwright/test';
import { loadPaymentUiEnvironment } from './utils/payment-ui-environment';
import { requireBaseUrl } from './utils/load-env';

// This config is Preview 8 only — ignore a stale TEST_ENV=support from the shell.
process.env.TEST_ENV = 'preview8';

loadPaymentUiEnvironment();

/** Payment UI tests — default TEST_ENV=preview8 (env/preview8.env). */
export default defineConfig({
  testDir: './tests/PaymentUiTest',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report/payment-ui' }],
    ['./reporters/qa-html-reporter.ts'],
  ],
  use: {
    baseURL: requireBaseUrl(),
    actionTimeout: 15_000,
    navigationTimeout: 45_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'on',
  },
  projects: [
    {
      name: 'payment-ui-preview8-chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});