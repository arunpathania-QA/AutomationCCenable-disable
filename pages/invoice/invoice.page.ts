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
    await this.page.waitForLoadState('networkidle').catch(() => undefined);
  }

  /** Address of the invoice detail page (read from the browser, never hardcoded). */
  get url(): string {
    return this.page.url();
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
    await this.verifyLoaded(invoiceNumber);

    const recordPayment = /Record Payment/i;
    const paymentAction = this.page
      .getByRole('button', { name: recordPayment })
      .or(this.page.getByRole('link', { name: recordPayment }))
      .or(this.page.getByRole('menuitem', { name: recordPayment }))
      .or(this.page.getByText(recordPayment).filter({ visible: true }));

    await expect(
      paymentAction,
      `"Record Payment" is visible on invoice ${invoiceNumber}, but it must be absent for the MOL user`
    ).toHaveCount(0);
  }

  async close(): Promise<void> {
    // Only close a popup tab; never close the main test page.
    if (!this.page.isClosed() && (await this.page.opener()) !== null) await this.page.close();
  }
}
