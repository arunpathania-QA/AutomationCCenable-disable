import { expect } from '@playwright/test';
import { BasePage } from '../Abstract/base-page';
import {
  parseInvoiceNumberFromHashText,
  toMyTransactionsInvoiceSearchId,
} from '../../utils/payment-ui-invoice-format';

export type RegistrationInvoiceRef = {
  invoiceNumber: string;
  /** Format for My Transactions "Search ID" — e.g. Inv 10004795 */
  invoiceSearchId: string;
};

/**
 * After registration complete: Invoice tab/link → Bill To → read #10004795 from detail markup.
 */
export class RegistrationDetailInvoiceReader extends BasePage {
  async readInvoiceFromDetail(): Promise<RegistrationInvoiceRef> {
    const invoiceLink = this.page.locator('a').filter({ hasText: 'Invoice' }).first();
    await expect(invoiceLink).toBeVisible({ timeout: 30_000 });
    await invoiceLink.click();

    await expect(this.page.getByText('Bill To:')).toBeVisible({ timeout: 45_000 });

    const numberParagraph = this.page
      .locator('p')
      .filter({ hasText: /^#\d+/ })
      .or(this.page.locator('td.text-right.text-bold p[style*="margin:0px"]'))
      .or(this.page.locator('p[style*="margin:0px"]').filter({ hasText: /^#\d+/ }));

    await expect(numberParagraph.first()).toBeVisible({ timeout: 30_000 });
    const raw = (await numberParagraph.first().innerText()).trim();
    const invoiceNumber = parseInvoiceNumberFromHashText(raw);

    console.log(`[Invoice] number=${invoiceNumber} searchId=${toMyTransactionsInvoiceSearchId(invoiceNumber)}`);

    const registrationTab = this.page.locator('a').filter({ hasText: /^Registration Details$/i }).first();
    if (await registrationTab.isVisible().catch(() => false)) {
      await registrationTab.click();
      await expect(this.page.getByText('Registration Status: Complete')).toBeVisible({ timeout: 30_000 });
    }

    return {
      invoiceNumber,
      invoiceSearchId: toMyTransactionsInvoiceSearchId(invoiceNumber),
    };
  }
}