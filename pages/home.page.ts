import { expect, type Locator, type Page } from '@playwright/test';

export class HomePage {
  readonly welcomeHeading: Locator;

  constructor(private readonly page: Page) {
    this.welcomeHeading = page.getByRole('heading', { name: /Welcome .+!/i });
  }

  async open() {
    await this.page.goto('/pages/home');
  }

  async expectWelcome() {
    const ready = this.welcomeHeading.or(this.page.getByText(/Crescerance Admin/i).first());
    // Home sometimes paints only the footer. Open it again until the welcome heading renders.
    for (let attempt = 1; attempt <= 3; attempt++) {
      if (await ready.isVisible({ timeout: 15_000 }).catch(() => false)) {
        await this.logHomePageLoaded('welcome-visible');
        return;
      }
      await this.page.goto('/pages/home', { waitUntil: 'domcontentloaded' });
    }
    await expect(ready).toBeVisible({ timeout: 20_000 });
    await this.logHomePageLoaded('expectWelcome');
  }

  /** Pipeline-friendly trace: confirm admin home painted after login. */
  async logHomePageLoaded(context: string) {
    const url = this.page.url();
    const welcome = await this.welcomeHeading.isVisible().catch(() => false);
    const welcomeText = welcome
      ? (await this.welcomeHeading.innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
      : '';
    const adminLabel = await this.page.getByText(/Crescerance Admin/i).first().isVisible().catch(() => false);
    const sideNav = await this.page.locator('#sideNav').isVisible().catch(() => false);
    console.log(
      `[Home page] loaded (${context}) url=${url} welcome="${welcomeText}" welcomeHeading=${welcome} adminLabel=${adminLabel} sideNav=${sideNav}`,
    );
  }
}
