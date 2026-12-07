import { expect, type Page } from '@playwright/test';
import { pause } from '../utils/pause';

export class NavigationPage {
  constructor(private readonly page: Page) {}

  async openHome() {
    await this.page.goto('/pages/home');
  }

  async goToEventTypes() {
    await this.page.locator('a').filter({ hasText: 'Settings and Configuration' }).click();
    await this.page.locator('a').filter({ hasText: 'System Settings' }).click();
    await this.page.getByRole('link', { name: 'Manage Types' }).click();
    await this.page.locator('sd-managetype-header a').filter({ hasText: 'Accreditation' }).click();
    // The side menu also contains "Events". The category switcher is the open menuitem.
    await this.page.getByRole('menuitem', { name: 'Events', exact: true }).click();
    await this.page.getByRole('link', { name: 'Event Types' }).click();
  }

  async goToAllWorkflows() {
    const search = this.page.getByRole('textbox', { name: 'Search Workflows' });
    // This route sometimes paints only the footer. Open it again until the grid search is there.
    for (let attempt = 1; attempt <= 3; attempt++) {
      await this.page.goto('/pages/settings/workflow-all', { waitUntil: 'domcontentloaded' });
      const ready = await search.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true).catch(() => false);
      if (ready) return;
      console.log(`[Workflows] page shell only, reload ${attempt}/3`);
    }
    await expect(search).toBeVisible({ timeout: 20_000 });
  }

  async goToAllEvents() {
    const addEvent = this.page.getByRole('button', { name: /Add Event/i });
    const searchEvents = this.page.getByRole('textbox', { name: 'Search Events' });
    const listReadyMs = 60_000;

    for (let attempt = 1; attempt <= 4; attempt++) {
      await this.page.goto('/pages/events/list', { waitUntil: 'domcontentloaded' });
      await this.page
        .getByText('Loading...', { exact: true })
        .waitFor({ state: 'hidden', timeout: 30_000 })
        .catch(() => undefined);
      await this.page.locator('.loader').first().waitFor({ state: 'hidden', timeout: 20_000 }).catch(() => undefined);

      const addVisible = await addEvent.waitFor({ state: 'visible', timeout: listReadyMs }).then(() => true).catch(() => false);
      if (addVisible) {
        return;
      }

      const searchVisible = await searchEvents
        .waitFor({ state: 'visible', timeout: 15_000 })
        .then(() => true)
        .catch(() => false);
      if (searchVisible && (await addEvent.isVisible({ timeout: 10_000 }).catch(() => false))) {
        return;
      }

      console.log(`[All Events] list shell slow (attempt ${attempt}/4) — reload`);
      await pause(2_000);
      if (attempt < 4) {
        await this.page.reload({ waitUntil: 'domcontentloaded' });
      }
    }

    await expect(addEvent).toBeVisible({ timeout: listReadyMs });
  }
}
