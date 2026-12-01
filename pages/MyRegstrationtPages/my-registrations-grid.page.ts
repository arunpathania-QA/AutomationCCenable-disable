import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../Abstract/base-page';
import { rowActionsToggle, searchGridAndGetRow } from '../Abstract/grid-row-scope';
import { pause } from '../../utils/pause';

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class MyRegistrationsGridPage extends BasePage {
  searchGroupIdBox() {
    return this.page.getByRole('textbox', { name: 'Search Group ID' });
  }

  searchRegistrationIdBox() {
    return this.page.getByRole('textbox', { name: 'Search Registration ID' });
  }

  async rowByGroupId(groupId: string): Promise<Locator> {
    return searchGridAndGetRow(this.page, this.searchGroupIdBox(), groupId, groupId);
  }

  async rowByRegistrationId(registrationId: string): Promise<Locator> {
    return searchGridAndGetRow(this.page, this.searchRegistrationIdBox(), registrationId, registrationId);
  }

  /** Open row actions (gear / ellipsis) for the matched row only. */
  async openRowActionsMenu(row: Locator) {
    const toggle = rowActionsToggle(row);
    if (await toggle.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await toggle.click();
      await pause(500);
      return;
    }
    const fallback = row.locator('.clearfix.btn-group > a').nth(1);
    await expect(fallback).toBeVisible({ timeout: 10_000 });
    await fallback.click();
    await pause(500);
  }

  async clickPayNowInRow(row: Locator) {
    await this.openRowActionsMenu(row);
    const menu = this.page.locator('.cdk-overlay-pane, .dropdown-menu').filter({ hasText: 'Pay Now' });
    const payNow = menu
      .getByText('Pay Now', { exact: true })
      .or(row.getByText('Pay Now', { exact: true }))
      .or(this.page.getByText('Pay Now', { exact: true }))
      .first();
    await expect(payNow).toBeVisible({ timeout: 15_000 });
    await payNow.click();
    await Promise.race([
      this.page.waitForURL(/\/pages\/revenue\/payment\/detail\//i, { timeout: 45_000 }),
      this.page.getByText('Credit Card Select Payment').waitFor({ state: 'visible', timeout: 45_000 }),
      this.page.locator('sd-payment-gateway-popup').waitFor({ state: 'visible', timeout: 45_000 }),
    ]).catch(() => undefined);
    await pause(500);
  }

  /** Opens invoice detail in a new tab — returns the popup page. */
  async openInvoiceFromRow(row: Locator, page: Page): Promise<Page> {
    const popupPromise = page.waitForEvent('popup', { timeout: 30_000 }).catch(() => null);
    const invLink = row.getByRole('link', { name: /^Inv\b/i }).first();
    await expect(invLink).toBeVisible({ timeout: 20_000 });
    await invLink.click();
    const popup = await popupPromise;
    if (popup) return popup;
    throw new Error('Expected invoice link to open a popup window');
  }

  async openRegistrationDetailByGroupId(groupId: string) {
    const row = await this.rowByGroupId(groupId);
    const groupLink = row.getByRole('link', {
      name: new RegExp(`^${escapeRegExp(groupId.substring(0, Math.min(groupId.length, 20)))}`),
    });
    await expect(groupLink.first()).toBeVisible({ timeout: 20_000 });
    await groupLink.first().click();
    await expect(this.page.getByText('Registration Status: Complete')).toBeVisible({ timeout: 45_000 });
    await expect(this.page.getByText(groupId)).toBeVisible({ timeout: 30_000 });
  }
}