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

  /**
   * All Events list — use side menu first (same as MOL event-payment-check).
   * Cold `goto(/pages/events/list)` often paints an empty shell in headless CI; menu navigation initializes the module.
   */
  async goToAllEvents() {
    const maxAttempts = 2;
    const addEvent = this.page.getByRole('button', { name: /Add Event/i });
    const listHeading = this.page.getByRole('heading', { name: 'Current/Upcoming Events' });
    const listReadyMs = 45_000;
    const addEventWaitMs = 20_000;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const viaMenu = await this.openAllEventsViaSideMenu(listReadyMs);
      await this.waitForEventsListChrome();

      if (viaMenu && (await addEvent.isVisible({ timeout: addEventWaitMs }).catch(() => false))) {
        return;
      }

      if (!viaMenu) {
        console.log(
          `[All Events] menu navigation incomplete — direct URL fallback (attempt ${attempt}/${maxAttempts})`,
        );
        await this.page.goto('/pages/events/list', { waitUntil: 'domcontentloaded' });
        await this.waitForEventsListChrome();
      }

      if (
        (await listHeading.isVisible({ timeout: 15_000 }).catch(() => false)) &&
        (await addEvent.isVisible({ timeout: addEventWaitMs }).catch(() => false))
      ) {
        return;
      }

      await this.logAllEventsDiagnostics(attempt, maxAttempts);
      if (attempt < maxAttempts) {
        await pause(2_000);
        await this.page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
      }
    }

    await expect(listHeading).toBeVisible({ timeout: 30_000 });
    await expect(addEvent).toBeVisible({ timeout: 30_000 });
  }

  private async openAllEventsViaSideMenu(listReadyMs: number): Promise<boolean> {
    const sideNav = this.page.locator('#sideNav');
    if (!(await sideNav.waitFor({ state: 'visible', timeout: 30_000 }).then(() => true).catch(() => false))) {
      console.log('[All Events] #sideNav not visible — ensure admin login completed (Engagifii Admin, not MOL-only home)');
      return false;
    }

    const allEvents = this.page.getByRole('link', { name: 'All Events' });
    if (!(await allEvents.isVisible().catch(() => false))) {
      const eventsMenu = this.page.locator('a').filter({ hasText: 'Events' }).first();
      if (!(await eventsMenu.isVisible({ timeout: 15_000 }).catch(() => false))) {
        return false;
      }
      await eventsMenu.click();
    }

    if (!(await allEvents.waitFor({ state: 'visible', timeout: 30_000 }).then(() => true).catch(() => false))) {
      return false;
    }
    await allEvents.click();

    return await this.page
      .getByRole('heading', { name: 'Current/Upcoming Events' })
      .waitFor({ state: 'visible', timeout: listReadyMs })
      .then(() => true)
      .catch(() => false);
  }

  private async waitForEventsListChrome() {
    await this.page
      .getByText('Loading...', { exact: true })
      .waitFor({ state: 'hidden', timeout: 20_000 })
      .catch(() => undefined);
    await this.page.locator('.loader').first().waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => undefined);
  }

  private async logAllEventsDiagnostics(attempt: number, maxAttempts: number) {
    const url = this.page.url();
    const hasSideNav = await this.page.locator('#sideNav').isVisible().catch(() => false);
    const hasHeading = await this.page
      .getByRole('heading', { name: 'Current/Upcoming Events' })
      .isVisible()
      .catch(() => false);
    const hasAddEvent = await this.page
      .getByRole('button', { name: /Add Event/i })
      .isVisible()
      .catch(() => false);
    const hasSearch = await this.page
      .getByRole('textbox', { name: 'Search Events' })
      .isVisible()
      .catch(() => false);
    console.log(
      `[All Events] not ready (attempt ${attempt}/${maxAttempts}) url=${url} sideNav=${hasSideNav} heading=${hasHeading} addEvent=${hasAddEvent} search=${hasSearch}`,
    );
  }
}