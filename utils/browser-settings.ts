import { devices } from '@playwright/test';

/**
 * Browser settings shared by playwright.config.ts and the shared browser session
 * (fixtures/base.fixture.ts), so the two can never drift apart.
 *
 * The tests use one hand-made browser context (see the fixture), and Playwright does not apply the
 * "use" options of the config to a context created by hand - so they are applied explicitly there.
 */
export const VIEWPORT = { width: 1440, height: 900 };
export const ACTION_TIMEOUT = 20_000;
export const NAVIGATION_TIMEOUT = 60_000;

/**
 * How long to wait for the registration detail page after Register was clicked (the application can be very slow).
 * Set MOL_POST_SUBMIT_TIMEOUT_SEC to change it; the default and the maximum are 180 s, the minimum is 30 s.
 */
export const POST_SUBMIT_TIMEOUT_MS =
  Math.min(180, Math.max(30, Number(process.env.MOL_POST_SUBMIT_TIMEOUT_SEC) || 180)) * 1000;

/**
 * "Desktop Chrome" gives a normal browser identity. Without it the Engagifii login page refuses to
 * show the form to "HeadlessChrome".
 */
export const DESKTOP_CHROME = { ...devices['Desktop Chrome'], viewport: VIEWPORT };

/**
 * Locally the browser window is visible. On a CI agent (Azure DevOps sets TF_BUILD; most CI systems set CI) it is
 * headless. An explicit HEADLESS=true / HEADLESS=false always wins over that default.
 */
function isHeadless(): boolean {
  const explicit = (process.env.HEADLESS ?? '').trim();
  if (/^(1|true)$/i.test(explicit)) return true;
  if (/^(0|false)$/i.test(explicit)) return false;
  return Boolean(process.env.TF_BUILD) || /^(1|true)$/i.test(process.env.CI ?? '');
}
export const HEADLESS = isHeadless();
