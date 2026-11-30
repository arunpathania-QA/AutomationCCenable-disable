import { expect, type Locator, type Page } from '@playwright/test';
import { activityTracker, waitForAppIdle } from '../../utils/app-activity';
import { pause } from '../../utils/pause';

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Column filter: Enter, then apply icon if present (same as MOL My Transactions). */
async function applyGridColumnSearch(searchBox: Locator): Promise<void> {
  await searchBox.press('Enter');
  const header = searchBox.locator('xpath=ancestor::th | ancestor::td').first();
  const icons = header.locator('em, i, [class*="fa-"]');
  if ((await icons.count()) > 0) {
    await icons.last().click({ timeout: 5_000 }).catch(() => undefined);
  }
}

async function clearGridColumnSearch(searchBox: Locator): Promise<void> {
  const header = searchBox.locator('xpath=ancestor::th | ancestor::td').first();
  const icons = header.locator('em, i, [class*="fa-"]');
  if ((await icons.count()) > 0) {
    await icons.first().click({ timeout: 5_000 }).catch(() => undefined);
  } else {
    await searchBox.clear();
    await searchBox.press('Enter');
  }
}

async function waitForGridSettled(page: Page): Promise<void> {
  await page.getByText('Loading...', { exact: true }).waitFor({ state: 'hidden', timeout: 60_000 }).catch(() => undefined);
  await page.locator('.loader').first().waitFor({ state: 'hidden', timeout: 60_000 }).catch(() => undefined);
  await waitForAppIdle(page, 1_500, 30_000);
  await pause(500);
}

/**
 * Search a grid and resolve the data row that contains the id (not global action buttons).
 * Mirrors MOL event-payment-check: app-idle wait, column filter apply, and up to 3 search attempts.
 */
export async function searchGridAndGetRow(
  page: Page,
  searchBox: Locator,
  searchValue: string,
  rowMustContain: string | RegExp,
): Promise<Locator> {
  activityTracker(page);

  const needle =
    typeof rowMustContain === 'string'
      ? new RegExp(escapeRegExp(rowMustContain))
      : rowMustContain;

  const row = page.getByRole('row').filter({ hasText: needle }).first();
  let lastError = '';

  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) {
      await clearGridColumnSearch(searchBox);
      await waitForAppIdle(page, 1_000, 15_000);
      await page.waitForTimeout(2_000);
    }

    const boxTimeout = attempt === 0 ? 30_000 : 60_000;
    await expect(searchBox).toBeVisible({ timeout: boxTimeout });
    await expect(searchBox).toBeEnabled({ timeout: 30_000 });
    await searchBox.click();
    await searchBox.fill('');
    await searchBox.pressSequentially(searchValue, { delay: 25 });
    await expect
      .poll(async () => (await searchBox.inputValue()) === searchValue, { timeout: 15_000 })
      .toBeTruthy();

    await applyGridColumnSearch(searchBox);
    await waitForGridSettled(page);

    const rowTimeout = attempt === 0 ? 60_000 : 90_000;
    try {
      await expect(row, `Grid row should contain ${searchValue}`).toBeVisible({ timeout: rowTimeout });
      return row;
    } catch (error) {
      lastError = error instanceof Error ? error.message.split('\n')[0] : String(error);
    }
  }

  throw new Error(
    `Could not find a grid row containing "${searchValue}" after 3 search attempts. Last error: ${lastError}`,
  );
}

/** Row-scoped actions menu (codegen used global `.clearfix.btn-group > a:nth-child(2)`). */
export function rowActionsToggle(row: Locator): Locator {
  return row
    .locator('.clearfix.btn-group a, .btn-group a, sd-event-registration-context-menu a')
    .nth(1);
}

export function rowContextMenuHost(row: Locator): Locator {
  return row.locator('sd-transaction-context-menu, sd-event-registration-context-menu').first();
}