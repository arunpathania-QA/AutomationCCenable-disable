import { expect, type Locator } from '@playwright/test';
import { attachScreenshot } from '../../utils/evidence';
import { BasePage } from './base-page';

/** Headless CI gateways often need longer; each wait is capped at 90s. */
function paymentModalTimeoutMs(localMs: number, ciMs = 90_000): number {
  const ms = process.env.CI ? ciMs : localMs;
  return Math.min(ms, 90_000);
}

/** Authorize / sd-payment-gateway-popup — assert popup + Pay enabled; never click Pay. */
export class PaymentCardModal extends BasePage {
  paymentOverlay() {
    return this.page
      .getByRole('dialog')
      .filter({ hasText: /Complete Payment/i })
      .or(this.page.locator('sd-payment-gateway-popup').filter({ hasText: /Credit Card Details/i }))
      .last();
  }

  private async scrollPaymentModal(overlay = this.paymentOverlay()) {
    const scrollTargets = overlay.locator('.modal-body, .stripe-popup, .modal-content, sd-payment-gateway-popup');
    const count = await scrollTargets.count();
    for (let i = 0; i < count; i++) {
      await scrollTargets
        .nth(i)
        .evaluate((el) => {
          el.scrollTop = el.scrollHeight;
        })
        .catch(() => undefined);
    }
    await this.page.mouse.wheel(0, 800).catch(() => undefined);
  }

  /** Popup open, card form present, Pay $… visible and enabled (no Pay click). */
  async expectPaymentPopupReady() {
    const overlayTimeout = paymentModalTimeoutMs(30_000, 90_000);
    const innerTimeout = paymentModalTimeoutMs(20_000, 45_000);
    const payPollTimeout = paymentModalTimeoutMs(25_000, 90_000);
    const payEnabledTimeout = paymentModalTimeoutMs(10_000, 30_000);

    const overlay = this.paymentOverlay();
    await expect(overlay).toBeVisible({ timeout: overlayTimeout });
    await expect(overlay.getByText('Credit Card Details')).toBeVisible({ timeout: innerTimeout });
    await expect(overlay.locator('#NameOnCard').or(overlay.getByPlaceholder('Name on Card'))).toBeVisible({
      timeout: innerTimeout,
    });

    await this.scrollPaymentModal(overlay);

    const payAnchor = overlay.locator('a.btn-success, a.edit-btn-width').filter({ hasText: /\bPay\s*\$/i }).first();

    const payVisible = await expect
      .poll(
        async () => {
          await this.scrollPaymentModal(overlay);
          if (await payAnchor.isVisible().catch(() => false)) return true;
          return overlay
            .getByText(/\bPay\s*\$[\d,.]+/i)
            .first()
            .isVisible()
            .catch(() => false);
        },
        { timeout: payPollTimeout, message: 'Waiting for Pay $… in payment dialog' },
      )
      .toBe(true)
      .then(() => true)
      .catch(() => false);

    if (!payVisible) {
      throw new Error('Payment dialog open but Pay $… control not found after scroll.');
    }

    if (await payAnchor.isVisible().catch(() => false)) {
      await expect(payAnchor).toBeEnabled({ timeout: payEnabledTimeout });
    }
  }

  async expectCardEntryVisible() {
    await this.expectPaymentPopupReady();
  }

  async expectPayAmountVisible() {
    await this.expectPaymentPopupReady();
  }

  async expectNameOnCardField() {
    const overlay = this.paymentOverlay();
    await expect(overlay.locator('#NameOnCard').or(overlay.getByPlaceholder('Name on Card'))).toBeVisible({
      timeout: 20_000,
    });
  }

  async expectCompletePaymentHeading() {
    await expect(this.paymentOverlay().getByText('Complete Payment', { exact: true })).toBeVisible({
      timeout: 20_000,
    });
  }

  async expectCreditCardSelectPayment() {
    await expect(this.page.getByText('Credit Card Select Payment')).toBeVisible({ timeout: 20_000 });
    const proceed = this.page.getByRole('button', { name: 'Proceed', exact: true });
    await expect(proceed).toBeVisible({ timeout: 15_000 });
    await expect(proceed).toBeEnabled({ timeout: 15_000 });
    await this.captureProceed('enabled-visible');
  }

  /** Screenshot for the report: Proceed is on screen and enabled, and the page after it is clicked. */
  private async captureProceed(when: 'enabled-visible' | 'after-click') {
    console.log(`[Proceed] screenshot ${when} url=${this.page.url()}`);
    await attachScreenshot(this.page, `proceed-${when}.png`);
  }

  private async clickEnabledProceed(proceed: Locator, timeout: number) {
    await expect(proceed).toBeVisible({ timeout });
    await expect(proceed).toBeEnabled({ timeout });
    await proceed.scrollIntoViewIfNeeded().catch(() => undefined);
    await this.captureProceed('enabled-visible');
    await proceed.click();
    console.log(`[Proceed] clicked url=${this.page.url()}`);
    await this.page.waitForTimeout(1_000).catch(() => undefined);
    await this.captureProceed('after-click');
  }

  /** Revenue payment detail: `<a class="btn btn-primary edit-btn-width"> Proceed </a>` */
  private paymentDetailProceed() {
    return this.page
      .locator('a.btn-primary.edit-btn-width, a.edit-btn-width.btn-primary, a.edit-btn-width')
      .filter({ hasText: /Proceed/i })
      .first();
  }

  private creditCardSelectProceed() {
    return this.page
      .getByRole('link', { name: /^\s*Proceed\s*$/i })
      .or(this.paymentDetailProceed())
      .or(this.page.getByText(/^\s*Proceed\s*$/i))
      .first();
  }

  async clickPaymentDetailProceed() {
    await this.page.locator('.loader').first().waitFor({ state: 'hidden', timeout: 60_000 }).catch(() => undefined);
    await this.page.getByText('Loading...', { exact: true }).waitFor({ state: 'hidden', timeout: 60_000 }).catch(() => undefined);

    await expect
      .poll(
        async () => {
          const proceedVisible = await this.paymentDetailProceed().isVisible().catch(() => false);
          if (!proceedVisible) return false;
          const amountField = this.page.getByRole('spinbutton', { name: /0\.00/i }).first();
          if (await amountField.isVisible().catch(() => false)) {
            const value = (await amountField.inputValue().catch(() => '')).trim();
            if (value === '' || value === '0' || value === '0.00') return false;
          }
          return true;
        },
        { timeout: 60_000, message: 'Waiting for payment detail Proceed and applied amount' },
      )
      .toBeTruthy();

    await this.clickEnabledProceed(this.paymentDetailProceed(), 15_000);
  }

  async proceedPaymentDetailPage() {
    await expect(this.page.getByRole('spinbutton', { name: 'Payment Number' })).toBeVisible({
      timeout: 45_000,
    });
    await expect(this.page.getByText(/Total Amount Applied/i)).toBeVisible({ timeout: 45_000 });
    await this.clickPaymentDetailProceed();
  }

  /**
   * My Transactions overlay or Payment Detail tab after Pay Invoice — wait for UI, then Proceed (not Pay).
   */
  async proceedToPaymentGateway() {
    const stepTimeout = paymentModalTimeoutMs(20_000, 60_000);
    const navTimeout = paymentModalTimeoutMs(45_000, 90_000);

    if (await this.paymentOverlay().isVisible({ timeout: 2_000 }).catch(() => false)) {
      return;
    }

    const onPaymentDetail = /\/pages\/revenue\/payment\/detail\//i.test(this.page.url());

    if (!onPaymentDetail) {
      if (
        await this.page.getByText('Credit Card Select Payment').isVisible({ timeout: stepTimeout }).catch(() => false)
      ) {
        await this.clickEnabledProceed(this.creditCardSelectProceed(), stepTimeout);
        await expect(this.paymentOverlay())
          .toBeVisible({ timeout: paymentModalTimeoutMs(30_000, 90_000) })
          .catch(() => undefined);
        return;
      }
      await this.page.waitForURL(/\/pages\/revenue\/payment\/detail\//i, { timeout: navTimeout }).catch(() => undefined);
    }

    if (
      /\/pages\/revenue\/payment\/detail\//i.test(this.page.url()) ||
      (await this.page.getByRole('spinbutton', { name: 'Payment Number' }).isVisible({ timeout: 5_000 }).catch(() => false))
    ) {
      await this.proceedPaymentDetailPage();
      await expect(this.paymentOverlay())
        .toBeVisible({ timeout: paymentModalTimeoutMs(30_000, 90_000) })
        .catch(() => undefined);
    }
  }

  async closeWithoutPaying() {
    const overlay = this.paymentOverlay();
    const close = overlay
      .getByRole('button', { name: 'Close' })
      .or(overlay.locator('a.edit-btn-width').filter({ hasText: /^Cancel$/i }))
      .or(overlay.getByRole('link', { name: /^Cancel$/i }));
    await expect(close.first()).toBeVisible({ timeout: 15_000 });
    await close.first().click();
    await expect(overlay).toBeHidden({ timeout: 15_000 }).catch(() => undefined);
  }
}