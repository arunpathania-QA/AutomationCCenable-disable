import * as fs from 'fs';
import * as path from 'path';
import { test as base, expect, BrowserContext, Page } from '@playwright/test';
import { LoginPage } from '../pages/login/login.page';
import { EventRegistrationPage } from '../pages/events/event-registration.page';
import { RegistrationDetailPage } from '../pages/registration-detail/registration-detail.page';
import { MyRegistrationsPage } from '../pages/my-registrations/my-registrations.page';
import { MyTransactionsPage } from '../pages/my-transactions/my-transactions.page';
import { getBaseUrl, getEnvConfig } from '../utils/env';
import { ACTION_TIMEOUT, DESKTOP_CHROME, NAVIGATION_TIMEOUT } from '../utils/browser-settings';
import { recordLoginEvidence } from '../utils/evidence';
import { loginFailureEarlierInThisRun, recordLoginFailure } from '../utils/login-guard';

type PageFixtures = {
  loginPage: LoginPage;
  eventRegistrationPage: EventRegistrationPage;
  registrationDetailPage: RegistrationDetailPage;
  myRegistrationsPage: MyRegistrationsPage;
  myTransactionsPage: MyTransactionsPage;
  /** Runs around every test: starts a trace and, if the test fails, attaches a screenshot and the trace. */
  failureEvidence: void;
};

type SharedFixtures = {
  /** ONE browser context for the whole run (worker-scoped: created once, closed after the last test). */
  sharedContext: BrowserContext;
  /** ONE page, logged in to MOL once, used by every test of every event. */
  sharedPage: Page;
};

/** Keeps secrets out of error messages: first line only, with the username / password masked. */
function safeMessage(error: unknown, secrets: string[]): string {
  let text = error instanceof Error ? error.message.split('\n')[0] : String(error).split('\n')[0];
  for (const secret of secrets) {
    if (secret) text = text.split(secret).join('***');
  }
  return text;
}

export const test = base.extend<PageFixtures, SharedFixtures>({
  // ---------------------------------------------------------------------------
  // The shared browser session.
  //
  // `browser` is Playwright's own worker-scoped fixture: the Chromium window (visible with --headed or
  // by default, see playwright.config.ts) is opened once and stays open until the last test is done.
  // The context and page below are created from it once and are NEVER closed or recreated between tests.
  //
  // They are created by hand, so Playwright's automatic per-context recording (video / trace /
  // screenshot) is not attached to them. That is intentional: the login happens in this context, and
  // nothing may record the typed credentials. Tracing is started only AFTER the login (see
  // `failureEvidence`).
  // ---------------------------------------------------------------------------
  sharedContext: [
    async ({ browser }, use) => {
      const context = await browser.newContext({ ...DESKTOP_CHROME, baseURL: getBaseUrl() });
      context.setDefaultTimeout(ACTION_TIMEOUT);
      context.setDefaultNavigationTimeout(NAVIGATION_TIMEOUT);
      await use(context);
      await context.close();
    },
    { scope: 'worker' },
  ],

  // The one and only login. It runs the first time a test needs the page - that is, right before
  // Test 1 starts - and the page stays on the MOL home page, logged in, for all four tests.
  sharedPage: [
    async ({ sharedContext }, use) => {
      const { baseUrl, username, password } = getEnvConfig();

      // After a failed login Playwright starts a new worker for every remaining test. They must not submit the
      // credentials again (account throttling), so they stop here.
      const earlier = loginFailureEarlierInThisRun();
      if (earlier) {
        throw new Error(
          `MOL login already failed earlier in this run, so the credentials are NOT submitted again. Earlier failure: ${earlier}`
        );
      }

      const page = await sharedContext.newPage();
      const loginPage = new LoginPage(page);
      try {
        await loginPage.login(baseUrl, username, password);
      } catch (error) {
        // Playwright's own error text can quote what was typed, so only a cleaned first line is shown.
        const reason = safeMessage(error, [username, password]);
        // Evidence that never contains the credentials: the username / password fields are blacked out in the
        // screenshot, the diagnostics only say yes/no for the fields, and the address has no query string.
        const screenshotFile = path.resolve(__dirname, '..', 'test-results', 'login-failure.png');
        fs.mkdirSync(path.dirname(screenshotFile), { recursive: true });
        const saved = await loginPage.saveFailureScreenshot(screenshotFile);
        const diagnostics = await loginPage.describeFailure().catch(() => '(diagnostics unavailable)');
        recordLoginFailure(reason);
        throw new Error(
          `MOL login failed. ${reason}\n` +
            `Login page diagnostics:\n  ${diagnostics}\n` +
            (saved
              ? `Screenshot (username/password fields masked): ${screenshotFile}`
              : 'No screenshot could be taken.')
        );
      }
      // The login form is gone now, so this screenshot shows no credentials. Test 1 attaches it.
      recordLoginEvidence(await page.screenshot().catch(() => undefined));
      await use(page);
    },
    { scope: 'worker', timeout: 12 * 60 * 1000 },
  ],

  // Every page object works on the same shared page.
  loginPage: async ({ sharedPage }, use) => use(new LoginPage(sharedPage)),
  eventRegistrationPage: async ({ sharedPage }, use) => use(new EventRegistrationPage(sharedPage)),
  registrationDetailPage: async ({ sharedPage }, use) => use(new RegistrationDetailPage(sharedPage)),
  myRegistrationsPage: async ({ sharedPage }, use) => use(new MyRegistrationsPage(sharedPage)),
  myTransactionsPage: async ({ sharedPage }, use) => use(new MyTransactionsPage(sharedPage)),

  // Replaces Playwright's automatic screenshot / trace "on failure" for the shared context.
  // Depending on `sharedPage` guarantees the login has finished BEFORE tracing starts, so the trace
  // never contains the login form or the typed credentials.
  failureEvidence: [
    async ({ sharedContext, sharedPage }, use, testInfo) => {
      void sharedPage;
      await sharedContext.tracing.start({ screenshots: true, snapshots: true });
      await use();

      const failed = testInfo.status !== testInfo.expectedStatus;
      if (!failed) {
        await sharedContext.tracing.stop().catch(() => undefined);
        return;
      }

      // A screenshot of every tab that is open (the shared page and, for example, an invoice popup).
      const pages = sharedContext.pages();
      for (let i = 0; i < pages.length; i++) {
        if (pages[i].isClosed()) continue;
        try {
          const body = await pages[i].screenshot({ timeout: 15_000 });
          await testInfo.attach(`failure-screenshot-${i + 1}.png`, { body, contentType: 'image/png' });
        } catch {
          // Evidence is best-effort.
        }
      }

      const tracePath = testInfo.outputPath('trace.zip');
      try {
        await sharedContext.tracing.stop({ path: tracePath });
        await testInfo.attach('trace', { path: tracePath, contentType: 'application/zip' });
      } catch {
        // Evidence is best-effort.
      }
    },
    { auto: true },
  ],
});

export { expect };
