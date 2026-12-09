import { expect, test } from '../../fixtures/payment-validation.fixture';
import { getPaymentUiFinanceOrgName, getPaymentUiRegistrationUser } from '../../data/payment-ui-registration-user';
import { annotateCase } from '../../utils/report-meta';
import { annotatePaymentUiValidationCase } from '../../utils/payment-ui-case-meta';
import { resolvePaymentUiEventTarget } from '../../utils/payment-ui-event-target';
import { RegistrationDetailIdentityReader } from '../../pages/RegistrationtProcess/registration-detail-identity.reader';
import {
  buildPaymentUiHandoffFromPage,
  readPaymentUiRegistrationHandoff,
  requireInvoiceSearchId,
  savePaymentUiRegistrationHandoff,
  type PaymentUiRegistrationHandoff,
} from '../../utils/payment-ui-registration-handoff';
import { RegistrationDetailInvoiceReader } from '../../pages/MyRegstrationtPages/registration-detail-invoice.reader';
import { PaymentCardModal } from '../../pages/Abstract/payment-card.modal';
import { InvoiceDetailPage } from '../../pages/MyTransactionPaget/invoice-detail.page';
import { currentTestEnvironment } from '../../utils/payment-ui-environment';

/**
 * Migrated from Event-Decouple (`feature/payment-ui-preview8`).
 * Structure matches `tests/events/event-payment-check.spec.ts`: several named tests in one serial
 * describe, one registrant session, shared handoff between tests.
 */
function paymentUiEnvLabel(): string {
  return currentTestEnvironment();
}

/** In-memory handoff for tests 2+ in the same worker (file backup for debugging). */
const handoffStore: { current?: PaymentUiRegistrationHandoff } = {};

function note(type: string, description: string): void {
  test.info().annotations.push({ type, description });
}

function requireHandoff(): PaymentUiRegistrationHandoff {
  if (handoffStore.current) return handoffStore.current;
  const fromDisk = readPaymentUiRegistrationHandoff();
  handoffStore.current = fromDisk;
  return fromDisk;
}

test.describe(`Payment UI Validation — ${paymentUiEnvLabel()}`, () => {
  test.describe.configure({ mode: 'serial' });

  test('TC-PAY-UI-REG-001 — Complete registration on pre-created event', async ({
    page,
    precreatedEventAccess,
    registrationWizardResolver,
    paymentGuard,
  }) => {
    if (test.info().retry > 0) {
      throw new Error(
        'Refusing to retry registration (would create another real registration). Run without --retries.',
      );
    }
    test.setTimeout(900_000);

    const target = resolvePaymentUiEventTarget();
    const registrant = getPaymentUiRegistrationUser();
    const financeOrgName = getPaymentUiFinanceOrgName();

    annotateCase({
      id: 'TC-PAY-UI-REG-001',
      title: 'Complete registration on pre-created event',
      module: 'Payment UI / Registration',
      preconditions:
        'Registrant account exists; PAYMENT_UI_REGISTRATION_PASSWORD set; target event exists and allows registration.',
      expected:
        'Registrant completes the wizard; Registration Status: Complete; registration detail URL is shown.',
      testData: {
        eventName: target.eventName,
        eventId: target.eventId,
        registrantEmail: registrant.email,
        participantMatch: registrant.participantMatch,
        financeOrgName,
        testEnv: paymentUiEnvLabel(),
      },
    });

    note('event', target.eventName);
    note('test-env', paymentUiEnvLabel());

    paymentGuard.attach(page);

    await expect(page).not.toHaveURL(/identity|Account\/Login/i, { timeout: 30_000 });

    await test.step('Open pre-created event detail', async () => {
      const opened = await precreatedEventAccess.openEventDetail(target);
      await precreatedEventAccess.expectReadyForRegistration(target.eventName);

      const wizard = registrationWizardResolver.resolve(target.eventName);
      await wizard.completeRegistration({
        participantMatch: registrant.participantMatch,
        eventName: target.eventName,
        eventUrl: opened.eventUrl,
        financeOrgName,
      });
    });

    await test.step('Verify registration complete and capture handoff', async () => {
      await expect(page.getByText('Registration Status: Complete')).toBeVisible({ timeout: 60_000 });
      await expect(page).toHaveURL(/\/pages\/events\/registration-detail\//i);

      const identity = await new RegistrationDetailIdentityReader(page).readAfterComplete();
      const invoice = await new RegistrationDetailInvoiceReader(page).readInvoiceFromDetail();
      const handoff = savePaymentUiRegistrationHandoff({
        ...(await buildPaymentUiHandoffFromPage(page, identity, {
          eventName: target.eventName,
          eventId: target.eventId,
          participantMatch: registrant.participantMatch,
        })),
        invoiceNumber: invoice.invoiceNumber,
        invoiceSearchId: invoice.invoiceSearchId,
      });
      handoffStore.current = handoff;
      note('invoice', `invoiceNumber=${invoice.invoiceNumber} invoiceSearchId=${invoice.invoiceSearchId}`);
      note('group-id', handoff.groupId);
    });

    paymentGuard.assertNoUnauthorizedPaymentCalls();
  });

  test('PV-REG-DETAIL-NO-POPUP — Registration details open, no payment popup', async ({
    registrationDetailPayment,
  }) => {
    annotatePaymentUiValidationCase('PV-REG-DETAIL-NO-POPUP');
    const handoff = requireHandoff();
    note('event', handoff.eventName);

    await test.step('Assert no payment popup on registration details load', async () => {
      await registrationDetailPayment.assertNoPaymentPopupOnLoad();
      note('verified', 'No payment popup on registration details.');
    });
  });

  test('PV-REG-DETAIL-COMPLETE-PAYMENT — Complete Payment popup and Pay enabled', async ({
    registrationDetailPayment,
  }) => {
    annotatePaymentUiValidationCase('PV-REG-DETAIL-COMPLETE-PAYMENT');
    const handoff = requireHandoff();
    note('event', handoff.eventName);

    await test.step('Open Complete Payment modal and close without paying', async () => {
      await registrationDetailPayment.openCompletePaymentModal();
      await registrationDetailPayment.closePaymentModal();
      note('verified', 'Complete Payment opens; Pay enabled; closed without charge.');
    });
  });

  test('PV-MY-TX-PAY-INVOICE — My Transactions invoice search and Pay Invoice', async ({
    page,
    myTransactionsNav,
    myTransactionsGrid,
  }) => {
    test.setTimeout(process.env.CI ? 240_000 : 120_000);
    annotatePaymentUiValidationCase('PV-MY-TX-PAY-INVOICE');
    const handoff = requireHandoff();
    const invoiceSearchId = requireInvoiceSearchId(handoff);
    note('event', handoff.eventName);
    note('invoice-search-id', invoiceSearchId);

    await test.step('My Transactions — Pay Invoice from row menu', async () => {
      await myTransactionsNav.openMyTransactions();
      const row = await myTransactionsGrid.rowByInvoiceSearchId(invoiceSearchId);
      await myTransactionsGrid.expectContextMenuOnRow(row);
      await myTransactionsGrid.clickPayInvoiceForRow(row);
      await myTransactionsGrid.proceedCreditCardPayment();
      const card = new PaymentCardModal(page);
      await card.expectPaymentPopupReady();
      await card.closeWithoutPaying();
      note('verified', 'Card popup ready from My Transactions; closed without paying.');
    });
  });

  test('PV-INVOICE-PAY — Invoice detail Pay Invoice', async ({ page, myTransactionsNav, myTransactionsGrid }) => {
    annotatePaymentUiValidationCase('PV-INVOICE-PAY');
    const handoff = requireHandoff();
    const invoiceSearchId = requireInvoiceSearchId(handoff);
    note('event', handoff.eventName);

    await test.step('Open invoice from My Transactions and assert card payment UI', async () => {
      await myTransactionsNav.openMyTransactions();
      const row = await myTransactionsGrid.rowByInvoiceSearchId(invoiceSearchId);
      const invLink = row.getByRole('link', { name: /^Inv\b/i }).first();
      await expect(invLink).toBeVisible({ timeout: 20_000 });

      const popupPromise = page.waitForEvent('popup', { timeout: 30_000 });
      await invLink.click();
      const popup = await popupPromise;
      const invoicePage = new InvoiceDetailPage(popup);
      await invoicePage.openCardPaymentAndAssertNoCharge();
      await invoicePage.closePaymentOverlay();
      await popup.close().catch(() => undefined);
      note('verified', 'Invoice detail card payment UI opens; no charge.');
    });
  });

  test('PV-MY-REG-PAY-NOW — My Registrations Actions Pay Now', async ({
    page,
    myRegistrationsNav,
    myRegistrationsGrid,
  }) => {
    annotatePaymentUiValidationCase('PV-MY-REG-PAY-NOW');
    const handoff = requireHandoff();
    note('event', handoff.eventName);
    note('group-id', handoff.groupId);

    await test.step('Pay Now from My Registrations row actions', async () => {
      await myRegistrationsNav.openMyMemberRegistrations();
      const row = await myRegistrationsGrid.rowByGroupId(handoff.groupId);
      await myRegistrationsGrid.clickPayNowInRow(row);
      const card = new PaymentCardModal(page);
      await card.proceedToPaymentGateway();
      await card.expectPaymentPopupReady();
      await card.closeWithoutPaying();
      note('verified', 'Pay Now opens gateway; closed without paying.');
    });
  });

  // test('PV-PUBLIC-PAYMENT — Public payment page', async ({ page }) => {
  //   annotatePaymentUiValidationCase('PV-PUBLIC-PAYMENT');
  //   const publicUrl = process.env.PAYMENT_UI_PUBLIC_PAYMENT_URL?.trim();
  //   if (!publicUrl) {
  //     note(
  //       'skipped',
  //       'Set PAYMENT_UI_PUBLIC_PAYMENT_URL in env/<TEST_ENV>.env to run public payment validation.',
  //     );
  //     test.skip();
  //   }

  //   await test.step('Open public payment URL and assert card popup', async () => {
  //     await page.goto(publicUrl!);
  //     const card = new PaymentCardModal(page);
  //     await card.expectPaymentPopupReady();
  //     await card.closeWithoutPaying();
  //     note('verified', 'Public payment iframe opens; closed without paying.');
  //   });
  // });
});