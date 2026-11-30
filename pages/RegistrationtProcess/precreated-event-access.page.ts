import { expect } from '@playwright/test';
import { BasePage } from '../Abstract/base-page';
import type {
  IPrecreatedEventAccess,
  OpenedPrecreatedEvent,
  PrecreatedEventTarget,
} from '../Abstract/contracts/registration-setup.contracts';
import { pause } from '../../utils/pause';

/** All Events → search by name → open detail; assert registration entry (Register) is available. */
export class PrecreatedEventAccessPage extends BasePage implements IPrecreatedEventAccess {
  async openEventDetail(target: PrecreatedEventTarget): Promise<OpenedPrecreatedEvent> {
    const eventName = target.eventName;
    await this.gotoAppPath('/pages/events/list');

    const search = this.page.getByRole('textbox', { name: 'Search Events' });
    await expect(search).toBeVisible({ timeout: 20_000 });

    await search.fill(eventName);
    await search.press('Enter');
    await pause(1_500);

    const link = this.page
      .getByRole('link', { name: eventName, exact: true })
      .or(this.page.getByRole('link', { name: eventName }))
      .first();
    await expect(link).toBeVisible({ timeout: 30_000 });
    await link.click();
    await expect(this.page).toHaveURL(/\/pages\/events\/[0-9a-f-]+/i, { timeout: 45_000 });

    const eventUrl = this.page.url();
    const eventId = (eventUrl.match(/\/pages\/events\/([0-9a-f-]+)/i) || [])[1] || '';
    if (!eventId) {
      throw new Error(`Opened event detail but could not parse event id. url=${eventUrl}`);
    }

    await expect(this.page.getByText(eventName, { exact: true }).first()).toBeVisible({
      timeout: 60_000,
    });

    return { eventName, eventId, eventUrl };
  }

  async expectReadyForRegistration(eventName: string): Promise<void> {
    await expect(this.page.getByText(eventName, { exact: true }).first()).toBeVisible({
      timeout: 30_000,
    });

    const notSetup = this.page.getByText(/Registration Not Setup/i).first();
    if (await notSetup.isVisible({ timeout: 3_000 }).catch(() => false)) {
      throw new Error(
        `Event "${eventName}" shows Registration Not Setup. Complete registration configuration in the app before running this test.`,
      );
    }

    const register = this.page.getByText('Register', { exact: true }).first();
    await expect(register).toBeVisible({ timeout: 20_000 });
    await expect(this.page.getByText(/Registration Not Setup/i)).toHaveCount(0);
  }
}