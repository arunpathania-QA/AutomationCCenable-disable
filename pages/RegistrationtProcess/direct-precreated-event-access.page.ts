import { expect } from '@playwright/test';
import { BasePage } from '../Abstract/base-page';
import type {
  IPrecreatedEventAccess,
  OpenedPrecreatedEvent,
  PrecreatedEventTarget,
} from '../Abstract/contracts/registration-setup.contracts';
import { pause } from '../../utils/pause';

/** Open event general tab by id after login — `/pages/events/{id}/general`. */
export class DirectPrecreatedEventAccessPage extends BasePage implements IPrecreatedEventAccess {
  async openEventDetail(target: PrecreatedEventTarget): Promise<OpenedPrecreatedEvent> {
    const path = `/pages/events/${target.eventId}/general`;
    const eventNameLocator = this.page.getByText(target.eventName, { exact: true }).first();

    for (let attempt = 1; attempt <= 3; attempt++) {
      await this.gotoAppPath(path);
      await expect(this.page).toHaveURL(new RegExp(target.eventId, 'i'), { timeout: 45_000 });

      const loaded = await eventNameLocator
        .waitFor({ state: 'visible', timeout: 45_000 })
        .then(() => true)
        .catch(() => false);

      if (loaded) {
        await this.waitForDetailShell();
        const eventUrl = this.page.url();
        return { eventName: target.eventName, eventId: target.eventId, eventUrl };
      }

      console.log(`[Direct event open] detail not ready, reload ${attempt}/3`, target.eventId);
      await this.page.reload({ waitUntil: 'domcontentloaded' });
      await pause(2_000);
    }

    await expect(eventNameLocator).toBeVisible({ timeout: 15_000 });
    const eventUrl = this.page.url();
    return { eventName: target.eventName, eventId: target.eventId, eventUrl };
  }

  private async waitForDetailShell() {
    const registerOrEdit = this.page
      .getByText('Register', { exact: true })
      .or(this.page.getByText(/Registration Not Setup/i))
      .or(this.page.getByRole('button', { name: /Edit/i }))
      .first();
    await expect(registerOrEdit).toBeVisible({ timeout: 60_000 });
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