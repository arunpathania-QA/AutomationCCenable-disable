import type { BrowserContext, Page } from '@playwright/test';

export type ConsoleErrorEntry = {
  at: string;
  pageUrl: string;
  kind: 'console' | 'pageerror';
  text: string;
};

/**
 * Records browser console errors and uncaught page exceptions via page.on handlers.
 * Attach {@link ConsoleErrorCollector.format} output to the HTML report on failure.
 */
export class ConsoleErrorCollector {
  private readonly entries: ConsoleErrorEntry[] = [];
  private readonly wiredPages = new WeakSet<Page>();
  private contextListener?: (page: Page) => void;

  private push(kind: ConsoleErrorEntry['kind'], page: Page, text: string) {
    const line = text.trim();
    if (!line) return;
    this.entries.push({
      at: new Date().toISOString(),
      pageUrl: page.url(),
      kind,
      text: line,
    });
  }

  attachToPage(page: Page): void {
    if (this.wiredPages.has(page)) return;
    this.wiredPages.add(page);

    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      const location = message.location();
      const where =
        location.url && location.lineNumber
          ? ` (${location.url}:${location.lineNumber}:${location.columnNumber})`
          : '';
      this.push('console', page, `${message.text()}${where}`);
    });

    page.on('pageerror', (error) => {
      const stack = error.stack?.trim();
      this.push('pageerror', page, stack ? `${error.message}\n${stack}` : error.message);
    });
  }

  wireContext(context: BrowserContext): void {
    for (const page of context.pages()) {
      this.attachToPage(page);
    }
    if (!this.contextListener) {
      this.contextListener = (page) => this.attachToPage(page);
      context.on('page', this.contextListener);
    }
  }

  detachContext(context: BrowserContext): void {
    if (this.contextListener) {
      context.off('page', this.contextListener);
      this.contextListener = undefined;
    }
  }

  hasEntries(): boolean {
    return this.entries.length > 0;
  }

  format(): string {
    if (!this.entries.length) {
      return 'No browser console errors or uncaught exceptions were recorded for this test.\n';
    }
    return this.entries
      .map(
        (entry, index) =>
          `[${index + 1}] ${entry.at} | ${entry.kind} | ${entry.pageUrl}\n${entry.text}\n`,
      )
      .join('\n');
  }
}