import { expect, Locator, Page } from '@playwright/test';
import { flexibleTextPattern } from '../../utils/test-data';

const INVOICE_DETAIL_URL = /\/revenue\/invoice\/detail\//;

export type InvoiceOpenedIn = 'popup' | 'same tab';

/**
 * Invoice detail page (/pages/revenue/invoice/detail/<id>/general).
 * Used by BOTH My Registrations and My Transactions, so the validation is identical.
 */
export class InvoicePage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Clicks an invoice link and detects what really happens: a new tab (popup)
   * or navigation in the same tab. Nothing is assumed.
   */
  static async openFromLink(
    sourcePage: Page,
    invoiceLink: Locator
  ): Promise<{ invoice: InvoicePage; openedIn: InvoiceOpenedIn }> {
    const timeout = 60_000;
    const popupOpened = sourcePage
      .waitForEvent('popup', { timeout })
      .then((popup) => ({ popup }))
      .catch(() => null);
    const sameTabOpened = sourcePage
      .waitForURL(INVOICE_DETAIL_URL, { timeout })
      .then(() => ({ popup: null }))
      .catch(() => null);

    await expect(invoiceLink).toBeVisible();
    await invoiceLink.click();

    const outcome = await Promise.race([popupOpened, sameTabOpened]);
    if (!outcome) {
      throw new Error('Clicking the invoice link neither opened a new tab nor opened the invoice page.');
    }
    const invoicePage = outcome.popup ?? sourcePage;
    return {
      invoice: new InvoicePage(invoicePage),
      openedIn: outcome.popup ? 'popup' : 'same tab',
    };
  }

  /** The invoice detail page is displayed and shows the expected invoice number. */
  async verifyLoaded(invoiceNumber: string): Promise<void> {
    await expect(this.page).toHaveURL(INVOICE_DETAIL_URL, { timeout: 60_000 });
    const heading = this.page
      .getByText(/INVOICE#/i)
      .filter({ hasText: flexibleTextPattern(invoiceNumber) });
    try {
      await expect(heading.first()).toBeVisible({ timeout: 45_000 });
    } catch {
      // The invoice page can occasionally hang while loading (empty "Customer" / "Billing Information").
      // Reloading a page is read-only and safe, so reload once and wait again.
      await this.page.reload();
      await expect(
        heading.first(),
        `The invoice page should show "INVOICE# ${invoiceNumber}"`
      ).toBeVisible({ timeout: 90_000 });
    }
  }

  /** Address of the invoice detail page (read from the browser, never hardcoded). */
  get url(): string {
    return this.page.url();
  }

  /** Button whose accessible name is exactly Record Payment (no surrounding quotes). */
  private recordPaymentButton(): Locator {
    return this.page.getByRole('button', { name: 'Record Payment', exact: true });
  }

  /** Button whose accessible name includes literal quotation marks around Record Payment. */
  private quotedRecordPaymentButton(): Locator {
    return this.page.getByRole('button', { name: '"Record Payment"', exact: true });
  }

  /** Pay Invoice in the invoice header component, with a page-level fallback. */
  private payInvoiceButton(): Locator {
    const header = this.page.locator('sd-invoice-detail-header');
    return header.getByRole('button', { name: 'Pay Invoice' }).or(this.page.getByRole('button', { name: 'Pay Invoice' }));
  }

  /**
   * The invoice detail page is already confirmed when the invoice number is on screen.
   * A second full load (and a wait for sd-invoice-detail-header) is skipped in that case:
   * that element is not always exposed as a visible host, and repeating the load used up the test timeout.
   */
  private async ensureInvoiceDetail(invoiceNumber: string): Promise<void> {
    const heading = this.page
      .getByText(/INVOICE#/i)
      .filter({ hasText: flexibleTextPattern(invoiceNumber) });
    const alreadyOpen =
      INVOICE_DETAIL_URL.test(this.page.url()) &&
      (await heading.first().isVisible().catch(() => false));
    if (!alreadyOpen) await this.verifyLoaded(invoiceNumber);
  }

  /** Record Payment buttons (both accessible-name variants) must not appear before Pay Invoice. */
  private async expectRecordPaymentButtonsAbsent(invoiceNumber: string): Promise<void> {
    await expect(
      this.recordPaymentButton(),
      `The "Record Payment" button must be absent on invoice ${invoiceNumber} for the MOL user`
    ).toHaveCount(0);
    await expect(
      this.quotedRecordPaymentButton(),
      `The quoted "Record Payment" button must be absent on invoice ${invoiceNumber} for the MOL user`
    ).toHaveCount(0);
  }

  /**
   * CRITICAL CHECK: "Record Payment" must NOT be available.
   *
   * The page is confirmed as loaded first, so "absent" cannot simply mean
   * "not rendered yet". Besides buttons, links and menu items, any visible text
   * saying "Record Payment" also counts as a failure, so the action cannot be
   * missed if the application renders it in a different form.
   */
  async expectRecordPaymentAbsent(invoiceNumber: string): Promise<void> {
    await this.ensureInvoiceDetail(invoiceNumber);
    await this.expectRecordPaymentButtonsAbsent(invoiceNumber);

    const recordPayment = /Record Payment/i;
    const paymentAction = this.page
      .getByRole('link', { name: recordPayment })
      .or(this.page.getByRole('menuitem', { name: recordPayment }))
      .or(this.page.getByText(recordPayment).filter({ visible: true }));

    await expect(
      paymentAction,
      `"Record Payment" is visible on invoice ${invoiceNumber}, but it must be absent for the MOL user`
    ).toHaveCount(0);
  }

  /**
   * Pay Invoice restriction for the MOL user.
   * Absent is an acceptable restriction. If the button is visible, clicking it must show the
   * disabled-payment dialog (exact heading and message). A real payment flow or a wrong message fails the test.
   * Returns which path was observed so the report can record it.
   */
  async expectPayInvoicePaymentRestriction(invoiceNumber: string): Promise<'absent' | 'disabled-dialog'> {
    await this.ensureInvoiceDetail(invoiceNumber);
    const payInvoice = this.payInvoiceButton().first();
    const visible = await payInvoice
      .waitFor({ state: 'visible', timeout: 10_000 })
      .then(() => true)
      .catch(() => false);

    if (!visible) return 'absent';

    await expect(payInvoice, `"Pay Invoice" should be enabled on invoice ${invoiceNumber}`).toBeEnabled();
    await payInvoice.scrollIntoViewIfNeeded();
    await payInvoice.click();

    const disabledHeading = this.page.getByRole('heading', { name: 'Payment Options Not Available', exact: true });
    await expect(
      disabledHeading,
      `Clicking "Pay Invoice" on invoice ${invoiceNumber} must show "Payment Options Not Available", not a payment form`
    ).toBeVisible();

    const expectedMessage =
      'Payment options for this invoice are disabled. Please contact AASB for directions on how to proceed with the payment.';
    const message = this.page.getByRole('paragraph').filter({
      hasText: 'Payment options for this invoice are disabled.',
    });
    await expect(
      message.first(),
      `The disabled-payment message on invoice ${invoiceNumber} must match exactly`
    ).toHaveText(expectedMessage);

    const okay = this.page.getByRole('button', { name: 'Okay', exact: true });
    await expect(okay, 'The "Okay" button should be visible on the disabled-payment dialog').toBeVisible();
    await okay.click();

    await expect(
      disabledHeading,
      'The disabled-payment dialog should close after clicking Okay'
    ).toHaveCount(0);
    await this.verifyLoaded(invoiceNumber);
    return 'disabled-dialog';
  }

  async close(): Promise<void> {
    // Only close a popup tab; never close the main test page.
    if (!this.page.isClosed() && (await this.page.opener()) !== null) await this.page.close();
  }
}
