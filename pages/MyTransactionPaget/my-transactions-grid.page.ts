import { expect, type Locator } from '@playwright/test';
import { BasePage } from '../Abstract/base-page';
import { PaymentCardModal } from '../Abstract/payment-card.modal';
import { rowContextMenuHost, searchGridAndGetRow } from '../Abstract/grid-row-scope';
import { pause } from '../../utils/pause';

export class MyTransactionsGridPage extends BasePage {
  searchIdBox() {
    return this.page.getByRole('textbox', { name: 'Search ID' });
  }

  async rowBySearchId(searchId: string): Promise<Locator> {
    return searchGridAndGetRow(this.page, this.searchIdBox(), searchId, searchId);
  }

  /** Always search "Inv {digits}" from registration handoff (not "#10004795"). */
  async rowByInvoiceSearchId(invoiceSearchId: string): Promise<Locator> {
    const normalized = invoiceSearchId.trim();
    return this.rowBySearchId(normalized);
  }

  async expectContextMenuOnRow(row: Locator) {
    const menu = rowContextMenuHost(row);
    await expect(menu).toBeVisible({ timeout: 30_000 });
  }

  async openRowContextMenu(row: Locator) {
    const menu = rowContextMenuHost(row);
    await expect(menu).toBeVisible({ timeout: 20_000 });
    await menu.click();
    await pause(500);
  }

  /** Pay Invoice scoped to the row (or page-level button only after row is the sole match). */
  async clickPayInvoiceForRow(row: Locator) {
    await this.openRowContextMenu(row).catch(() => undefined);
    const inRow = row.getByRole('button', { name: 'Pay Invoice' });
    if (await inRow.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await inRow.click();
      const payNavTimeout = process.env.CI ? 90_000 : 45_000;
      await Promise.race([
        this.page.waitForURL(/\/pages\/revenue\/payment\/detail\//i, { timeout: payNavTimeout }),
        this.page.getByText('Credit Card Select Payment').waitFor({ state: 'visible', timeout: payNavTimeout }),
      ]).catch(() => undefined);
      await pause(400);
      return;
    }
    const links = row.getByRole('link', { name: /^Inv\b/i });
    if (await links.first().isVisible().catch(() => false)) {
      await links.first().click();
      return;
    }
    await expect(this.page.getByRole('button', { name: 'Pay Invoice' })).toBeVisible({ timeout: 15_000 });
    await this.page.getByRole('button', { name: 'Pay Invoice' }).click();
  }

  async proceedCreditCardPayment() {
    await new PaymentCardModal(this.page).proceedToPaymentGateway();
  }
}