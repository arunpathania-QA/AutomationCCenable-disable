import { defineConfig, devices } from '@playwright/test';
import { currentTestEnvironment, loadPaymentUiEnvironment } from './utils/payment-ui-environment';
import { requireBaseUrl } from './utils/load-env';

const testEnv = loadPaymentUiEnvironment();
const envLabel = currentTestEnvironment();

/** Payment UI (Event-Decouple suite). Uses env/<TEST_ENV>.env — same TEST_ENV switch as MOL (support | qa | hotfix | preview8). */
export default defineConfig({
  testDir: './tests/PaymentUiTest',
  outputDir: './test-results/payment-ui',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  timeout: 5 * 60 * 1000,
  expect: { timeout: process.env.CI ? 90_000 : 30_000 },
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: `reports/payment-ui/${testEnv}/html` }],
    ['junit', { outputFile: `reports/payment-ui/${testEnv}/junit/results.xml` }],
    ['./reporters/qa-html-reporter.ts'],
  ],
  use: {
    baseURL: requireBaseUrl(),
    actionTimeout: process.env.CI ? 90_000 : 30_000,
    navigationTimeout: process.env.CI ? 90_000 : 45_000,
    headless: process.env.HEADLESS === '0' || process.env.HEADLESS === 'false' ? false : undefined,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    {
      name: `payment-ui-${envLabel}-chromium`,
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});