import { expect, Locator, Page } from '@playwright/test';

/** How long the LOG IN button gets to become visible/enabled and to accept the click. */
const BUTTON_TIMEOUT = 45_000;

/**
 * Thrown for situations where submitting the credentials again would be pointless or harmful
 * (human verification is required, or the login was rejected). The login never retries after these.
 */
export class LoginStoppedError extends Error {}

/** Removes the username / password (and anything after the first line) from a piece of text. */
export function scrubSecrets(text: string, secrets: string[], firstLineOnly = true): string {
  let result = firstLineOnly ? text.split('\n')[0] : text;
  for (const secret of secrets) {
    if (secret) result = result.split(secret).join('***');
  }
  return result.trim();
}

/**
 * Engagifii login (separate identity server).
 * The identity URL is NOT hardcoded - we simply follow the redirect that the
 * workspace performs.
 */
export class LoginPage {
  readonly page: Page;
  readonly usernameInput: Locator;
  readonly passwordInput: Locator;
  readonly loginButton: Locator;
  /** A reCAPTCHA image challenge (the invisible badge alone does not match: it is not a challenge). */
  private readonly humanVerification: Locator;
  /** Messages the identity page shows after a rejected login. */
  private readonly pageMessages: Locator;
  /** Username and password, only used to keep them out of messages. Never logged. */
  private secrets: string[] = [];

  constructor(page: Page) {
    this.page = page;
    this.usernameInput = page.getByRole('textbox', { name: 'Username' });
    this.passwordInput = page.getByRole('textbox', { name: 'Enter Password' });
    this.loginButton = page.getByRole('button', { name: 'LOG IN', exact: true });
    this.humanVerification = page
      .locator('iframe[title*="recaptcha challenge" i], iframe[src*="recaptcha"][src*="bframe"]')
      .or(page.getByText(/verify (that )?you are (a )?human|select all images|i'?m not a robot/i));
    this.pageMessages = page.locator(
      '.validation-summary-errors, .field-validation-error, .text-danger, .alert-danger, [role="alert"]'
    );
  }

  /** Steps 1-2: open the workspace and wait for the identity login page. */
  async openAndWaitForLoginPage(workspaceUrl: string): Promise<void> {
    await this.page.goto(workspaceUrl);
    // The separate identity site can take a long time to wake up and show the form.
    await expect(this.usernameInput).toBeVisible({ timeout: 120_000 });
    await expect(this.passwordInput).toBeVisible();
    await this.page.waitForLoadState('load').catch(() => undefined);
  }

  // ------------------------------------------------------------------ fill and submit

  /** True when both fields hold the typed values. Only a yes/no is returned - never the values. */
  private async credentialsPopulated(username: string, password: string): Promise<boolean> {
    try {
      return (
        (await this.usernameInput.inputValue()) === username && (await this.passwordInput.inputValue()) === password
      );
    } catch {
      return false;
    }
  }

  /** Types the credentials and checks that they are really in the fields (the page may re-render and clear them). */
  private async fillCredentials(username: string, password: string): Promise<void> {
    await expect(this.usernameInput, 'Username field should be visible').toBeVisible();
    await expect(this.passwordInput, 'Password field should be visible').toBeVisible();
    for (let attempt = 0; attempt < 2; attempt++) {
      await this.usernameInput.fill(username);
      await this.passwordInput.fill(password);
      if (await this.credentialsPopulated(username, password)) return;
    }
    throw new Error('The username / password fields were not populated after typing (the page may have cleared them).');
  }

  /**
   * Steps 3-5: type the credentials, wait for the LOG IN button to be usable and click it ONCE.
   * Fields and button are checked right before the click, so a re-render cannot leave it empty.
   */
  async submitCredentials(username: string, password: string): Promise<void> {
    await this.fillCredentials(username, password);

    await expect(this.loginButton, 'LOG IN button should be visible').toBeVisible({ timeout: BUTTON_TIMEOUT });
    await expect(this.loginButton, 'LOG IN button should be enabled').toBeEnabled({ timeout: BUTTON_TIMEOUT });

    if (!(await this.credentialsPopulated(username, password))) {
      await this.fillCredentials(username, password);
    }
    // No `force`: if something covers the button (for example a human-verification challenge) the click must fail
    // and be reported, not be pushed through.
    await this.loginButton.click({ timeout: BUTTON_TIMEOUT });
  }

  // ------------------------------------------------------------------ outcome

  private async isVisibleSafely(locator: Locator): Promise<boolean> {
    try {
      return await locator.first().isVisible();
    } catch {
      return false; // the page is navigating
    }
  }

  /**
   * Stops the login (no further attempts) when the identity page asks for human verification or has rejected the
   * login. reCAPTCHA is never bypassed, disabled or solved here - a person has to deal with it.
   */
  async stopIfVerificationOrRejection(): Promise<void> {
    if (await this.isVisibleSafely(this.humanVerification)) {
      throw new LoginStoppedError(
        'STOPPED: the login page is asking for human verification (reCAPTCHA). It is not bypassed or solved ' +
          'automatically, and no further login attempt was made. Log in by hand in a normal browser or ask the ' +
          'application owner to exempt this test user, then run again.'
      );
    }
    if (await this.isVisibleSafely(this.pageMessages)) {
      const message = scrubSecrets(
        ((await this.pageMessages.first().innerText().catch(() => '')) || '').replace(/\s+/g, ' '),
        this.secrets
      ).slice(0, 200);
      if (/invalid|incorrect|wrong|locked|lock out|disabled|not found|too many|attempts|denied/i.test(message)) {
        throw new LoginStoppedError(
          `STOPPED: the identity page rejected the login ("${message}"). Not submitting again, to avoid locking the account.`
        );
      }
    }
  }

  /**
   * Steps 6-7: wait for the redirect back to the workspace and check the home page. While waiting, the login page
   * is watched for a human-verification challenge or a rejection, which stop the login immediately.
   */
  async waitForWorkspaceHome(workspaceUrl: string, timeout: number = 90_000): Promise<void> {
    const workspaceHost = new URL(workspaceUrl).host;
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (new URL(this.page.url()).host === workspaceHost) {
        await this.verifyHomePageDisplayed();
        return;
      }
      await this.stopIfVerificationOrRejection();
      await this.page.waitForTimeout(1_000);
    }
    throw new Error(`The identity site did not redirect back to the workspace within ${timeout / 1000}s after LOG IN.`);
  }

  /** The user is logged in when the login form is gone and the app side menu has rendered. */
  async verifyHomePageDisplayed(): Promise<void> {
    await expect(this.usernameInput).toHaveCount(0);
    await expect(this.page.locator('#sideNav')).toBeVisible({ timeout: 60_000 });
  }

  // ------------------------------------------------------------------ full flow

  /**
   * Full login flow. It runs once per execution, in the shared browser page
   * (see fixtures/base.fixture.ts); the page then stays logged in for all four tests.
   *
   * Credentials are submitted at most twice: once, and once more only if the first attempt failed and the login
   * form is shown again. Human verification and rejected logins are never retried.
   */
  async login(workspaceUrl: string, username: string, password: string): Promise<void> {
    this.secrets = [username, password];
    await this.openAndWaitForLoginPage(workspaceUrl);

    let firstFailure = '';
    try {
      await this.submitCredentials(username, password);
      await this.waitForWorkspaceHome(workspaceUrl, 90_000);
      return;
    } catch (error) {
      if (error instanceof LoginStoppedError) throw error;
      firstFailure = scrubSecrets(error instanceof Error ? error.message : String(error), this.secrets);
    }

    // The single recovery. It covers a failed fill / click as well as a stalled redirect. Like a user would, the
    // workspace is opened again: if the session was created we are simply in, if not the login form is shown
    // again and the credentials are entered one more time.
    try {
      await this.page.goto(workspaceUrl);
      const formShown = await this.usernameInput
        .waitFor({ state: 'visible', timeout: 45_000 })
        .then(() => true, () => false);
      if (formShown) {
        await this.stopIfVerificationOrRejection();
        await this.submitCredentials(username, password);
      }
      await this.waitForWorkspaceHome(workspaceUrl, 120_000);
    } catch (error) {
      if (error instanceof LoginStoppedError) throw error;
      const second = scrubSecrets(error instanceof Error ? error.message : String(error), this.secrets);
      throw new Error(`${second} (first attempt: ${firstFailure})`);
    }
  }

  // ------------------------------------------------------------------ failure evidence

  /**
   * A screenshot of the page as it is, with the username and password fields blacked out, so the typed
   * credentials are not in the picture. Returns false if no screenshot could be taken.
   */
  async saveFailureScreenshot(file: string): Promise<boolean> {
    try {
      if (this.page.isClosed()) return false;
      await this.page.screenshot({
        path: file,
        mask: [this.usernameInput, this.passwordInput],
        timeout: 15_000,
      });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Facts about the login page for the error report: where it is, whether the fields are filled (yes/no only),
   * and whether the LOG IN button is visible, enabled, and not covered by something else. No values, no query string.
   */
  async describeFailure(): Promise<string> {
    const lines: string[] = [];
    const safely = async (label: string, read: () => Promise<string>): Promise<void> => {
      try {
        lines.push(`${label}: ${await read()}`);
      } catch {
        lines.push(`${label}: (could not be read)`);
      }
    };

    await safely('page', async () => {
      const url = new URL(this.page.url());
      return `${url.origin}${url.pathname}`; // the query string holds login state tokens
    });
    await safely('username field', async () =>
      `count=${await this.usernameInput.count()}, visible=${await this.usernameInput.isVisible()}, ` +
      `filled=${(await this.usernameInput.inputValue()).length > 0}`
    );
    await safely('password field', async () =>
      `count=${await this.passwordInput.count()}, visible=${await this.passwordInput.isVisible()}, ` +
      `filled=${(await this.passwordInput.inputValue()).length > 0}`
    );
    await safely('LOG IN button', async () => {
      const count = await this.loginButton.count();
      if (count === 0) return 'count=0 (not on the page)';
      const visible = await this.loginButton.first().isVisible();
      const enabled = await this.loginButton.first().isEnabled();
      const box = await this.loginButton.first().boundingBox();
      const topElement = await this.loginButton.first().evaluate((button) => {
        const rect = button.getBoundingClientRect();
        const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        if (!top) return 'nothing at the button centre';
        if (top === button || button.contains(top)) return 'the button itself (not covered)';
        return `covered by <${top.tagName.toLowerCase()}${top.id ? ` id="${top.id}"` : ''} class="${String(top.className).slice(0, 80)}">`;
      });
      const size = box ? `${Math.round(box.width)}x${Math.round(box.height)} at ${Math.round(box.x)},${Math.round(box.y)}` : 'no box';
      return `count=${count}, visible=${visible}, enabled=${enabled}, ${size}, ${topElement}`;
    });
    await safely('human verification shown', async () => String(await this.isVisibleSafely(this.humanVerification)));
    await safely('message on the page', async () => {
      if (!(await this.isVisibleSafely(this.pageMessages))) return '(none)';
      const text = (await this.pageMessages.first().innerText()).replace(/\s+/g, ' ');
      return `"${scrubSecrets(text, this.secrets).slice(0, 200)}"`;
    });

    return lines.map((line) => scrubSecrets(line, this.secrets)).join('\n  ');
  }
}
