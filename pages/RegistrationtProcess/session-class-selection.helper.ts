import { expect, type Page } from '@playwright/test';
import { pause } from '../../utils/pause';
import { clickWizardNext } from './wizard-navigation.helper';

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
    const classGrid = page
      .getByRole('cell', { name: /^(uncheck_icon|check_icon|disabled_check)\s*\$/i })
      .or(page.getByText('Added', { exact: true }))
      .first();
    for (let loadAttempt = 1; loadAttempt <= 3; loadAttempt += 1) {
      await page.locator('.loader').first().waitFor({ state: 'hidden', timeout: 20_000 }).catch(() => undefined);
      if (await classGrid.isVisible().catch(() => false)) break;
      console.log(`[Wizard] class list still loading, re-enter step ${loadAttempt}/3`);
      const onSessions = await page
        .getByRole('heading', { name: /Step \d+ - Select Sessions/i })
        .isVisible()
        .catch(() => false);
      if (onSessions) {
        await page.getByRole('link', { name: 'Previous' }).first().click();
        await expect(page.getByRole('heading', { name: /Step \d+ - Select Sessions/i })).toBeVisible({
          timeout: 20_000,
        });
        await page.getByRole('button', { name: 'Next' }).first().click({ force: true });
      } else {
        await page.getByRole('link', { name: 'Previous' }).first().click().catch(() => undefined);
        await clickWizardNext(page);
      }
      await expect(page.getByRole('heading', { name: /Step \d+ - Select Classes/i })).toBeVisible({
        timeout: 20_000,
      });
      await page.getByText('Loading...', { exact: true }).waitFor({ state: 'hidden', timeout: 30_000 }).catch(() => undefined);
    }
    await expect(classGrid).toBeVisible({ timeout: 30_000 });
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

    await pause(1_500);

    if (await peekAddedInCart(page, kind)) {
      console.log(`[Wizard] ${kind} confirmed in cart after attempt ${attempt}`);
      break;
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
  }

  await expect(added).toBeVisible({ timeout: 15_000 });
}