import { expect, type Page } from '@playwright/test';
import { pause } from '../../utils/pause';
import { clickWizardNext, WIZARD_CLASSES_HEADING } from './wizard-navigation.helper';

function cartButton(page: Page) {
  return page
    .getByRole('button', { name: /1 Participant\(s\) Selected/i })
    .or(page.getByRole('button', { name: /Participant\(s\) Selected/i }))
    .first();
}

function addedInCartText(page: Page, kind: 'session' | 'class') {
  return page
    .getByText(kind === 'session' ? /Added to this Session\s*\|\s*\$/i : /Added to this Class\s*\|\s*\$/i)
    .or(page.getByText(kind === 'session' ? /Added to this Session/i : /Added to this Class/i))
    .first();
}

async function closeParticipantCartIfOpen(page: Page) {
  const panel = page.locator('sd-modify-registration-activity');
  if (await panel.isVisible().catch(() => false)) {
    await cartButton(page).click({ force: true }).catch(() => undefined);
    await pause(800);
  }
}

/** Participant-column class grid (e.g. January Orientations): click check/uncheck icon under registrant header. */
async function selectClassInParticipantColumnGrid(page: Page): Promise<boolean> {
  const table = page.locator('table').filter({ has: page.getByRole('textbox', { name: /Search classes/i }) });
  if (!(await table.count())) return false;

  const rows = table.locator('tr').filter({ hasText: /credits/i });
  const rowCount = await rows.count();
  for (let i = 0; i < rowCount; i++) {
    const row = rows.nth(i);
    if (await row.getByRole('img', { name: 'disabled_check' }).isVisible().catch(() => false)) continue;

    const icon = row.getByRole('img', { name: /^(uncheck_icon|check_icon)$/ }).last();
    if (!(await icon.isVisible().catch(() => false))) continue;

    await icon.scrollIntoViewIfNeeded().catch(() => undefined);
    await icon.click({ force: true }).catch(async () => {
      await icon.evaluate((el: HTMLElement) => el.click());
    });
    await pause(1_000);

    if (await hasClassSelectionOnGrid(page)) {
      console.log('[Wizard] class selected via participant-column icon');
      return true;
    }
  }
  return false;
}

/** Legacy / alternate layouts: pick class via row checkbox in Select column. */
async function selectFirstAvailableClassRow(page: Page): Promise<boolean> {
  const tables = page.locator('table');
  const tableCount = await tables.count();

  for (let t = tableCount - 1; t >= 0; t--) {
    const table = tables.nth(t);
    const hasClassSearch = (await table.getByRole('textbox', { name: /Search classes/i }).count()) > 0;
    const snippet = (await table.innerText().catch(() => '')).slice(0, 400);
    const looksLikeClassGrid = hasClassSearch || /Unit Price|Select\b/i.test(snippet);
    if (!looksLikeClassGrid) continue;

    const rows = table.locator('tbody tr').filter({ hasNotText: /Total Cost/i });
    const rowCount = await rows.count();
    for (let i = 0; i < rowCount; i++) {
      const row = rows.nth(i);
      if (await row.getByText(/Registration Closed/i).isVisible().catch(() => false)) continue;

      const checkboxes = row.getByRole('checkbox');
      const cbCount = await checkboxes.count();
      for (let c = 0; c < cbCount; c++) {
        const checkbox = checkboxes.nth(c);
        if (!(await checkbox.isVisible().catch(() => false))) continue;
        if (await checkbox.isDisabled().catch(() => true)) continue;

        await checkbox.check({ force: true }).catch(async () => {
          await checkbox.evaluate((el: HTMLElement) => el.click());
        });
        await pause(400);
        if (!(await checkbox.isChecked().catch(() => false))) continue;

        const priceCell = row
          .getByRole('cell', { name: /^\$/i })
          .or(row.getByRole('cell', { name: /^(uncheck_icon|check_icon)\s*\$/i }))
          .first();
        if (await priceCell.isVisible().catch(() => false)) {
          await priceCell.click({ force: true }).catch(() => undefined);
          await pause(400);
        }
        console.log('[Wizard] class selected via row checkbox');
        return true;
      }
    }
  }
  return false;
}

export async function hasClassSelectionOnGrid(page: Page): Promise<boolean> {
  const totalCell = page.getByRole('cell', { name: /\d+\s+Item\(s\)/i }).first();
  if (await totalCell.isVisible().catch(() => false)) {
    const text = (await totalCell.innerText().catch(() => '')).replace(/\s+/g, ' ');
    if (/[1-9]\d*\s+Item\(s\)/i.test(text)) return true;
  }

  const tables = page.locator('table');
  const tableCount = await tables.count();
  for (let t = 0; t < tableCount; t++) {
    const checked = await tables.nth(t).locator('tbody tr').getByRole('checkbox', { checked: true }).count();
    if (checked > 0) return true;
  }
  return false;
}

async function peekAddedInCart(page: Page, kind: 'session' | 'class'): Promise<boolean> {
  const cartBtn = cartButton(page);
  if (!(await cartBtn.isVisible().catch(() => false))) return false;
  await cartBtn.click({ force: true });
  await pause(1_000);
  const ok = await addedInCartText(page, kind).isVisible().catch(() => false);
  await cartBtn.click({ force: true }).catch(() => undefined);
  await pause(500);
  return ok;
}

/**
 * Select first available session/class Unit Price (legacy event-registration.page behavior).
 */
export async function selectAndVerifySessionOrClass(page: Page, kind: 'session' | 'class'): Promise<void> {
  const searchName = kind === 'session' ? /Search sessions/i : /Search classes/i;
  await page
    .getByRole('textbox', { name: searchName })
    .first()
    .waitFor({ state: 'visible', timeout: 45_000 })
    .catch(() => undefined);
  await page.getByText('Loading...', { exact: true }).waitFor({ state: 'hidden', timeout: 60_000 }).catch(() => undefined);

  if (kind === 'class') {
    await page.locator('.loader').first().waitFor({ state: 'hidden', timeout: 20_000 }).catch(() => undefined);
    await expect(page.getByRole('heading', { name: WIZARD_CLASSES_HEADING })).toBeVisible({ timeout: 45_000 });
    await expect(page.getByRole('textbox', { name: /Search classes/i }).first()).toBeVisible({ timeout: 30_000 });
    await page.getByText('Loading...', { exact: true }).waitFor({ state: 'hidden', timeout: 30_000 }).catch(() => undefined);
  }

  await pause(kind === 'class' ? 800 : 1_200);

  if (await page.getByText(/Registration Not Setup/i).first().isVisible().catch(() => false)) {
    throw new Error(`${kind} shows "Registration Not Setup".`);
  }

  const added = page.getByText('Added', { exact: true }).first();
  await expect(added).toBeVisible({ timeout: 30_000 });

  const unchecks = page.getByRole('img', { name: 'uncheck_icon', exact: true });
  const priceUncheck = page
    .getByRole('cell', { name: /^uncheck_icon\s*\$/i })
    .getByRole('img', { name: 'uncheck_icon', exact: true })
    .first();

  await closeParticipantCartIfOpen(page);

  for (let attempt = 1; attempt <= 6; attempt++) {
    if (attempt > 1 && (await peekAddedInCart(page, kind))) {
      console.log(`[Wizard] ${kind} already in cart`);
      break;
    }

    console.log(`[Wizard] ${kind} select attempt ${attempt}/6`);
    await pause(600);

    if (kind === 'session') {
      await expect(unchecks.first()).toBeVisible({ timeout: 45_000 });
      const count = await unchecks.count();
      const target = count > 1 ? unchecks.nth(1) : unchecks.first();
      await target.scrollIntoViewIfNeeded().catch(() => undefined);
      await target.click({ force: true }).catch(async () => {
        await target.evaluate((el: HTMLElement) => {
          ((el.closest('td') as HTMLElement | null) || el).click();
        });
      });
    } else {
      const hasClassSearch = await page
        .getByRole('textbox', { name: /Search classes/i })
        .first()
        .isVisible()
        .catch(() => false);
      let pickedRow = false;
      if (hasClassSearch) {
        pickedRow = await selectClassInParticipantColumnGrid(page);
        if (!pickedRow) {
          pickedRow = await selectFirstAvailableClassRow(page);
        }
      }

      if (pickedRow && (await hasClassSelectionOnGrid(page))) {
        await pause(600);
      } else if (!(await hasClassSelectionOnGrid(page))) {
      const hasUnitPriceIcons = await page
        .getByRole('img', { name: /^(uncheck_icon|check_icon)$/ })
        .first()
        .isVisible()
        .catch(() => false);

      if (!hasUnitPriceIcons && !pickedRow) {
        throw new Error('No selectable class found (checkbox or Unit Price icon).');
      }

      if (!pickedRow && hasUnitPriceIcons) {
        const disabledPrice = page.getByRole('cell', { name: /^disabled_check\s*\$/i }).first();
        if (await disabledPrice.isVisible().catch(() => false)) {
          throw new Error(
            'Class price is disabled because this participant is already registered for the same date/time.',
          );
        }
        const classPriceCell = page.getByRole('cell', { name: /^(uncheck_icon|check_icon)\s*\$/i }).first();
        const classPriceIcon = classPriceCell.getByRole('img', { name: /^(uncheck_icon|check_icon)$/ }).first();
        const classUncheck = priceUncheck.or(unchecks.first());

        if (await classUncheck.isVisible().catch(() => false)) {
          await classUncheck.scrollIntoViewIfNeeded().catch(() => undefined);
          await classUncheck.click({ force: true }).catch(async () => {
            await classUncheck.evaluate((el: HTMLElement) => {
              ((el.closest('td') as HTMLElement | null) || el).click();
            });
          });
        } else {
          await expect(classPriceIcon.or(classPriceCell).first()).toBeVisible({ timeout: 45_000 });
          await pause(500);
          if (await classPriceIcon.isVisible().catch(() => false)) {
            await classPriceIcon.scrollIntoViewIfNeeded().catch(() => undefined);
            await classPriceIcon.click({ force: true }).catch(async () => {
              await classPriceIcon.evaluate((el: HTMLElement) => {
                ((el.closest('td') as HTMLElement | null) || el).click();
              });
            });
          } else {
            await classPriceCell.scrollIntoViewIfNeeded().catch(() => undefined);
            await classPriceCell.click({ force: true }).catch(async () => {
              await classPriceCell.evaluate((el: HTMLElement) => el.click());
            });
          }
        }
      }
      }
    }

    await pause(1_500);

    if (await peekAddedInCart(page, kind)) {
      if (kind === 'class' && !(await hasClassSelectionOnGrid(page))) {
        console.log('[Wizard] cart open but no class row checked — continuing class selection');
      } else {
        console.log(`[Wizard] ${kind} confirmed in cart after attempt ${attempt}`);
        break;
      }
    }
    if (
      await page
        .getByText(kind === 'session' ? /Added to this Session/i : /Added to this Class/i)
        .first()
        .isVisible()
        .catch(() => false)
    ) {
      break;
    }
    if (kind === 'class' && (await hasClassSelectionOnGrid(page))) {
      console.log('[Wizard] class row checkbox remains checked after attempt', attempt);
      break;
    }
  }

  await expect(added).toBeVisible({ timeout: 15_000 });
}