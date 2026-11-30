import { test as base } from '@playwright/test';
import { test as precreatedBase } from './precreated-event.fixture';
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
};

export const test = precreatedBase.extend<PaymentValidationFixtures>({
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