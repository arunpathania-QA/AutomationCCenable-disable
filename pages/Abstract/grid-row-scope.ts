import { expect, type Locator, type Page } from '@playwright/test';
import { pause } from '../../utils/pause';

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Search a grid and resolve the data row that contains the id (not global action buttons). */
export async function searchGridAndGetRow(
  page: Page,
  searchBox: Locator,
  searchValue: string,
  rowMustContain: string | RegExp,
): Promise<Locator> {
  await expect(searchBox).toBeVisible({ timeout: 30_000 });
  await searchBox.click();
  await searchBox.fill('');
  await searchBox.pressSequentially(searchValue, { delay: 25 });
  await expect
    .poll(async () => (await searchBox.inputValue()) === searchValue, { timeout: 15_000 })
    .toBeTruthy();
  await searchBox.press('Enter');

  await page.getByText('Loading...', { exact: true }).waitFor({ state: 'hidden', timeout: 60_000 }).catch(() => undefined);
  await page.locator('.loader').first().waitFor({ state: 'hidden', timeout: 60_000 }).catch(() => undefined);
  await pause(1_000);

  const needle =
    typeof rowMustContain === 'string'
      ? new RegExp(escapeRegExp(rowMustContain))
      : rowMustContain;

  const row = page.getByRole('row').filter({ hasText: needle }).first();
  await expect(row).toBeVisible({ timeout: 45_000 });
  return row;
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