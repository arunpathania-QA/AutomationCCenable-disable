import { expect } from '@playwright/test';
import { BasePage } from '../Abstract/base-page';
import { pause } from '../../utils/pause';

function baseUrl(): string {
  const url = process.env.BASE_URL?.trim();
  if (!url) throw new Error('BASE_URL is not set.');
  return url;
}

/** Registrant login with auth-callback/hash URLs (Payment UI — does not change legacy LoginPage). */
export class RegistrantLoginPage extends BasePage {
  async open() {
    for (let attempt = 1; attempt <= 2; attempt++) {
      if (this.page.isClosed()) {
        throw new Error('Browser closed before login navigation. Re-run headed tests without closing the window.');
      }
      try {
        await this.page.goto('/', { waitUntil: 'domcontentloaded', timeout: 90_000 });
        await this.page.locator('#UserName').waitFor({ state: 'visible', timeout: 60_000 });
        return;
      } catch (error) {
        if (this.page.isClosed()) {
          throw new Error(
            'Browser closed during login navigation. Confirm env/preview8.env BASE_URL and do not close the headed window.',
          );
        }
        if (attempt === 2) throw error;
        await pause(1_500);
      }
    }
  }

  private loginErrorMessage() {
    return this.page
      .locator('.validation-summary-errors li, .field-validation-error, .text-danger li')
      .filter({
        hasText:
          /invalid username or password|does not exist|invalid password|incorrect password|field is required/i,
      })
      .first();
  }

  private async fillAndSubmit(email: string, password: string) {
    const username = this.page.locator('#UserName');
    const passwordInput = this.page.locator('#Password');

    await username.waitFor({ state: 'visible', timeout: 30_000 });
    await expect
      .poll(
        async () => {
          if ((await username.inputValue()) !== email) await username.fill(email);
          if ((await passwordInput.inputValue()) !== password) await passwordInput.fill(password);
          await this.page.waitForTimeout(500);
          return (
            (await username.inputValue()) === email && (await passwordInput.inputValue()) === password
          );
        },
        { message: 'Username and password fields did not keep their values', timeout: 20_000 },
      )
      .toBe(true);

    await this.page.locator('form').first().evaluate((form: HTMLFormElement) => form.submit());
  }

  private async waitForLoginErrorMessage(): Promise<string | undefined> {
    const errorMessage = this.loginErrorMessage();
    const visible = await errorMessage
      .waitFor({ state: 'visible', timeout: 15_000 })
      .then(() => true)
      .catch(() => false);
    if (!visible) return undefined;
    return (await errorMessage.textContent())?.trim() || 'Login failed';
  }

  async login(email: string, password: string) {
    if (!email || !password) {
      throw new Error('Email and password are required for registrant login');
    }

    for (let attempt = 1; attempt <= 2; attempt++) {
      await this.fillAndSubmit(email, password);

      const message = await this.waitForLoginErrorMessage();
      if (!message) {
        break;
      }

      if (attempt === 1 && /field is required/i.test(message)) {
        console.log(
          `[Registrant login] "${message}" — reload login page and refill once (user=${email})`,
        );
        await this.page.reload({ waitUntil: 'domcontentloaded', timeout: 90_000 });
        await this.page.locator('#UserName').waitFor({ state: 'visible', timeout: 60_000 });
        continue;
      }

      throw new Error(`${message} (user=${email})`);
    }

    const host = new URL(baseUrl()).host.replace(/\./g, '\\.');
    const onApp = new RegExp(`^https://${host}/`, 'i');

    await this.page
      .waitForURL(
        (url) => onApp.test(url.href) || /\/pages\/home/i.test(url.href) || /\/auth-callback/i.test(url.href),
        { timeout: 90_000 },
      )
      .catch(() => undefined);

    await expect
      .poll(
        async () => {
          const href = this.page.url();
          if (/\/pages\/home/i.test(href) && !/\/auth-callback/i.test(href)) return true;
          if (onApp.test(href) && /\/pages\/home/i.test(href)) return true;
          const welcome = await this.page
            .getByRole('heading', { name: /Welcome .+!/i })
            .isVisible()
            .catch(() => false);
          return welcome;
        },
        { timeout: 90_000, message: 'Expected home after login (auth-callback allowed)' },
      )
      .toBe(true);
  }
}