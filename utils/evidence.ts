import { Page, test } from '@playwright/test';

/**
 * Screenshot evidence for the HTML report.
 *
 * Every screenshot is attached to the test that is running (`test.info().attach`), the moment it is
 * taken - so it stays in the report even if a LATER assertion in the same test fails.
 *
 * Only application pages are captured. The login form is never captured (it would show the typed
 * username); the login evidence is the MOL home page after login.
 *
 * Taking evidence must never make a test fail or change what it checks, so any error here is ignored.
 */
export async function attachScreenshot(page: Page, fileName: string): Promise<void> {
  try {
    if (page.isClosed()) return;
    const body = await page.screenshot({ timeout: 15_000 });
    await test.info().attach(fileName, { body, contentType: 'image/png' });
  } catch {
    // Evidence is best-effort.
  }
}

/**
 * The MOL home page right after the login succeeded (the login form is already gone, so no credentials
 * are visible). The shared browser session fixture logs in before Test 1 starts - at that point there is
 * no running test to attach to - so the screenshot is kept in memory until Test 1 attaches it.
 */
let loginSuccessScreenshot: Buffer | undefined;

export function recordLoginEvidence(screenshot: Buffer | undefined): void {
  loginSuccessScreenshot = screenshot;
}

/**
 * Attaches the screenshot taken right after the login succeeded.
 * If there is none, the current (already logged-in) page is captured instead.
 */
export async function attachLoginEvidence(page: Page, fileName: string): Promise<void> {
  if (loginSuccessScreenshot) {
    try {
      await test.info().attach(fileName, { body: loginSuccessScreenshot, contentType: 'image/png' });
      return;
    } catch {
      // fall through to a live screenshot
    }
  }
  await attachScreenshot(page, fileName);
}
