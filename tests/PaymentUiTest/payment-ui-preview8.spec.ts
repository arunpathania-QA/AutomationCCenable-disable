import { expect, signInAsRegistrationUser, test } from '../../fixtures/payment-validation.fixture';
import { getPaymentUiFinanceOrgName, getPaymentUiRegistrationUser } from '../../data/payment-ui-registration-user';
import { annotateCase } from '../../utils/report-meta';
import { resolvePrecreatedEvent } from '../../utils/precreated-event-resolver';
import { RegistrationDetailIdentityReader } from '../../pages/RegistrationtProcess/registration-detail-identity.reader';
import {
  buildPaymentUiHandoffFromPage,
  requireInvoiceSearchId,
  savePaymentUiRegistrationHandoff,
  type PaymentUiRegistrationHandoff,
} from '../../utils/payment-ui-registration-handoff';
import { RegistrationDetailInvoiceReader } from '../../pages/MyRegstrationtPages/registration-detail-invoice.reader';
import { PaymentCardModal } from '../../pages/Abstract/payment-card.modal';
import { InvoiceDetailPage } from '../../pages/MyTransactionPaget/invoice-detail.page';

/**
 * One serial run: registration → payment validation matrix.
 * All steps share the same browser session (no separate files / no handoff-only reruns).
 */
test.describe('Payment UI — Preview 8', () => {
  test('Payment UI Preview 8 — registration then payment validation', async ({
    page,
    homePage,
    precreatedEventAccess,
    registrationWizardResolver,
    paymentGuard,
    registrationDetailPayment,
    myTransactionsNav,
    myTransactionsGrid,
    myRegistrationsNav,
    myRegistrationsGrid,
  }) => {
    test.setTimeout(900_000);
    const target = resolvePrecreatedEvent();
    const registrant = getPaymentUiRegistrationUser();
    const financeOrgName = getPaymentUiFinanceOrgName();
    let handoff!: PaymentUiRegistrationHandoff;

    await test.step('TC-PAY-UI-REG-001 — complete registration and save handoff', async () => {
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
        },
      });

      paymentGuard.attach(page);

      await signInAsRegistrationUser(page, homePage);
      await expect(page).not.toHaveURL(/identity|Account\/Login/i, { timeout: 30_000 });

      const opened = await precreatedEventAccess.openEventDetail(target);
      await precreatedEventAccess.expectReadyForRegistration(target.eventName);

      const wizard = registrationWizardResolver.resolve(target.eventName);
      const registrationUrl = await wizard.completeRegistration({
        participantMatch: registrant.participantMatch,
        eventName: target.eventName,
        eventUrl: opened.eventUrl,
        financeOrgName,
      });

      await expect(page.getByText('Registration Status: Complete')).toBeVisible({ timeout: 60_000 });
      await expect(page).toHaveURL(/\/pages\/events\/registration-detail\//i);
      expect(registrationUrl).toMatch(/registration-detail/i);

      const identity = await new RegistrationDetailIdentityReader(page).readAfterComplete();
      const invoice = await new RegistrationDetailInvoiceReader(page).readInvoiceFromDetail();
      handoff = savePaymentUiRegistrationHandoff({
        ...(await buildPaymentUiHandoffFromPage(page, identity, {
          eventName: target.eventName,
          eventId: target.eventId,
          participantMatch: registrant.participantMatch,
        })),
        invoiceNumber: invoice.invoiceNumber,
        invoiceSearchId: invoice.invoiceSearchId,
      });
      test.info().annotations.push({
        type: 'invoice',
        description: `invoiceNumber=${invoice.invoiceNumber} invoiceSearchId=${invoice.invoiceSearchId}`,
      });

      paymentGuard.assertNoUnauthorizedPaymentCalls();
    });

    await test.step('PV-REG-DETAIL-NO-POPUP — registration details open, no payment popup', async () => {
      await registrationDetailPayment.assertNoPaymentPopupOnLoad();
    });

    await test.step('PV-REG-DETAIL-COMPLETE-PAYMENT — Complete Payment popup + Pay enabled', async () => {
      await registrationDetailPayment.openCompletePaymentModal();
      await registrationDetailPayment.closePaymentModal();
    });

    const invoiceSearchId = requireInvoiceSearchId(handoff);

    await test.step('PV-MY-TX-PAY-INVOICE — My Transactions Inv search then Pay Invoice', async () => {
      await myTransactionsNav.openMyTransactions();
      const row = await myTransactionsGrid.rowByInvoiceSearchId(invoiceSearchId);
      await myTransactionsGrid.expectContextMenuOnRow(row);
      await myTransactionsGrid.clickPayInvoiceForRow(row);
      await myTransactionsGrid.proceedCreditCardPayment();
      const card = new PaymentCardModal(page);
      await card.expectPaymentPopupReady();
      await card.closeWithoutPaying();
    });

    await test.step('PV-INVOICE-PAY — Invoice detail Pay Invoice', async () => {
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
    });

    await test.step('PV-MY-REG-PAY-NOW — My Registrations Actions Pay Now', async () => {
      await myRegistrationsNav.openMyMemberRegistrations();
      const row = await myRegistrationsGrid.rowByGroupId(handoff.groupId);
      await myRegistrationsGrid.clickPayNowInRow(row);
      const card = new PaymentCardModal(page);
      await card.proceedToPaymentGateway();
      await card.expectPaymentPopupReady();
      await card.closeWithoutPaying();
    });

    await test.step('PV-PUBLIC-PAYMENT — public payment page (optional)', async () => {
      const publicUrl = process.env.PAYMENT_UI_PUBLIC_PAYMENT_URL?.trim();
      if (!publicUrl) {
        test.info().annotations.push({
          type: 'skipped-step',
          description: 'Set PAYMENT_UI_PUBLIC_PAYMENT_URL to exercise public payment on Preview 8.',
        });
        return;
      }
      await page.goto(publicUrl);
      const card = new PaymentCardModal(page);
      await card.expectPaymentPopupReady();
      await card.closeWithoutPaying();
    });
  });
});