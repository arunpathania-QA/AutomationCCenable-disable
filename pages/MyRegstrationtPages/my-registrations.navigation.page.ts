import { expect } from '@playwright/test';
import { BasePage } from '../Abstract/base-page';
import { pause } from '../../utils/pause';

/** Preview 8 — My Registrations (member events). */
export const MY_REGISTRATIONS_MEMBERS_PATH =
  '/pages/registration-management/myregistrations/event/members';

export class MyRegistrationsNavigationPage extends BasePage {
  private searchRegistrationIdBox() {
    return this.page.getByRole('textbox', { name: 'Search Registration ID' });
  }

  private searchGroupIdBox() {
    return this.page.getByRole('textbox', { name: 'Search Group ID' });
  }

  private async onMyRegistrationsList(): Promise<boolean> {
    return (
      (await this.searchRegistrationIdBox().isVisible().catch(() => false)) &&
      (await this.searchGroupIdBox().isVisible().catch(() => false))
    );
  }

  private async waitForListReady(afterNavigation: boolean) {
    await expect(this.searchRegistrationIdBox()).toBeVisible({ timeout: 45_000 });
    await expect(this.searchGroupIdBox()).toBeVisible({ timeout: 45_000 });
    await expect(this.searchRegistrationIdBox()).toBeEnabled({ timeout: 30_000 });
    await expect(this.searchGroupIdBox()).toBeEnabled({ timeout: 30_000 });
    await this.page
      .getByText('Loading...', { exact: true })
      .waitFor({ state: 'hidden', timeout: 60_000 })
      .catch(() => undefined);
    await this.page.locator('.loader').first().waitFor({ state: 'hidden', timeout: 60_000 }).catch(() => undefined);
    await this.page.getByRole('row').first().waitFor({ state: 'visible', timeout: 45_000 }).catch(() => undefined);
    await pause(afterNavigation ? 3_000 : 750);
  }

  async openMyMemberRegistrations() {
    const alreadyOnList = await this.onMyRegistrationsList();
    const navigated = !alreadyOnList;

    if (navigated) {
      const override =
        process.env.PAYMENT_UI_MY_REGISTRATIONS_URL?.trim() ||
        process.env.PAYMENT_UI_MY_REGISTRATIONS_PATH?.trim() ||
        MY_REGISTRATIONS_MEMBERS_PATH;

      if (override.startsWith('http')) {
        await this.page.goto(override, { waitUntil: 'domcontentloaded' });
      } else {
        const path = override.startsWith('/') ? override : `/${override}`;
        await this.gotoAppPath(path);
      }
      await pause(3_000);
    }

    await this.waitForListReady(navigated);
  }
}