import { expect } from '@playwright/test';
import { BasePage } from '../Abstract/base-page';
import { PaymentCardModal } from '../Abstract/payment-card.modal';

/** Registration detail page (Registration Details tab) — payment buttons / no stray popup. */
export class RegistrationDetailPaymentPage extends BasePage {
  private readonly cardModal = new PaymentCardModal(this.page);

  async openRegistrationDetailsTab() {
    const onInvoice = await this.page.getByText('Bill To:').isVisible().catch(() => false);
    const tab = this.page.locator('a').filter({ hasText: /^Registration Details$/i }).first();
    if (onInvoice || (await tab.isVisible().catch(() => false))) {
      await tab.click();
    }
    await expect(this.page.getByText('Registration Status: Complete')).toBeVisible({ timeout: 30_000 });
  }

  /** Reg detail view (not Invoice tab): status banner + Complete Payment when due. */
  async expectRegistrationDetailReady() {
    await this.openRegistrationDetailsTab();
    await expect(this.page.getByRole('button', { name: /Complete Payment:\s*\$/i })).toBeVisible({
      timeout: 30_000,
    });
  }

  async expectCompletePaymentButtonVisible() {
    await expect(this.page.getByRole('button', { name: /Complete Payment:\s*\$/i })).toBeVisible({
      timeout: 30_000,
    });
  }

  async expectCompletePaymentButtonHidden() {
    await expect(this.page.getByRole('button', { name: /Complete Payment:\s*\$/i })).toHaveCount(0, {
      timeout: 10_000,
    });
  }

  /** Opens Complete Payment on reg detail — asserts gateway popup; does not click Pay. */
  async openCompletePaymentModal() {
    await this.openRegistrationDetailsTab();
    const btn = this.page.getByRole('button', { name: /Complete Payment:\s*\$/i });
    await expect(btn).toBeVisible({ timeout: 30_000 });
    await btn.click();
    await this.cardModal.expectPaymentPopupReady();
  }

  async assertNoPaymentPopupOnLoad() {
    await this.openRegistrationDetailsTab();
    await expect(this.page.locator('sd-payment-gateway-popup')).toHaveCount(0, { timeout: 5_000 });
  }

  async closePaymentModal() {
    await this.cardModal.closeWithoutPaying();
  }

  cardModalPage() {
    return this.cardModal;
  }
}