import { expect, type Page } from '@playwright/test';
import {
  addEventButton,
  revealAddEventButton,
  showAllEventsButton,
} from './events/events-list.locators';
import { pause } from '../utils/pause';

/** Each All Events attempt polls at least this long before reload / final failure. */
const ALL_EVENTS_ATTEMPT_WAIT_MS = 60_000;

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
    const listHeading = this.page.getByRole('heading', { name: 'Current/Upcoming Events' });

    console.log(`[Event navigation] start All Events from url=${this.page.url()}`);

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      if (attempt > 1) {
        console.log(`[All Events] warming home before retry (attempt ${attempt}/${maxAttempts})`);
        await this.page.goto('/pages/home', { waitUntil: 'domcontentloaded' });
        console.log(`[Event navigation] home warm-up url=${this.page.url()}`);
        await pause(2_000);
      }

      await this.navigateTowardAllEventsList(attempt, maxAttempts);

      const ready = await this.waitForAllEventsListReady(ALL_EVENTS_ATTEMPT_WAIT_MS);
      await revealAddEventButton(this.page);
      if (ready && (await addEventButton(this.page).isVisible().catch(() => false))) {
        await this.logEventsListPageReady('All Events list ready');
        return;
      }

      await this.logAllEventsDiagnostics(attempt, maxAttempts);
    }

    await revealAddEventButton(this.page);
    await expect(listHeading).toBeVisible({ timeout: 30_000 });
    await expect(addEventButton(this.page)).toBeVisible({ timeout: 30_000 });
  }

  private async navigateTowardAllEventsList(attempt: number, maxAttempts: number) {
    console.log(`[Event navigation] attempt ${attempt}/${maxAttempts} url=${this.page.url()}`);
    const menuOk = await this.openAllEventsViaSideMenu();
    await this.waitForEventsListChrome();
    console.log(`[Event navigation] after menu step url=${this.page.url()}`);

    if (menuOk) {
      return;
    }

    console.log(
      `[All Events] menu navigation incomplete — direct URL fallback (attempt ${attempt}/${maxAttempts})`,
    );
    await this.page.goto('/pages/events/list', { waitUntil: 'domcontentloaded' });
    console.log(`[Event navigation] after direct /pages/events/list url=${this.page.url()}`);
    await this.waitForEventsListChrome();
  }

  /** Poll up to `timeoutMs` (min 1 min per attempt) for list chrome + Add Event. */
  private async waitForAllEventsListReady(timeoutMs: number): Promise<boolean> {
    const listHeading = this.page.getByRole('heading', { name: 'Current/Upcoming Events' });
    const searchEvents = this.page.getByRole('textbox', { name: 'Search Events' });

    try {
      await expect
        .poll(
          async () => {
            await this.waitForEventsListChrome();
            await revealAddEventButton(this.page);
            if (await addEventButton(this.page).isVisible().catch(() => false)) {
              return true;
            }
            const heading = await listHeading.isVisible().catch(() => false);
            const search = await searchEvents.isVisible().catch(() => false);
            const showAllEvents = await showAllEventsButton(this.page).isVisible().catch(() => false);
            if (showAllEvents) {
              console.log('[Event page] "Show All Events" button is visible');
            }
            return heading && search;
          },
          {
            timeout: timeoutMs,
            intervals: [1_000, 2_000, 3_000],
            message: `Waiting up to ${timeoutMs / 1000}s for All Events list (Add Event or heading + search)`,
          },
        )
        .toBe(true);
      return true;
    } catch {
      return false;
    }
  }

  private async openAllEventsViaSideMenu(): Promise<boolean> {
    const sideNav = this.page.locator('#sideNav');
    if (!(await sideNav.waitFor({ state: 'visible', timeout: 20_000 }).then(() => true).catch(() => false))) {
      console.log(
        '[All Events] #sideNav not visible yet — will use URL fallback / retry (Engagifii Admin login required)',
      );
      return false;
    }

    const allEvents = this.page.getByRole('link', { name: 'All Events' });
    if (!(await allEvents.isVisible().catch(() => false))) {
      const eventsMenu = this.page.locator('a').filter({ hasText: 'Events' }).first();
      if (!(await eventsMenu.isVisible({ timeout: 10_000 }).catch(() => false))) {
        return false;
      }
      await eventsMenu.click();
    }

    if (!(await allEvents.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true).catch(() => false))) {
      return false;
    }
    await allEvents.click();
    await this.page.waitForURL(/\/pages\/events\//i, { timeout: 45_000 }).catch(() => undefined);
    console.log(`[Event navigation] after All Events menu click url=${this.page.url()}`);
    return /\/pages\/events\//i.test(this.page.url());
  }

  private async waitForEventsListChrome() {
    await this.page
      .getByText('Loading...', { exact: true })
      .waitFor({ state: 'hidden', timeout: 10_000 })
      .catch(() => undefined);
    await this.page.locator('.loader').first().waitFor({ state: 'hidden', timeout: 8_000 }).catch(() => undefined);
  }

  private async logAllEventsDiagnostics(attempt: number, maxAttempts: number) {
    const url = this.page.url();
    const hasSideNav = await this.page.locator('#sideNav').isVisible().catch(() => false);
    const hasHeading = await this.page
      .getByRole('heading', { name: 'Current/Upcoming Events' })
      .isVisible()
      .catch(() => false);
    const hasAddEvent = await addEventButton(this.page).isVisible().catch(() => false);
    const hasAddEventXpath = await this.page
      .locator('xpath=//button[normalize-space()="Add Event"]')
      .isVisible()
      .catch(() => false);
    const hasSearch = await this.page
      .getByRole('textbox', { name: 'Search Events' })
      .isVisible()
      .catch(() => false);
    const hasShowAllEvents = await showAllEventsButton(this.page).isVisible().catch(() => false);
    console.log(
      `[All Events] not ready (attempt ${attempt}/${maxAttempts}) url=${url} sideNav=${hasSideNav} heading=${hasHeading} addEvent=${hasAddEvent} addEventXpath=${hasAddEventXpath} search=${hasSearch} showAllEvents=${hasShowAllEvents}`,
    );
  }

  private async logEventsListPageReady(context: string) {
    const url = this.page.url();
    const heading = await this.page
      .getByRole('heading', { name: 'Current/Upcoming Events' })
      .isVisible()
      .catch(() => false);
    const addEvent = await addEventButton(this.page).isVisible().catch(() => false);
    const addEventXpath = await this.page
      .locator('xpath=//button[normalize-space()="Add Event"]')
      .isVisible()
      .catch(() => false);
    const showAllEvents = await showAllEventsButton(this.page).isVisible().catch(() => false);
    console.log(
      `[Event page] ${context} url=${url} heading=${heading} addEvent=${addEvent} addEventXpath=${addEventXpath} showAllEvents=${showAllEvents}`,
    );
    if (showAllEvents) {
      console.log('[Event page] "Show All Events" button is visible');
    }
  }
}