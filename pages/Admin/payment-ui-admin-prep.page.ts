import { expect, type Page } from '@playwright/test';
import type { PaymentUiAdminPrepOptions } from '../../data/payment-ui-admin-prep.config';
import { getPaymentUiAdminUser } from '../../data/payment-ui-admin-user';
import { RegistrantLoginPage } from '../RegistrationtProcess/registrant-login.page';
import { pause } from '../../utils/pause';

/**
 * Admin setup before Payment UI registration: event visible to everyone + registrant role can pay invoices.
 */
export class PaymentUiAdminPrepPage {
  constructor(private readonly page: Page) {}

  async run(options: PaymentUiAdminPrepOptions): Promise<void> {
    console.log('[Payment UI Admin] starting pre-registration setup');

    const { email, password } = getPaymentUiAdminUser();
    const login = new RegistrantLoginPage(this.page);
    await login.open();
    await login.login(email, password);

    await this.prepareBeforeRegistration(options);
    console.log('[Payment UI Admin] pre-registration setup complete');
  }

  /** Use when admin session is already active (e.g. after event creation). */
  async prepareBeforeRegistration(options: PaymentUiAdminPrepOptions): Promise<void> {
    if (!options.skipEventVisibility) {
      await this.ensureEventVisibleToEveryone(options);
    } else {
      console.log('[Payment UI Admin] skipping event visibility (already Everyone from creation)');
    }
    await this.ensurePayMyInvoicesPermission(options);
  }

  private async currentVisibilitySelection(): Promise<string> {
    const header = this.page.locator('#stickyheader').first();
    const whoSees = header.getByText(/Who sees this\?/i).first();
    if (await whoSees.isVisible().catch(() => false)) {
      const block = whoSees.locator('xpath=ancestor::motion.div | ancestor::div[1]').first();
      const text = (await block.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
      const match =
        text.match(/Everyone at AASB/i) ||
        text.match(/\bEveryone\b/i) ||
        text.match(/Specific [A-Za-z]+/i);
      if (match) return match[0];
    }
    const trigger = header
      .locator('a, button, [role="button"]')
      .filter({ hasText: /Everyone|Specific People|Specific Organizations/i })
      .first();
    return (await trigger.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  }

  /** Target is plain "Everyone" — do not treat "Everyone at AASB" as satisfied. */
  private async isEventVisibleToAudience(options: PaymentUiAdminPrepOptions): Promise<boolean> {
    const target = options.visibilityAudienceLabel.trim();
    const current = await this.currentVisibilitySelection();

    if (target.toLowerCase() === 'everyone') {
      if (/Everyone at AASB/i.test(current)) return false;
      return /^Everyone$/i.test(current.trim());
    }
    return new RegExp(`^${target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i').test(current.trim());
  }

  private visibilityAudienceModal() {
    return this.page
      .locator('.cdk-overlay-pane, [role="dialog"], .mat-dialog-container, .modal-content')
      .filter({ hasText: /Who can see this event\?/i })
      .first();
  }

  private async openVisibilityAudiencePicker(): Promise<void> {
    const header = this.page.locator('#stickyheader').first();
    const triggers = [
      header.locator('a, button, [role="button"]').filter({ hasText: /Everyone at AASB/i }).first(),
      header.locator('a, button, [role="button"]').filter({ hasText: /^Everyone$/i }).first(),
      header.getByText(/Who sees this\?/i).locator('xpath=following::*[self::a or self::button][1]').first(),
      this.page.getByText(/Who sees this\?/i).first(),
    ];

    for (let attempt = 1; attempt <= 2; attempt++) {
      for (const trigger of triggers) {
        if (await trigger.isVisible().catch(() => false)) {
          await trigger.click({ force: true });
          break;
        }
      }

      const opened =
        (await this.page.getByText(/Who can see this event\?/i).isVisible().catch(() => false)) ||
        (await this.visibilityAudienceModal().isVisible().catch(() => false));
      if (opened) return;

      await pause(500);
    }

    await expect(this.page.getByText(/Who can see this event\?/i).first()).toBeVisible({ timeout: 15_000 });
  }

  private async selectEveryoneInVisibilityOverlay(options: PaymentUiAdminPrepOptions): Promise<void> {
    await expect(this.page.getByText(/Who can see this event\?/i).first()).toBeVisible({ timeout: 20_000 });

    const everyoneCheckbox = this.page.getByRole('checkbox', { name: 'iconsEveryone', exact: true });
    await expect(everyoneCheckbox).toBeVisible({ timeout: 10_000 });
    if (!(await everyoneCheckbox.isChecked().catch(() => false))) {
      await everyoneCheckbox.check({ force: true });
    }
    await expect(everyoneCheckbox).toBeChecked({ timeout: 5_000 });
  }

  async ensureEventVisibleToEveryone(options: PaymentUiAdminPrepOptions): Promise<void> {
    const generalUrl = `/pages/events/${options.eventId}/general`;
    await this.page.goto(generalUrl, { waitUntil: 'domcontentloaded' });
    await expect(this.page.getByText('General', { exact: true })).toBeVisible({ timeout: 45_000 });
    await this.page.locator('#stickyheader').first().waitFor({ state: 'visible', timeout: 30_000 }).catch(() => undefined);

    if (await this.isEventVisibleToAudience(options)) {
      console.log(`[Payment UI Admin] event visibility already "${options.visibilityAudienceLabel}"`);
      return;
    }

    await this.openVisibilityAudiencePicker();
    await this.selectEveryoneInVisibilityOverlay(options);

    const saveInModal = this.visibilityAudienceModal().getByRole('button', { name: 'Save' });
    if (await saveInModal.isVisible().catch(() => false)) {
      await saveInModal.click();
    } else {
      await this.page.getByRole('button', { name: 'Save' }).last().click();
    }
    const published = this.page.getByRole('alertdialog', { name: /Event published successfully/i });
    await expect(published).toBeVisible({ timeout: 60_000 });
    await published.click().catch(() => this.page.keyboard.press('Escape'));
    await pause(1_000);

    await expect
      .poll(async () => /^Everyone$/i.test((await this.currentVisibilitySelection()).trim()), { timeout: 30_000 })
      .toBe(true);
    console.log(`[Payment UI Admin] event visibility set to "${options.visibilityAudienceLabel}"`);
  }

  private async ensurePayMyInvoicesPermission(options: PaymentUiAdminPrepOptions) {
    await this.page.locator('a').filter({ hasText: 'Settings and Configuration' }).click();
    await this.page.locator('a').filter({ hasText: 'System Settings' }).click();
    await this.page.getByRole('link', { name: 'Roles' }).click();
    await this.page.getByRole('link', { name: options.roleName }).click();
    await this.page.locator('a').filter({ hasText: 'Permissions' }).click();

    const generalTab = this.page.locator('#General-tab');
    await expect(generalTab.getByText('Revenue')).toBeVisible({ timeout: 30_000 });
    await generalTab.getByText('Revenue').click();
    await this.page.getByText('Loading...', { exact: true }).waitFor({ state: 'hidden', timeout: 60_000 }).catch(() => undefined);

    const payLabel = this.page.getByText(options.payInvoicesPermissionLabel, { exact: true }).first();
    await expect(payLabel).toBeVisible({ timeout: 20_000 });

    const alreadyEnabled = await this.payInvoicesCheckedInViewMode(options.payInvoicesPermissionLabel);
    if (alreadyEnabled) {
      console.log(`[Payment UI Admin] "${options.payInvoicesPermissionLabel}" already enabled for ${options.roleName}`);
      return;
    }

    await this.page.getByText('Edit', { exact: true }).click();
    await pause(800);

    const payCheckbox = await this.payInvoicesEditCheckbox(options.payInvoicesPermissionLabel);
    if (await payCheckbox.isChecked().catch(() => false)) {
      await this.cancelPermissionEdit();
      console.log(`[Payment UI Admin] "${options.payInvoicesPermissionLabel}" already checked in edit mode`);
      return;
    }

    await payCheckbox.check({ force: true });
    await this.page.getByText('Save', { exact: true }).click();
    await pause(1_500);
    console.log(`[Payment UI Admin] enabled "${options.payInvoicesPermissionLabel}" for ${options.roleName}`);
  }

  private payInvoicesPermissionRow(label: string) {
    const payLabel = this.page.getByText(label, { exact: true }).first();
    return payLabel.locator(
      'xpath=ancestor::*[contains(@class,"row") or contains(@class,"p-5") or self::tr or self::li][1]',
    );
  }

  private async payInvoicesCheckedInViewMode(label: string): Promise<boolean> {
    const row = this.payInvoicesPermissionRow(label);
    const cb = row.locator('input[type="checkbox"]').first();
    if (await cb.count()) {
      return cb.isChecked().catch(() => false);
    }
    const iconOn = row.locator('[class*="check"], .fa-check, .text-success, img[alt*="check"]').first();
    return iconOn.isVisible().catch(() => false);
  }

  private async payInvoicesEditCheckbox(label: string) {
    const labelNode = this.page.getByText(label, { exact: true }).first();
    await expect(labelNode).toBeVisible({ timeout: 15_000 });
    const row = this.payInvoicesPermissionRow(label);
    const cb = row.locator('input[type="checkbox"]').first();
    if (await cb.count()) return cb;
    const host = labelNode.locator('xpath=ancestor::*[.//input[@type="checkbox"]][1]');
    return host.locator('input[type="checkbox"]').first();
  }

  private async cancelPermissionEdit() {
    const cancel = this.page.getByText('Cancel', { exact: true });
    if (await cancel.isVisible().catch(() => false)) {
      await cancel.click();
      return;
    }
    await this.page.keyboard.press('Escape');
  }
}