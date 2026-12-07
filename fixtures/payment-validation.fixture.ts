import fs from 'node:fs';
import path from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { test as precreatedBase } from './precreated-event.fixture';
import { HomePage } from '../pages/home.page';
import { RegistrantLoginPage } from '../pages/RegistrationtProcess/registrant-login.page';
import { getPaymentUiRegistrationUser } from '../data/payment-ui-registration-user';
import { requireBaseUrl } from '../utils/load-env';
import { DESKTOP_CHROME } from '../utils/browser-settings';
import { InvoiceDetailPage } from '../pages/MyTransactionPaget/invoice-detail.page';
import { MyTransactionsGridPage } from '../pages/MyTransactionPaget/my-transactions-grid.page';
import { MyTransactionsNavigationPage } from '../pages/MyTransactionPaget/my-transactions.navigation.page';
import { MyRegistrationsGridPage } from '../pages/MyRegstrationtPages/my-registrations-grid.page';
import { MyRegistrationsNavigationPage } from '../pages/MyRegstrationtPages/my-registrations.navigation.page';
import { RegistrationDetailPaymentPage } from '../pages/MyRegstrationtPages/registration-detail-payment.page';
import { isPaymentUiAdminPrepEnabled, paymentUiAdminPrepOptionsFromEnv } from '../data/payment-ui-admin-prep.config';
import { EventCreationOrchestrator } from '../pages/Admin/event-creation.orchestrator';
import { PaymentUiAdminPrepPage } from '../pages/Admin/payment-ui-admin-prep.page';
import { isPaymentUiCreateEventMode } from '../utils/payment-ui-create-event-mode';
import {
  clearPaymentUiWorkerEventTarget,
  setPaymentUiWorkerEventTarget,
} from '../utils/payment-ui-event-target';
import { saveCreatedEventHandoff } from '../utils/event-creation-handoff';
import { resolvePrecreatedEvent } from '../utils/precreated-event-resolver';
import { pause } from '../utils/pause';
import { ConsoleErrorCollector } from '../utils/console-error-collector';

const PAYMENT_UI_TRACE_OPTIONS = { screenshots: true, snapshots: true, sources: true } as const;
const ADMIN_BOOTSTRAP_TRACE_PATH = path.resolve(
  process.cwd(),
  'test-results/payment-ui/admin-bootstrap-trace.zip',
);

type PaymentValidationFixtures = {
  myRegistrationsNav: MyRegistrationsNavigationPage;
  myRegistrationsGrid: MyRegistrationsGridPage;
  registrationDetailPayment: RegistrationDetailPaymentPage;
  myTransactionsNav: MyTransactionsNavigationPage;
  myTransactionsGrid: MyTransactionsGridPage;
  invoiceDetail: InvoiceDetailPage;
  failureEvidence: void;
};

type PaymentUiSharedFixtures = {
  /** Admin: create event (optional) + Pay my Invoices (+ visibility for catalog events). */
  paymentUiWorkerBootstrap: void;
  /** One browser context for the full serial Payment UI run (same pattern as MOL event-payment-check). */
  paymentUiContext: BrowserContext;
  /** One page; registrant signs in once before the first test. */
  paymentUiPage: Page;
};

export const test = precreatedBase.extend<PaymentValidationFixtures, PaymentUiSharedFixtures>({
  paymentUiWorkerBootstrap: [
    async ({ browser }, use) => {
      clearPaymentUiWorkerEventTarget();

      if (!isPaymentUiAdminPrepEnabled()) {
        console.log('[Payment UI Admin] skipped (PAYMENT_UI_ADMIN_PREP=0)');
        await use();
        return;
      }

      const hasAdminLogin =
        !!(process.env.PAYMENT_UI_ADMIN_EMAIL?.trim() || process.env.LOGIN_USERNAME?.trim()) &&
        !!(process.env.PAYMENT_UI_ADMIN_PASSWORD?.trim() || process.env.LOGIN_PASSWORD?.trim());
      if (!hasAdminLogin) {
        console.log('[Payment UI Admin] skipped — set LOGIN_USERNAME/LOGIN_PASSWORD or PAYMENT_UI_ADMIN_*');
        await use();
        return;
      }

      const context = await browser.newContext({
        ...DESKTOP_CHROME,
        baseURL: requireBaseUrl(),
      });
      const page = await context.newPage();
      await context.tracing.start(PAYMENT_UI_TRACE_OPTIONS);
      let saveBootstrapTrace = false;
      try {
        const prep = new PaymentUiAdminPrepPage(page);

        if (isPaymentUiCreateEventMode()) {
          const adminEmail =
            process.env.PAYMENT_UI_ADMIN_EMAIL?.trim() || process.env.LOGIN_USERNAME?.trim() || '(unset)';
          console.log(
            `[Payment UI] creating new event before registration (PAYMENT_UI_CREATE_EVENT=1, admin=${adminEmail}, headless=${process.env.CI ? 'CI' : process.env.HEADLESS ?? 'local'})`,
          );
          const orchestrator = new EventCreationOrchestrator(page);
          await orchestrator.loginAsAdmin();
          const handoff = await orchestrator.createEventReadyForRegistration();
          saveCreatedEventHandoff(handoff);
          setPaymentUiWorkerEventTarget({
            eventId: handoff.eventId,
            eventName: handoff.eventName,
            catalogKey: 'created-worker',
          });
          console.log(`[Payment UI] created event ${handoff.eventName} (${handoff.eventId})`);

          const prepOptions = {
            ...paymentUiAdminPrepOptionsFromEnv(handoff.eventId),
            skipEventVisibility: handoff.visibilityEveryone === true,
          };
          await prep.prepareBeforeRegistration(prepOptions);
        } else {
          console.log('[Payment UI] using catalog pre-created event (PAYMENT_UI_CREATE_EVENT=0)');
          const target = resolvePrecreatedEvent();
          const prepPage = new PaymentUiAdminPrepPage(page);
          await prepPage.run(paymentUiAdminPrepOptionsFromEnv(target.eventId));
        }
      } catch (error) {
        saveBootstrapTrace = true;
        throw error;
      } finally {
        if (saveBootstrapTrace) {
          fs.mkdirSync(path.dirname(ADMIN_BOOTSTRAP_TRACE_PATH), { recursive: true });
          await context.tracing.stop({ path: ADMIN_BOOTSTRAP_TRACE_PATH }).catch(() => undefined);
          console.log(`[Payment UI] admin bootstrap trace: ${ADMIN_BOOTSTRAP_TRACE_PATH}`);
          console.log('Open with: npx playwright show-trace test-results/payment-ui/admin-bootstrap-trace.zip');
        } else {
          await context.tracing.stop().catch(() => undefined);
        }
        await context.close();
      }
      await pause(1_000);
      await use();
    },
    { scope: 'worker', timeout: 25 * 60 * 1000 },
  ],

  paymentUiContext: [
    async ({ browser }, use) => {
      const context = await browser.newContext({
        ...DESKTOP_CHROME,
        baseURL: requireBaseUrl(),
      });
      await use(context);
      await context.close();
    },
    { scope: 'worker' },
  ],

  paymentUiPage: [
    async ({ paymentUiContext, paymentUiWorkerBootstrap }, use) => {
      void paymentUiWorkerBootstrap;
      const page = await paymentUiContext.newPage();
      const { email, password } = getPaymentUiRegistrationUser();
      const homePage = new HomePage(page);
      const registrantLogin = new RegistrantLoginPage(page);
      await registrantLogin.open();
      await registrantLogin.login(email, password);
      await homePage.expectWelcome();
      await use(page);
    },
    { scope: 'worker', timeout: 15 * 60 * 1000 },
  ],

  page: async ({ paymentUiPage }, use) => {
    await use(paymentUiPage);
  },

  failureEvidence: [
    async ({ paymentUiContext, paymentUiPage }, use, testInfo) => {
      void paymentUiPage;
      const consoleErrors = new ConsoleErrorCollector();
      consoleErrors.wireContext(paymentUiContext);

      await paymentUiContext.tracing.start(PAYMENT_UI_TRACE_OPTIONS);
      try {
        await use();
      } finally {
        consoleErrors.detachContext(paymentUiContext);
      }
      const failed = testInfo.status !== testInfo.expectedStatus;
      if (!failed) {
        await paymentUiContext.tracing.stop().catch(() => undefined);
        return;
      }

      try {
        await testInfo.attach('console-error.txt', {
          body: Buffer.from(consoleErrors.format(), 'utf8'),
          contentType: 'text/plain',
        });
      } catch {
        // Evidence is best-effort.
      }

      for (const [index, openPage] of paymentUiContext.pages().entries()) {
        if (openPage.isClosed()) continue;
        try {
          const body = await openPage.screenshot({ timeout: 15_000 });
          await testInfo.attach(`failure-screenshot-${index + 1}.png`, { body, contentType: 'image/png' });
        } catch {
          // Evidence is best-effort.
        }
      }
      const tracePath = testInfo.outputPath('trace.zip');
      try {
        await paymentUiContext.tracing.stop({ path: tracePath });
        await testInfo.attach('trace', { path: tracePath, contentType: 'application/zip' });
        console.log(`[Payment UI] test trace: ${tracePath}`);
        console.log(`Open with: npx playwright show-trace "${tracePath}"`);
      } catch {
        // Evidence is best-effort.
      }
    },
    { auto: true },
  ],

  myRegistrationsNav: async ({ page }, use) => {
    await use(new MyRegistrationsNavigationPage(page));
  },
  myRegistrationsGrid: async ({ page }, use) => {
    await use(new MyRegistrationsGridPage(page));
  },
  registrationDetailPayment: async ({ page }, use) => {
    await use(new RegistrationDetailPaymentPage(page));
  },
  myTransactionsNav: async ({ page }, use) => {
    await use(new MyTransactionsNavigationPage(page));
  },
  myTransactionsGrid: async ({ page }, use) => {
    await use(new MyTransactionsGridPage(page));
  },
  invoiceDetail: async ({ page }, use) => {
    await use(new InvoiceDetailPage(page));
  },
});

export { expect } from '@playwright/test';
export { signInAsRegistrationUser } from './precreated-event.fixture';