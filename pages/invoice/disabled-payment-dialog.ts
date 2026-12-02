import { expect, Page } from '@playwright/test';

const DISABLED_PAYMENT_HEADING = 'Payment Options Not Available';
const DISABLED_PAYMENT_MESSAGE =
  'Payment options for this invoice are disabled. Please contact AASB for directions on how to proceed with the payment.';

/**
 * List-page dialog shown by Pay Now (My Registrations) and Pay Invoice (My Transactions).
 * Separate from InvoicePage.expectPayInvoicePaymentRestriction, which stays on the invoice detail page.
 */
export async function expectDisabledPaymentDialog(page: Page): Promise<void> {
  const heading = page.getByRole('heading', { name: DISABLED_PAYMENT_HEADING, exact: true });
  await expect(heading, `The "${DISABLED_PAYMENT_HEADING}" heading should appear`).toBeVisible();

  const message = page.getByRole('paragraph').filter({
    hasText: 'Payment options for this invoice are disabled.',
  });
  await expect(message.first(), 'The disabled-payment message must match exactly').toHaveText(
    DISABLED_PAYMENT_MESSAGE
  );

  const okay = page.getByRole('button', { name: 'Okay', exact: true });
  await expect(okay, 'The "Okay" button should be visible on the disabled-payment dialog').toBeVisible();
  await okay.click();

  await expect(heading, 'The disabled-payment dialog should close after clicking Okay').toHaveCount(0);
}
