import { expect } from '@playwright/test';
import { BasePage } from '../Abstract/base-page';
import { pause } from '../../utils/pause';

/** Preview 8 — My Transactions list (`Search ID` for `Inv …`). */
export const MY_TRANSACTIONS_LIST_PATH = '/pages/revenue/my-transactions';

export class MyTransactionsNavigationPage extends BasePage {
  private searchIdBox() {
    return this.page.getByRole('textbox', { name: 'Search ID' });
  }

  private async onMyTransactionsList(): Promise<boolean> {
    return this.searchIdBox().isVisible().catch(() => false);
  }

  /** Let the grid paint and spinners clear before callers search Inv … */
  private async waitForListReady() {
    await expect(this.searchIdBox()).toBeVisible({ timeout: 45_000 });
    await expect(this.searchIdBox()).toBeEnabled({ timeout: 30_000 });
    await this.page
      .getByText('Loading...', { exact: true })
      .waitFor({ state: 'hidden', timeout: 60_000 })
      .catch(() => undefined);
    await this.page.locator('.loader').first().waitFor({ state: 'hidden', timeout: 60_000 }).catch(() => undefined);
    await this.page.getByRole('row').first().waitFor({ state: 'visible', timeout: 45_000 }).catch(() => undefined);
    await pause(750);
  }

  async openMyTransactions() {
    if (!(await this.onMyTransactionsList())) {
      const override =
        process.env.PAYMENT_UI_MY_TRANSACTIONS_URL?.trim() ||
        process.env.PAYMENT_UI_MY_TRANSACTIONS_PATH?.trim() ||
        MY_TRANSACTIONS_LIST_PATH;

      if (override.startsWith('http')) {
        await this.page.goto(override, { waitUntil: 'domcontentloaded' });
      } else {
        const path = override.startsWith('/') ? override : `/${override}`;
        await this.gotoAppPath(path);
      }
    }

    await this.waitForListReady();
  }
}