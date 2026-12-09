import { expect, type Page } from '@playwright/test';

/**
 * Step 3 – Confirm/Update User Information.
 * Review the participant already shown on the page, then let the caller click Next once.
 * This step must not open Edit, fill fields, or click Save.
 */
export async function settleConfirmUser(page: Page, participantMatch: string): Promise<void> {
  await page.getByText('Loading...', { exact: true }).waitFor({ state: 'hidden', timeout: 60_000 }).catch(() => undefined);
  await page.locator('.loader').first().waitFor({ state: 'hidden', timeout: 60_000 }).catch(() => undefined);

  const laterStep = page.getByRole('heading', {
    name: /Step \d+ - (Select Sessions|(?:Select )?Classes|Supporting Documents|Submit Registration)/i,
  });
  const stepHeading = page.getByRole('heading', {
    name: /Step \d+ - Confirm\/Update User|Confirm\/Update User Information/i,
  });
  const contactDetails = page.getByText(/Contact Details|Basic Information|User Information/i).first();

  if (await laterStep.first().isVisible().catch(() => false)) {
    return;
  }

  const onConfirm = await stepHeading.or(contactDetails).first().isVisible().catch(() => false);
  if (!onConfirm) {
    if (await laterStep.first().isVisible().catch(() => false)) return;
    await expect(stepHeading.or(contactDetails).first()).toBeVisible({ timeout: 45_000 });
  }

  const person = new RegExp(participantMatch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const nameParts = participantMatch
    .split(/[\s@]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 2);
  const altPatterns = nameParts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const personLocator =
    altPatterns.length > 0
      ? page
          .getByText(person)
          .first()
          .or(page.getByText(new RegExp(altPatterns, 'i')).first())
      : page.getByText(person).first();

  const emailControl = page.locator('sd-email-type-renderer').getByText(/@/).first();
  const profileVisible = await personLocator.first().isVisible({ timeout: 8_000 }).catch(() => false);
  const emailVisible = await emailControl.isVisible({ timeout: 8_000 }).catch(() => false);
  if (!profileVisible && !emailVisible) {
    await expect(personLocator.first()).toBeVisible({ timeout: 45_000 });
  }
  if (!emailVisible) {
    await expect(emailControl).toBeVisible({ timeout: 45_000 }).catch(() => undefined);
  }
  if (await contactDetails.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await expect(contactDetails).toBeVisible({ timeout: 15_000 });
  }
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined);
}

/** Visible persona validation text. Read this when Next leaves the step for Home. */
export async function confirmValidationMessage(page: Page): Promise<string> {
  const nodes = page.locator(
    '.text-danger, .error-message, .toast-error, .alert-danger, .invalid-feedback, sd-email-type-renderer .ng-invalid, sd-phone-type-renderer .ng-invalid',
  );
  const messages: string[] = [];
  const count = Math.min(await nodes.count(), 8);
  for (let i = 0; i < count; i++) {
    const text = (await nodes.nth(i).innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
    if (text && !messages.includes(text)) messages.push(text.slice(0, 200));
  }
  return messages.join(' | ') || 'no validation message was visible';
}
