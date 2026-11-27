import { defineConfig } from '@playwright/test';
import { describeEnvironment, getBaseUrl } from './utils/env'; // also loads the .env file
import { ACTION_TIMEOUT, DESKTOP_CHROME, HEADLESS, NAVIGATION_TIMEOUT } from './utils/browser-settings';

// One id per run. It is set in the runner before the workers start, so every worker of this run inherits it
// (see utils/login-guard.ts: a failed login is not repeated by the workers that Playwright starts afterwards).
process.env.MOL_RUN_ID ??= `${Date.now()}-${process.pid}`;

// Say once per run which environment is used (name and host only - never the user name or password).
if (!process.env.MOL_ENV_ANNOUNCED) {
  process.env.MOL_ENV_ANNOUNCED = '1';
  console.log(`MOL environment: ${describeEnvironment()} (${HEADLESS ? 'headless' : 'headed'})`);
}

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',

  // No global setup and no saved login: the tests share ONE visible browser, ONE context and ONE page,
  // and the MOL login happens once inside that page before Test 1 starts (see fixtures/base.fixture.ts).

  // The registration workflow must run in order, one test at a time.
  fullyParallel: false,
  workers: 1,
  // Never retry: a retry would run the registration test again and create a second real registration.
  retries: 0,
  forbidOnly: !!process.env.CI,

  // Registration + payment checks are slow, so allow plenty of time.
  timeout: 5 * 60 * 1000,
  // The application is sometimes slow (pages show "Loading..." for a while), so every check waits up to 30s.
  expect: { timeout: 30_000 },

  reporter: [
    ['list'],
    ['html', { outputFolder: 'reports/html', open: 'never' }],
    // Read by the Azure DevOps "Tests" tab (see azure-pipelines.yml). Test names and error text only.
    ['junit', { outputFile: 'reports/junit/results.xml' }],
  ],

  use: {
    baseURL: getBaseUrl(),
    actionTimeout: ACTION_TIMEOUT,
    navigationTimeout: NAVIGATION_TIMEOUT,
    // Visible browser locally; headless on a CI agent such as Azure DevOps (see utils/browser-settings.ts).
    // HEADLESS=true|false overrides this, and "--headed" on the command line also works.
    headless: HEADLESS,
    viewport: DESKTOP_CHROME.viewport,
    // The "screenshot / trace / video: retain-on-failure" options are not used here: they only apply to the
    // browser context that Playwright creates per test, and these tests use one shared context instead.
    // The shared session fixture attaches a screenshot and a trace on failure itself.
  },

  projects: [
    {
      name: 'chromium',
      use: DESKTOP_CHROME,
    },
  ],
});
