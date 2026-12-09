import { expect, type Page } from '@playwright/test';
import { pause } from '../../utils/pause';
import { detectCurrentWizardStep, type WizardStepKind } from './wizard-step-kind';

/** Shared Next / step heading helpers for new wizard flows (mirrors legacy behavior, new file only). */
export async function expectWizardStep(page: Page, name: RegExp | string) {
  await expect(page.getByRole('heading', { name })).toBeVisible({ timeout: 30_000 });
}

/** Annual Convention uses "Step N - Classes" instead of "Select Classes". */
export const WIZARD_CLASSES_HEADING = /Step \d+ - (?:Select )?Classes/i;

const selectedParticipantsBar = /View Selected Participant\(s\):\s*[1-9]/i;

/** Choose Participants: cart / selected count must show at least one before Next. */
export async function expectParticipantsSelectedOnWizard(page: Page) {
  const bar = page.getByRole('button', { name: selectedParticipantsBar });
  const footer = page.getByText(/[1-9]\s+Participant\(s\)\s*\|/i);
  await expect(bar.or(footer).first()).toBeVisible({ timeout: 25_000 });
}

function wizardNextLocators(page: Page) {
  const headerSubmit = page.locator('button[type="submit"]').filter({ hasText: /^\s*Next\s*$/i });
  const roleButtons = page
    .getByRole('button', { name: /^Next$/ })
    .filter({ hasNotText: /Previous/i });
  const primary = page.locator('button.btn-primary').filter({ hasText: /^Next$/i });
  return [headerSubmit.first(), roleButtons.first(), roleButtons.last(), primary.first()];
}

export async function clickWizardNext(page: Page, force = false) {
  const locators = wizardNextLocators(page);

  for (const next of locators) {
    if (!(await next.isVisible().catch(() => false))) continue;
    await expect(next).toBeEnabled({ timeout: 15_000 }).catch(() => undefined);
    if (!(await next.isEnabled().catch(() => false))) continue;
    await next.scrollIntoViewIfNeeded().catch(() => undefined);
    if (force) {
      await next.evaluate((el: HTMLElement) => el.click());
    } else {
      await next.click({ force: true }).catch(async () => {
        await next.evaluate((el: HTMLElement) => el.click());
      });
    }
    return;
  }

  const fallback = page.getByRole('button', { name: /^Next$/ }).first();
  await expect(fallback).toBeVisible({ timeout: 15_000 });
  await expect(fallback).toBeEnabled({ timeout: 30_000 });
  if (force) {
    await fallback.evaluate((el: HTMLElement) => el.click());
  } else {
    await fallback.click({ force: true });
  }
}

/**
 * Click Next until the wizard leaves `fromStep` (Choose Participants often needs header Next + retries).
 */
export async function clickWizardNextUntilStepChanges(page: Page, fromStep: WizardStepKind, maxAttempts = 5) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    console.log(`[Wizard] Next from "${fromStep}" attempt ${attempt}/${maxAttempts}`);

    if (fromStep === 'choose-participants') {
      await expectParticipantsSelectedOnWizard(page).catch(() => undefined);
    }

    await clickWizardNext(page, attempt >= 3);
    await page
      .getByText('Loading...', { exact: true })
      .waitFor({ state: 'hidden', timeout: 60_000 })
      .catch(() => undefined);
    await page.locator('.loader').first().waitFor({ state: 'hidden', timeout: 30_000 }).catch(() => undefined);
    await pause(attempt === 1 ? 1_200 : 2_000);

    const leaveTimeout = fromStep === 'choose-participants' ? 45_000 : 20_000;
    const left = await expect
      .poll(async () => {
        const current = await detectCurrentWizardStep(page);
        return current !== null && current !== fromStep;
      }, { timeout: leaveTimeout, intervals: [400, 800, 1_500] })
      .toBe(true)
      .then(() => true)
      .catch(() => false);

    if (left) return;
  }

  throw new Error(`Wizard still on step "${fromStep}" after ${maxAttempts} Next attempts.`);
}

export async function advanceFromOverviewToChooseParticipants(page: Page) {
  await clickWizardNext(page);
  const reached = await page
    .getByRole('heading', { name: /Step \d+ - Choose Participants/i })
    .waitFor({ state: 'visible', timeout: 8_000 })
    .then(() => true)
    .catch(() => false);
  if (
    !reached &&
    (await page.getByRole('heading', { name: 'Step 1 - Overview' }).isVisible().catch(() => false))
  ) {
    await page.getByRole('button', { name: /^Next$/ }).last().click({ force: true });
  }
  await expectWizardStep(page, /Step \d+ - Choose Participants/i);
}