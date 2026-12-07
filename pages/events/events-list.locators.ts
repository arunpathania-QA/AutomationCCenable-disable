import type { Locator, Page } from '@playwright/test';
import { pause } from '../../utils/pause';

export function addEventButton(page: Page): Locator {
  return page
    .getByRole('button', { name: /Add Event/i })
    .or(page.locator('xpath=//button[normalize-space()="Add Event"]'))
    .first();
}

export function showAllEventsButton(page: Page): Locator {
  return page
    .getByRole('button', { name: 'Show All Events', exact: true })
    .or(page.locator('xpath=//button[normalize-space()="Show All Events"]'))
    .first();
}

/** List toolbar sometimes paints Show All Events before Add Event (role vs DOM); expand if needed. */
export async function revealAddEventButton(page: Page): Promise<void> {
  if (await addEventButton(page).isVisible().catch(() => false)) {
    return;
  }

  const showAll = showAllEventsButton(page);
  if (await showAll.isVisible().catch(() => false)) {
    console.log('[All Events] clicking "Show All Events" to reveal Add Event toolbar');
    await showAll.click({ timeout: 15_000 }).catch(async () => {
      await showAll.evaluate((el: HTMLElement) => el.click());
    });
    await pause(1_500);
  }
}

export async function clickAddEvent(page: Page): Promise<void> {
  await revealAddEventButton(page);

  const byRole = page.getByRole('button', { name: /Add Event/i });
  const byXpath = page.locator('xpath=//button[normalize-space()="Add Event"]');

  const target = (await byXpath.isVisible().catch(() => false))
    ? byXpath
    : addEventButton(page);

  await target.scrollIntoViewIfNeeded().catch(() => undefined);

  const clicked = await target
    .click({ timeout: 30_000 })
    .then(() => true)
    .catch(() => false);

  if (clicked) {
    return;
  }

  console.log('[All Events] Add Event click failed — fallback xpath force click');
  await byXpath.click({ force: true, timeout: 30_000 });
}