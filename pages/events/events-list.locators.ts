import type { Locator, Page } from '@playwright/test';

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

/** Visibility only — do not click; used as a signal that the events list page loaded. */
export async function logEventsListLoadSignal(page: Page): Promise<boolean> {
  try {
    const visible = await showAllEventsButton(page).isVisible({ timeout: 3_000 });
    if (visible) {
      console.log('[Event page] "Show All Events" visible — events list page load signal');
    }
    return visible;
  } catch {
    return false;
  }
}

export async function isAddEventVisible(page: Page): Promise<boolean> {
  try {
    return await addEventButton(page).isVisible({ timeout: 2_000 });
  } catch {
    try {
      return await page.locator('xpath=//button[normalize-space()="Add Event"]').isVisible({ timeout: 2_000 });
    } catch {
      return false;
    }
  }
}

/** Try role locator, then xpath click / force / evaluate — logs each failure, does not throw until all fail. */
export async function clickAddEvent(page: Page): Promise<void> {
  const byRole = page.getByRole('button', { name: /Add Event/i });
  const byXpath = page.locator('xpath=//button[normalize-space()="Add Event"]');

  const attempts: Array<{ name: string; run: () => Promise<void> }> = [
    {
      name: 'role locator',
      run: async () => {
        await byRole.scrollIntoViewIfNeeded();
        await byRole.click({ timeout: 30_000 });
      },
    },
    {
      name: 'xpath',
      run: async () => {
        await byXpath.scrollIntoViewIfNeeded();
        await byXpath.click({ timeout: 30_000 });
      },
    },
    {
      name: 'xpath force',
      run: async () => {
        await byXpath.click({ force: true, timeout: 30_000 });
      },
    },
    {
      name: 'xpath evaluate',
      run: async () => {
        await byXpath.evaluate((el: HTMLElement) => el.click());
      },
    },
  ];

  for (const attempt of attempts) {
    try {
      await attempt.run();
      console.log(`[All Events] Add Event clicked (${attempt.name})`);
      return;
    } catch (error) {
      const message = error instanceof Error ? error.message.split('\n')[0] : String(error);
      console.log(`[All Events] Add Event ${attempt.name} failed: ${message}`);
    }
  }

  throw new Error('Add Event could not be clicked (role, xpath, force, and evaluate all failed).');
}