import { expect } from '@playwright/test';
import { BasePage } from '../Abstract/base-page';
import { PaymentCardModal } from '../Abstract/payment-card.modal';
import { pause } from '../../utils/pause';

export class InvoiceDetailPage extends BasePage {
  private readonly cardModal = new PaymentCardModal(this.page);

  async openGeneralTab(invoiceUuid: string) {
    await this.gotoAppPath(`/pages/revenue/invoice/detail/${invoiceUuid}/general`);
    await expect(this.page.getByRole('button', { name: 'Pay Invoice' })).toBeVisible({ timeout: 45_000 });
  }

  async expectUnpaidForGroup(groupIdPrefix: string) {
    await expect(this.page.getByText('UNPAID')).toBeVisible({ timeout: 20_000 });
    await expect(this.page.getByText(new RegExp(escapeRegex(groupIdPrefix)))).toBeVisible({ timeout: 20_000 });
    await expect(this.page.getByRole('columnheader', { name: 'Who is this for?' })).toBeVisible({
      timeout: 15_000,
    });
  }

  async clickPayInvoice() {
    const payBtn = this.page.getByRole('button', { name: 'Pay Invoice' });
    await expect(payBtn).toBeVisible({ timeout: 30_000 });
    await expect(payBtn).toBeEnabled({ timeout: 15_000 });
    await payBtn.click();
    await Promise.race([
      this.page.waitForURL(/\/pages\/revenue\/payment\/detail\//i, { timeout: 60_000 }),
      this.page.getByText('Credit Card Select Payment').waitFor({ state: 'visible', timeout: 60_000 }),
      this.page.locator('sd-payment-gateway-popup').waitFor({ state: 'visible', timeout: 60_000 }),
    ]).catch(() => undefined);
    await pause(400);
  }

  async openCardPaymentAndAssertNoCharge() {
    await this.clickPayInvoice();
    await this.cardModal.proceedToPaymentGateway();
    await this.cardModal.expectPaymentPopupReady();
  }

  async closePaymentOverlay() {
    await this.page.locator('.cdk-overlay-backdrop').click({ force: true }).catch(() => undefined);
    await this.cardModal.closeWithoutPaying();
  }

  paymentCardModal() {
    return this.cardModal;
  }
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}