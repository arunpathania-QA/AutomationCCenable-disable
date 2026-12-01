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
  /** One browser context for the full serial Payment UI run (same pattern as MOL event-payment-check). */
  paymentUiContext: BrowserContext;
  /** One page; registrant signs in once before the first test. */
  paymentUiPage: Page;
};

export const test = precreatedBase.extend<PaymentValidationFixtures, PaymentUiSharedFixtures>({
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
    async ({ paymentUiContext }, use) => {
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
      const inCi = !!(process.env.CI?.trim() || process.env.TF_BUILD?.trim());
      if (!inCi) {
        await paymentUiContext.tracing.start({ screenshots: true, snapshots: true });
      }
      await use();
      const failed = testInfo.status !== testInfo.expectedStatus;
      if (!failed) {
        if (!inCi) {
          await paymentUiContext.tracing.stop().catch(() => undefined);
        }
        return;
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
      if (inCi) {
        return;
      }
      const tracePath = testInfo.outputPath('trace.zip');
      try {
        await paymentUiContext.tracing.stop({ path: tracePath });
        await testInfo.attach('trace', { path: tracePath, contentType: 'application/zip' });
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