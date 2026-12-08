import { expect, Locator, Page } from '@playwright/test';
import {
  GROUP_ID_PATTERN,
  REGISTRATION_ID_PATTERN,
  readMatch,
} from '../../utils/test-data';

/**
 * Event Registration Detail page. The application has two variants:
 *  - ".../registration-detail/<id>/single" (opened from the Registration ID link) - shows the
 *    Registration ID and status but NOT the Group ID.
 *  - ".../registration-detail/<id>/group"  (opened from the Group ID link or after registering) -
 *    shows the Group ID in the header and the Registration ID in the Registrant List.
 */
export class RegistrationDetailPage {
  readonly page: Page;
  readonly groupIdText: Locator;
  /** Any text on the page that looks like a Registration ID. NOT reliable on its own: see `registrationIdCells`. */
  readonly registrationIdText: Locator;
  /**
   * The Registration ID cells of the Registrant List table (group page). Only these are used to READ the ID: the
   * breadcrumb at the top of the page can still show the previously viewed registration (seen when the second event
   * opened right after the first one's tests), and it comes before the table, so a "first match on the page" read
   * returned the other event's ID.
   */
  readonly registrationIdCells: Locator;
  readonly registrationStatus: Locator;

  constructor(page: Page) {
    this.page = page;
    this.groupIdText = page.getByText(GROUP_ID_PATTERN);
    this.registrationIdText = page.getByText(REGISTRATION_ID_PATTERN);
    this.registrationIdCells = page.getByRole('cell', { name: REGISTRATION_ID_PATTERN });
    this.registrationStatus = page.getByText(/Registration Status:/i);
  }

  /**
   * Opens a registration detail page. Any query string (for example
   * "?openPayment=true", which pops up the payment window) is removed so the
   * page is checked exactly as a user normally sees it.
   */
  async open(registrationDetailUrl: string): Promise<void> {
    const url = new URL(registrationDetailUrl);
    url.search = '';
    await this.page.goto(url.toString());
    await this.verifyLoaded();
  }

  /**
   * Straight after registering, the application opens this page with "?openPayment=true", which can pop up
   * its payment window. The tests share ONE page, so that window must not stay open and cover the side menu
   * for the next test. This closes it the way a user would (Escape) - no reload, no navigation.
   * Best effort: returns whether a window was shown and closed, and never fails the test.
   */
  async dismissPopupIfShown(): Promise<boolean> {
    const dialog = this.page.getByRole('dialog').first();
    if (!(await dialog.isVisible().catch(() => false))) return false;
    await this.page.keyboard.press('Escape');
    return dialog.waitFor({ state: 'hidden', timeout: 10_000 }).then(
      () => true,
      () => false
    );
  }

  /**
   * The page has loaded when its own Registration ID is shown. On the group page that is the Registrant List cell
   * (the breadcrumb renders early and can be stale, so it proves nothing); on the single page any ID text will do.
   */
  async verifyLoaded(): Promise<void> {
    await expect(this.page).toHaveURL(/\/events\/registration-detail\//, { timeout: 60_000 });
    if (new URL(this.page.url()).pathname.endsWith('/group')) {
      await expect(
        this.registrationIdCells.first(),
        'The Registrant List did not show a Registration ID on the group registration page'
      ).toBeVisible({ timeout: 60_000 });
    } else {
      await expect(this.registrationIdText.first()).toBeVisible({ timeout: 60_000 });
    }
  }

  /** Group ID from the registration detail header (group variant only). */
  async readGroupId(): Promise<string> {
    await expect(this.groupIdText.first()).toBeVisible();
    return readMatch(this.groupIdText, GROUP_ID_PATTERN, 'Group ID');
  }

  /** Registration ID from the Registrant List table (never from the breadcrumb or other text on the page). */
  async readRegistrationId(): Promise<string> {
    await expect(
      this.registrationIdCells.first(),
      'The Registrant List did not show a Registration ID'
    ).toBeVisible({ timeout: 60_000 });
    return readMatch(this.registrationIdCells, REGISTRATION_ID_PATTERN, 'Registration ID');
  }

  /**
   * Checks the IDs shown on the page against the stored ones.
   * Returns whether the Group ID is displayed on this page variant, so the
   * caller can report the limitation instead of silently skipping the check.
   */
  async verifyDisplayedIds(expected: { groupId: string; registrationId: string }): Promise<{ groupIdDisplayed: boolean }> {
    await this.verifyLoaded();

    // The page variant (from the address) tells us whether a Group ID is shown. This avoids
    // checking too early, before the header has rendered.
    const groupIdDisplayed = new URL(this.page.url()).pathname.endsWith('/group');
    if (groupIdDisplayed) {
      // Group page: the ID is read from the Registrant List table only.
      expect(await this.readRegistrationId(), 'Displayed Registration ID').toBe(expected.registrationId);
    } else {
      // Single page: the expected ID must be displayed (exact text).
      await expect(
        this.page.getByText(expected.registrationId, { exact: true }).first(),
        `Registration ID ${expected.registrationId} should be displayed on the registration page`
      ).toBeVisible();
    }
    if (groupIdDisplayed) {
      expect(await this.readGroupId(), 'Displayed Group ID').toBe(expected.groupId);
    } else {
      await expect(this.groupIdText, 'The single-registration page should not show a Group ID').toHaveCount(0);
    }
    return { groupIdDisplayed };
  }

  /**
   * Verifies "Registration Status: Complete" when the page shows a status.
   * Returns false if no status is displayed (nothing to verify).
   */
  async verifyStatusCompleteIfDisplayed(): Promise<boolean> {
    if ((await this.registrationStatus.count()) === 0) return false;
    await expect(this.registrationStatus.first()).toContainText(/Registration Status:\s*Complete/i);
    return true;
  }

  /**
   * Hard refresh (ignore browser cache) on Registration Details after a successful register.
   * Strips query strings such as "?openPayment=true", reloads, waits for content, and re-checks IDs.
   */
  async hardRefreshRegistrationDetail(
    expected: { groupId: string; registrationId: string },
    cleanDetailUrl?: string
  ): Promise<void> {
    await this.verifyLoaded();

    const url = new URL(cleanDetailUrl?.trim() || this.page.url());
    url.search = '';
    const target = url.toString();

    if (this.page.url() !== target) {
      await this.page.goto(target, { waitUntil: 'domcontentloaded' });
      await this.verifyLoaded();
      await this.verifyDisplayedIds(expected);
    }

    const cdp = await this.page.context().newCDPSession(this.page);
    try {
      await Promise.all([
        this.page.waitForLoadState('domcontentloaded'),
        cdp.send('Page.reload', { ignoreCache: true }),
      ]);
    } finally {
      await cdp.detach();
    }

    await this.verifyLoaded();
    await this.page.waitForLoadState('networkidle').catch(() => undefined);
    await this.verifyDisplayedIds(expected);
  }

  /**
   * Passive check: the post-register workflow must not open sd-payment-gateway-popup
   * (for example via ?openPayment=true). No click on Complete Payment.
   */
  async expectPaymentGatewayPopupAbsent(): Promise<void> {
    await this.verifyLoaded();
    await this.page.waitForLoadState('networkidle').catch(() => undefined);
    await expect(
      this.page.locator('sd-payment-gateway-popup'),
      'The Complete Payment gateway popup (sd-payment-gateway-popup) opened, but it must not be accessible when credit card payments are disabled'
    ).toHaveCount(0, { timeout: 15_000 });
  }

  /**
   * CRITICAL CHECK: "Complete Payment" must NOT be available.
   * The page must be fully loaded first, so "absent" cannot simply mean
   * "not loaded yet". Buttons, links, menu items and any visible text that says
   * "Complete Payment" all count as a failure. (Ordinary sentences such as
   * "...complete your payment at your earliest convenience" do not match.)
   */
  async expectCompletePaymentAbsent(): Promise<void> {
    await this.verifyLoaded();
    await this.page.waitForLoadState('networkidle').catch(() => undefined);

    const completePayment = /Complete Payment/i;
    const paymentAction = this.page
      .getByRole('button', { name: completePayment })
      .or(this.page.getByRole('link', { name: completePayment }))
      .or(this.page.getByRole('menuitem', { name: completePayment }))
      .or(this.page.getByText(completePayment).filter({ visible: true }));

    await expect(
      paymentAction,
      '"Complete Payment" is visible on the registration detail page, but it must be absent for the MOL user'
    ).toHaveCount(0);
  }
}
