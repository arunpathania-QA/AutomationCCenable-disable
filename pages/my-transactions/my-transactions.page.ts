import { expect, Locator, Page } from '@playwright/test';
import { expectDisabledPaymentDialog } from '../invoice/disabled-payment-dialog';
import { InvoicePage, InvoiceOpenedIn } from '../invoice/invoice.page';
import { activityTracker } from '../../utils/app-activity';

/**
 * My Area > My Transactions.
 *
 * The page lists invoices, credit notes and payments (paged). The invoice search box
 * has the placeholder "Search ID" (the ID column filter). Enter the stored invoice
 * number there, for example "Inv 1000...".
 *
 * "Search Invoices" is a My Registrations field. It is not the My Transactions search box.
 * Group ID and Registration ID are not displayed or searchable on this page.
 */
export class MyTransactionsPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    activityTracker(page);
  }

  /**
   * Opens My Area > My Transactions. Safe to call more than once: menu items are
   * toggles, so "My Area" is only clicked when it is not already open.
   */
  async open(): Promise<void> {
    const link = this.page.getByRole('link', { name: /My Transactions/i });

    if (!(await link.first().isVisible().catch(() => false))) {
      const myAreaChild = this.page.locator('a').filter({ hasText: /^Registrations$/ });
      if (!(await myAreaChild.isVisible().catch(() => false))) {
        await this.page.locator('#sideNav a').filter({ hasText: 'My Area' }).click();
      }
    }

    try {
      await expect(link.first()).toBeVisible({ timeout: 15_000 });
    } catch {
      throw new Error(
        'Could not find a "My Transactions" link under My Area for the MOL user. ' +
          'Open the menu manually and update pages/my-transactions/my-transactions.page.ts.'
      );
    }
    await link.first().click();
    await this.verifyLoaded();
  }

  async verifyLoaded(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: 'My Transactions', exact: true })).toBeVisible({
      timeout: 60_000,
    });
  }

  /**
   * Locates the My Transactions "Search ID" textbox (placeholder "Search ID").
   * "Search Invoices" belongs to My Registrations only and is never used here.
   */
  async locateInvoiceSearch(): Promise<{ box: Locator; label: 'Search ID' }> {
    const searchId = this.page.getByRole('textbox', { name: /^Search ID$/i });
    await expect(searchId.first(), 'My Transactions should show the "Search ID" textbox').toBeVisible({
      timeout: 90_000,
    });
    return { box: searchId.first(), label: 'Search ID' };
  }

  /** Payment column title. Absent on some lists; callers decide whether that skips the Pay Invoice check. */
  paymentColumnHeader(): Locator {
    return this.page
      .getByRole('columnheader', { name: 'Payment', exact: true })
      .or(this.page.locator('.ng2-smart-title').filter({ hasText: /^Payment$/ }));
  }

  /** True only when the Payment column is actually shown. A miss is not a test failure. */
  async paymentColumnVisible(): Promise<boolean> {
    return this.paymentColumnHeader()
      .first()
      .waitFor({ state: 'visible', timeout: 5_000 })
      .then(() => true, () => false);
  }

  /** The result row that contains the stored invoice link. The link locator is relative so it matches inside the row. */
  transactionRow(invoiceNumber: string): Locator {
    return this.invoiceLink(invoiceNumber).locator('xpath=ancestor::tr[1]');
  }

  /**
   * Clicks Pay Invoice on the stored invoice row and confirms payment options are disabled.
   * Call only after {@link paymentColumnVisible} is true. Assertion failures are not caught.
   */
  async expectListPayInvoiceShowsDisabledPaymentOptions(invoiceNumber: string): Promise<void> {
    await expect(this.paymentColumnHeader().first(), 'The Payment column should be visible').toBeVisible();

    const payInvoice = this.transactionRow(invoiceNumber).getByRole('button', { name: 'Pay Invoice', exact: true });
    await payInvoice.scrollIntoViewIfNeeded();
    await expect(
      payInvoice,
      `Pay Invoice should be visible on the My Transactions row for ${invoiceNumber}`
    ).toBeVisible();
    await payInvoice.click();

    await expectDisabledPaymentDialog(this.page);

    await expect(
      this.page.getByRole('heading', { name: 'My Transactions', exact: true }),
      'The browser should remain on My Transactions'
    ).toBeVisible();
    await expect(this.paymentColumnHeader().first(), 'The Payment column should still be visible').toBeVisible();
  }

  /** Invoice link in the result grid (not the column filter). */
  invoiceLink(invoiceNumber: string): Locator {
    return this.page.locator('table tbody').getByRole('link', { name: invoiceNumber, exact: true });
  }

  /** The column filter sometimes needs its apply control, not only Enter. */
  /** Column filter: first icon clears, last icon applies the search. */
  private async applySearchIdFilter(box: Locator): Promise<void> {
    await box.press('Enter');
    const header = box.locator('xpath=ancestor::th | ancestor::td').first();
    const icons = header.locator('em, i, [class*="fa-"]');
    if ((await icons.count()) > 0) {
      await icons.last().click({ timeout: 5_000 }).catch(() => undefined);
    }
  }

  /**
   * Types the stored invoice number into Search ID, applies the filter, and waits for that
   * invoice link in the result table. The link itself is the wait; the page is not idled first.
   */
  async searchInvoice(box: Locator, invoiceNumber: string): Promise<void> {
    const link = this.invoiceLink(invoiceNumber);
    await box.fill(invoiceNumber);
    await this.applySearchIdFilter(box);
    await expect(link, `Invoice ${invoiceNumber} should be found by the Search ID filter`).toBeVisible({
      timeout: 60_000,
    });
    await expect(link).toHaveCount(1);
    expect((await link.innerText()).trim(), 'Displayed invoice number').toBe(invoiceNumber);
  }

  /** Opens the matching invoice, detecting whether it opens in a popup or the same tab. */
  async openInvoice(invoiceNumber: string): Promise<{ invoice: InvoicePage; openedIn: InvoiceOpenedIn }> {
    return InvoicePage.openFromLink(this.page, this.invoiceLink(invoiceNumber));
  }
}
