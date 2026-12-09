import type { Locator, Page } from '@playwright/test';

/** Add Event may be a button, a link, or a button whose accessible name includes an icon prefix. */
export function addEventButton(page: Page): Locator {
  return page
    .getByRole('button', { name: /Add Event/i })
    .or(page.getByRole('link', { name: /Add Event/i }))
    .or(page.getByText('Add Event', { exact: true }))
    .or(
      page.locator(
        'xpath=//*[self::button or self::a or @role="button"][contains(normalize-space(.), "Add Event")]',
      ),
    )
    .first();
}

export function showAllEventsButton(page: Page): Locator {
  return page
    .getByRole('button', { name: 'Show All Events', exact: true })
    .or(page.locator('xpath=//button[normalize-space()="Show All Events"]'))
    .first();
}

/** Visibility only — do not click. Confirms the events list shell loaded. */
export async function logEventsListLoadSignal(page: Page): Promise<boolean> {
  try {
    const visible = await showAllEventsButton(page).isVisible({ timeout: 1_000 });
    if (visible) {
      console.log('[Event page] "Show All Events" visible — events list page load signal (not clicked)');
    }
    return visible;
  } catch {
    return false;
  }
}

export async function isAddEventVisible(page: Page): Promise<boolean> {
  try {
    const target = addEventButton(page);
    if (!(await target.isVisible({ timeout: 1_000 }).catch(() => false))) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function logAddEventCandidates(page: Page): Promise<void> {
  try {
    const labels = await page.locator('button, a, [role="button"]').evaluateAll((nodes) =>
      nodes
        .map((node) => (node.textContent || '').replace(/\s+/g, ' ').trim())
        .filter((text) => /add|event/i.test(text))
        .slice(0, 20),
    );
    console.log(`[All Events] add/event controls: ${labels.join(' | ') || '(none)'}`);
  } catch (error) {
    const message = error instanceof Error ? error.message.split('\n')[0] : String(error);
    console.log(`[All Events] could not list event controls: ${message}`);
  }
}

/** Try role, visible text, then xpath click / force / evaluate. */
export async function clickAddEvent(page: Page): Promise<void> {
  const target = addEventButton(page);
  const byXpath = page.locator(
    'xpath=//*[self::button or self::a or @role="button"][contains(normalize-space(.), "Add Event")]',
  );

  const attempts: Array<{ name: string; run: () => Promise<void> }> = [
    {
      name: 'visible Add Event control',
      run: async () => {
        await target.scrollIntoViewIfNeeded();
        await target.click({ timeout: 20_000 });
      },
    },
    {
      name: 'xpath contains Add Event',
      run: async () => {
        await byXpath.first().scrollIntoViewIfNeeded();
        await byXpath.first().click({ timeout: 20_000 });
      },
    },
    {
      name: 'xpath force',
      run: async () => {
        await byXpath.first().click({ force: true, timeout: 20_000 });
      },
    },
    {
      name: 'xpath evaluate',
      run: async () => {
        await byXpath.first().evaluate((el: HTMLElement) => el.click());
      },
    },
  ];

  for (const attempt of attempts) {
    try {
      await attempt.run();
      console.log(`[All Events] Add Event clicked (${attempt.name}) url=${page.url()}`);
      return;
    } catch (error) {
      const message = error instanceof Error ? error.message.split('\n')[0] : String(error);
      console.log(`[All Events] Add Event ${attempt.name} failed: ${message}`);
    }
  }

  await logAddEventCandidates(page);
  throw new Error(
    'Pipeline admin is signed in, but Add Event is not on All Events. Event creation did not start.',
  );
}