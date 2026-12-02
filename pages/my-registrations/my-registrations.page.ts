import { expect, Locator, Page } from '@playwright/test';
import { expectDisabledPaymentDialog } from '../invoice/disabled-payment-dialog';
import { InvoicePage, InvoiceOpenedIn } from '../invoice/invoice.page';
import { activityTracker, waitForAppIdle } from '../../utils/app-activity';
import { GROUP_ID_PATTERN, INVOICE_LINK_PATTERN, REGISTRATION_ID_PATTERN } from '../../utils/test-data';

export interface RegistrationRow {
  groupId: string;
  registrationId: string;
  invoiceNumber: string;
}

/** Outcome of looking for a registration that was submitted but whose confirmation page never opened. */
export type SubmittedRegistrationSearch =
  | { status: 'found'; groupId: string; registrationId: string; invoiceNumber: string }
  /** Nothing matched. `eventRows` = rows of the event that were looked at, `filterApplied` = every listed row was of the event. */
  | { status: 'none'; eventRows: number; filterApplied: boolean }
  | { status: 'multiple'; count: number }
  | { status: 'unreadable'; reason: string };

/** My Area > Registrations > My Registrations */
export class MyRegistrationsPage {
  readonly page: Page;
  readonly searchGroupId: Locator;
  /** The application also offers a "Search Registration ID" box. */
  readonly searchRegistrationId: Locator;
  readonly searchInvoices: Locator;

  constructor(page: Page) {
    this.page = page;
    activityTracker(page); // start tracking the application's requests before any search is typed
    this.searchGroupId = page.getByRole('textbox', { name: 'Search Group ID' });
    this.searchRegistrationId = page.getByRole('textbox', { name: 'Search Registration ID' });
    this.searchInvoices = page.getByRole('textbox', { name: 'Search Invoices' });
  }

  /**
   * My Area > Registrations > My Registrations.
   * Safe to call more than once: the side menu items are toggles, so a menu is
   * only clicked when it is not already open.
   */
  async open(): Promise<void> {
    const myRegistrations = this.page.getByRole('link', { name: 'My Registrations' });
    const registrationsMenu = this.page.locator('a').filter({ hasText: /^Registrations$/ });

    const shownWithin = (timeout: number): Promise<boolean> =>
      myRegistrations.waitFor({ state: 'visible', timeout }).then(
        () => true,
        () => false
      );

    // The side menu can still be drawing (or opening) its sub menu when this is called, so "not visible" is only
    // believed after a short wait - clicking the toggle on a menu that is already opening would close it again.
    if (!(await shownWithin(3_000))) {
      if (!(await registrationsMenu.isVisible())) {
        await this.page.locator('#sideNav a').filter({ hasText: 'My Area' }).click();
        await expect(registrationsMenu).toBeVisible();
      }
      // At most two toggles: the second one is only used if the first did not open the sub menu in time.
      for (let attempt = 1; attempt <= 2; attempt++) {
        await registrationsMenu.click();
        if (await shownWithin(10_000)) break;
      }
      await expect(myRegistrations, 'The "My Registrations" menu item did not appear in the side menu').toBeVisible();
    }
    await myRegistrations.click();
    await this.verifyLoaded();
  }

  async verifyLoaded(): Promise<void> {
    await expect(this.searchGroupId).toBeVisible({ timeout: 60_000 });
  }

  /** Names of every search box on the page - used to report what the app really supports. */
  async listSearchBoxes(): Promise<string[]> {
    const names: string[] = [];
    for (const box of await this.page.getByRole('textbox').all()) {
      const name =
        (await box.getAttribute('aria-label')) ?? (await box.getAttribute('placeholder')) ?? '';
      if (name.trim()) names.push(name.trim());
    }
    return names;
  }

  /** Types the Group ID into "Search Group ID", presses Enter and waits for exactly one matching row. */
  async searchByGroupId(groupId: string): Promise<void> {
    await this.searchGroupId.fill(groupId);
    await this.searchGroupId.press('Enter');
    await expect(
      this.resultRow(groupId),
      `Expected exactly one My Registrations row for Group ID ${groupId}`
    ).toHaveCount(1, { timeout: 60_000 });
    await expect(this.resultRow(groupId)).toBeVisible();
  }

  /** Actions column title. Absent on some lists; callers decide whether that skips the Pay Now check. */
  actionsColumnHeader(): Locator {
    return this.page
      .getByRole('columnheader', { name: 'Actions', exact: true })
      .or(this.page.locator('.ng2-smart-title').filter({ hasText: /^Actions$/ }));
  }

  /** True only when the Actions column is actually shown. A miss is not a test failure. */
  async actionsColumnVisible(): Promise<boolean> {
    return this.actionsColumnHeader()
      .first()
      .waitFor({ state: 'visible', timeout: 5_000 })
      .then(() => true, () => false);
  }

  /**
   * Opens Pay Now on the stored Group ID row and confirms payment options are disabled.
   * Call only after {@link actionsColumnVisible} is true. Assertion failures are not caught.
   */
  async expectPayNowShowsDisabledPaymentOptions(groupId: string): Promise<void> {
    await expect(this.actionsColumnHeader().first(), 'The Actions column should be visible').toBeVisible();

    const row = this.resultRow(groupId);
    await expect(row, `The My Registrations row for Group ID ${groupId} should be visible`).toBeVisible();
    const action = row.locator('sd-invoice-action-renderer');
    await expect(action, `The Action control for Group ID ${groupId} should be visible`).toBeVisible();
    await expect(action.getByText('Action', { exact: true })).toBeVisible();

    const menuToggle = action.locator('.btn-group > a').nth(1);
    await expect(menuToggle, `The Action menu for Group ID ${groupId} should be visible`).toBeVisible();
    await menuToggle.click();

    const payNow = this.page.getByText('Pay Now', { exact: true });
    await expect(payNow, `Pay Now should be visible for Group ID ${groupId}`).toBeVisible();
    await payNow.click();

    await expectDisabledPaymentDialog(this.page);

    await expect(this.searchGroupId, 'The browser should remain on My Registrations').toBeVisible();
    await expect(this.actionsColumnHeader().first(), 'The Actions column should still be visible').toBeVisible();
  }

  /** The single result row that contains the Group ID link. All other locators are scoped to it. */
  resultRow(groupId: string): Locator {
    return this.page
      .getByRole('row')
      .filter({ has: this.page.getByRole('link', { name: groupId, exact: true }) });
  }

  private groupIdLink(groupId: string): Locator {
    return this.resultRow(groupId).getByRole('link', { name: groupId, exact: true });
  }

  private registrationIdLink(groupId: string): Locator {
    return this.resultRow(groupId).getByRole('link', { name: REGISTRATION_ID_PATTERN });
  }

  private invoiceLink(groupId: string): Locator {
    return this.resultRow(groupId).getByRole('link', { name: INVOICE_LINK_PATTERN });
  }

  /**
   * Reads Group ID, Registration ID and invoice number from the SAME row, and checks
   * the Group ID and Registration ID against the expected values.
   * The invoice number is never read from any other row.
   */
  async readAndVerifyRow(expected: { groupId: string; registrationId: string }): Promise<RegistrationRow> {
    const { groupId, registrationId } = expected;

    await expect(this.groupIdLink(groupId), 'Group ID in the matching row').toBeVisible();
    await expect(
      this.resultRow(groupId).getByRole('link', { name: registrationId, exact: true }),
      'Registration ID in the same row as the Group ID'
    ).toBeVisible();
    await expect(
      this.invoiceLink(groupId),
      'Exactly one invoice link in the same row as the Group ID'
    ).toHaveCount(1);

    const invoiceNumber = (await this.invoiceLink(groupId).innerText()).trim();
    return { groupId, registrationId, invoiceNumber };
  }

  /**
   * RECOVERY after Register was clicked once and the confirmation page never opened. READ-ONLY: it never registers.
   *
   * Opens My Registrations, searches "Search Event" for the event, and keeps the rows that show BOTH the event name
   * and the participant that was submitted, ignoring any Group ID already recorded by an earlier run. Exactly one such
   * row is the registration of this submission (the participant was eligible, i.e. not yet registered, when chosen).
   * Zero rows or several rows are reported as they are - nothing is chosen automatically.
   */
  async findSubmittedRegistration(search: {
    eventName: string;
    participantName: string;
    excludeGroupIds: string[];
  }): Promise<SubmittedRegistrationSearch> {
    const normalise = (text: string): string => text.replace(/\s+/g, ' ').trim().toLowerCase();
    const event = normalise(search.eventName);
    const participant = normalise(search.participantName);
    const excluded = new Set(search.excludeGroupIds);

    await this.open();
    const searchEvent = this.page.getByRole('textbox', { name: 'Search Event' });
    await expect(searchEvent, 'The "Search Event" box should be visible on My Registrations').toBeVisible({
      timeout: 30_000,
    });
    await searchEvent.fill(search.eventName);
    await searchEvent.press('Enter');
    await waitForAppIdle(this.page, 1_500, 15_000);

    const rows = this.page
      .getByRole('row')
      .filter({ has: this.page.getByRole('link', { name: GROUP_ID_PATTERN }) });
    const rowTexts = async (): Promise<string[]> => (await rows.allInnerTexts()).map(normalise);

    // The list is filtered by the server: wait until every listed row belongs to the event (or time runs out).
    let filterApplied = false;
    try {
      await expect
        .poll(
          async () => {
            const texts = await rowTexts();
            return texts.length > 0 && texts.every((text) => text.includes(event));
          },
          { timeout: 30_000, intervals: [500, 1_000, 2_000] }
        )
        .toBe(true);
      filterApplied = true;
    } catch {
      // No rows, or rows of other events are still listed. The rows are filtered below anyway.
    }

    // The participant may not be written in the row itself, so the list is also narrowed with "Search Registrant".
    // The rows are then accepted without the name in their text ONLY when that search visibly reduced the list.
    let registrantFilterNarrowed = false;
    const searchRegistrant = this.page.getByRole('textbox', { name: 'Search Registrant', exact: true });
    if (filterApplied && (await searchRegistrant.isVisible().catch(() => false))) {
      const before = await rows.count();
      await searchRegistrant.fill(search.participantName);
      await searchRegistrant.press('Enter');
      await waitForAppIdle(this.page, 1_500, 15_000);
      try {
        await expect.poll(async () => (await rows.count()) !== before, { timeout: 10_000 }).toBe(true);
      } catch {
        // The list did not change (for example it already had a single row): the name must then be in the row text.
      }
      registrantFilterNarrowed = (await rows.count()) < before;
    }

    const matches: Locator[] = [];
    const total = await rows.count();
    let eventRows = 0;
    for (let i = 0; i < total; i++) {
      const row = rows.nth(i);
      const text = normalise(await row.innerText());
      if (!text.includes(event)) continue;
      eventRows++;
      if (!text.includes(participant) && !registrantFilterNarrowed) continue;
      const groupId = (await row.getByRole('link', { name: GROUP_ID_PATTERN }).first().innerText()).trim();
      if (excluded.has(groupId)) continue; // an older registration, never the one just submitted
      matches.push(row);
    }

    if (matches.length === 0) return { status: 'none', eventRows, filterApplied };
    if (matches.length > 1) return { status: 'multiple', count: matches.length };

    const row = matches[0];
    const groupLinks = row.getByRole('link', { name: GROUP_ID_PATTERN });
    const registrationLinks = row.getByRole('link', { name: REGISTRATION_ID_PATTERN });
    const invoiceLinks = row.getByRole('link', { name: INVOICE_LINK_PATTERN });
    const counts = [await groupLinks.count(), await registrationLinks.count(), await invoiceLinks.count()];
    if (counts[0] !== 1 || counts[1] !== 1 || counts[2] !== 1) {
      return {
        status: 'unreadable',
        reason:
          `the matching row has ${counts[0]} Group ID, ${counts[1]} Registration ID and ${counts[2]} invoice link(s); ` +
          'exactly one of each is needed',
      };
    }
    return {
      status: 'found',
      groupId: (await groupLinks.innerText()).trim(),
      registrationId: (await registrationLinks.innerText()).trim(),
      invoiceNumber: (await invoiceLinks.innerText()).trim(),
    };
  }

  /**
   * Opens the registration details using the Registration ID link of the matching row.
   * If the Registration ID is not a link, the Group ID link of the same row is used.
   * Returns which link was used.
   */
  async openRegistrationDetail(groupId: string): Promise<'registration-id' | 'group-id'> {
    if ((await this.registrationIdLink(groupId).count()) > 0) {
      await this.registrationIdLink(groupId).click();
      await expect(this.page).toHaveURL(/\/events\/registration-detail\//, { timeout: 60_000 });
      return 'registration-id';
    }
    await this.openGroupRegistrationDetail(groupId);
    return 'group-id';
  }

  /** Opens the registration details using the Group ID link (group view, which shows the Group ID). */
  async openGroupRegistrationDetail(groupId: string): Promise<void> {
    await this.groupIdLink(groupId).click();
    await expect(this.page).toHaveURL(/\/events\/registration-detail\//, { timeout: 60_000 });
  }

  /**
   * Opens the invoice link from the matching row, after checking it is the expected invoice.
   * Detects whether the invoice opens in a popup or in the same tab.
   */
  async openInvoiceFromRow(
    groupId: string,
    expectedInvoiceNumber: string
  ): Promise<{ invoice: InvoicePage; openedIn: InvoiceOpenedIn }> {
    await expect(this.invoiceLink(groupId)).toHaveCount(1);
    const shown = (await this.invoiceLink(groupId).innerText()).trim();
    expect(shown, 'Invoice number in the matching My Registrations row').toBe(expectedInvoiceNumber);
    return InvoicePage.openFromLink(this.page, this.invoiceLink(groupId));
  }
}
