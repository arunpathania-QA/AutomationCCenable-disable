import { expect, Locator, Page } from '@playwright/test';
import { InvoicePage, InvoiceOpenedIn } from '../invoice/invoice.page';
import { activityTracker, waitForAppIdle } from '../../utils/app-activity';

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
    await waitForAppIdle(this.page, 1_500, 60_000);
    return { box: searchId.first(), label: 'Search ID' };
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

  private async clearSearchIdFilter(box: Locator): Promise<void> {
    const header = box.locator('xpath=ancestor::th | ancestor::td').first();
    const icons = header.locator('em, i, [class*="fa-"]');
    if ((await icons.count()) > 0) {
      await icons.first().click({ timeout: 5_000 }).catch(() => undefined);
    } else {
      await box.clear();
      await box.press('Enter');
    }
    await waitForAppIdle(this.page, 1_000, 15_000);
  }

  /**
   * Searches using the stored invoice number and verifies exactly one matching row.
   * The grid can load slowly after a new registration; the filter is retried with app-idle waits.
   */
  async searchInvoice(box: Locator, invoiceNumber: string): Promise<void> {
    const link = this.invoiceLink(invoiceNumber);
    let lastError = '';

    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) {
        await this.clearSearchIdFilter(box);
        await this.page.waitForTimeout(2_000);
      }
      await box.fill(invoiceNumber);
      await this.applySearchIdFilter(box);
      await waitForAppIdle(this.page, 1_500, 30_000);

      try {
        await expect(link, `Invoice ${invoiceNumber} should be found by the search`).toBeVisible({
          timeout: attempt === 0 ? 60_000 : 90_000,
        });
        await expect(this.page.getByText(/of 1 Records/), 'The search should return exactly one record').toBeVisible({
          timeout: 30_000,
        });
        await expect(link).toHaveCount(1);
        expect((await link.innerText()).trim(), 'Displayed invoice number').toBe(invoiceNumber);
        return;
      } catch (error) {
        lastError = error instanceof Error ? error.message.split('\n')[0] : String(error);
      }
    }

    throw new Error(
      `Invoice ${invoiceNumber} was not listed in My Transactions after searching the "Search ID" filter ` +
        `(3 attempts). The invoice was already verified on My Registrations in this run; the transactions list ` +
        'may still be indexing. Last error: ' +
        lastError
    );
  }

  /** Opens the matching invoice, detecting whether it opens in a popup or the same tab. */
  async openInvoice(invoiceNumber: string): Promise<{ invoice: InvoicePage; openedIn: InvoiceOpenedIn }> {
    return InvoicePage.openFromLink(this.page, this.invoiceLink(invoiceNumber));
  }
}
