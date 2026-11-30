import type { Page } from '@playwright/test';

/** Shared Playwright page wrapper for new page objects (does not replace legacy pages). */
export abstract class BasePage {
  constructor(protected readonly page: Page) {}

  protected async gotoAppPath(path: string) {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    await this.page.goto(normalized, { waitUntil: 'domcontentloaded' });
  }
}