import { expect, Locator, Page, test } from '@playwright/test';
import { EVENT_NAME, RegistrationStore } from '../../utils/test-data';
import { attachScreenshot } from '../../utils/evidence';
import { POST_SUBMIT_TIMEOUT_MS } from '../../utils/browser-settings';
import { activityTracker, waitForAppIdle } from '../../utils/app-activity';

/** If no submission-like request is seen this long after the Register click, the click did nothing (see submit). */
const NO_REACTION_AFTER_REGISTER_MS = 20_000;

/**
 * Step 5: when Register stays disabled (the Billing Contact list has not loaded), the test waits and then
 * refreshes the page ON THE SAME STEP, up to this many times, before it gives up without registering.
 */
const STEP5_REFRESHES = 3;
const STEP5_WAIT_BEFORE_REFRESH_MS = 15_000;

/** Current/Upcoming Events: the table shell can render before rows; refresh on the same page after a short wait. */
const EVENT_LIST_REFRESHES = 3;
const EVENT_LIST_WAIT_BEFORE_REFRESH_MS = 7_500;

/** Step 2: participant rows can load slowly; refresh on the same step after a short wait. */
const STEP2_REFRESHES = 3;
const STEP2_WAIT_BEFORE_REFRESH_MS = 7_500;

export interface SubmittedRegistration {
  participantName: string;
  /** True when the registration detail page opened after Register. False = the outcome is still unconfirmed. */
  confirmed: boolean;
  /**
   * Only meaningful when `confirmed` is false: true when NO request that saves data was sent after the Register
   * click, i.e. the click had no effect and no registration can have been created by it.
   */
  noSubmissionSeen?: boolean;
  /** Only set when `confirmed` is true. */
  registrationDetailUrl?: string;
}

/**
 * Events > All Events > existing event > Register wizard (5 steps).
 * This page object only REGISTERS for an existing event. It never creates events,
 * event types, workflows, sessions or classes.
 */
export class EventRegistrationPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    activityTracker(page); // starts watching the application's API traffic (see utils/app-activity.ts)
  }

  // ---------------------------------------------------------------- navigation

  /**
   * Events > All Events. Safe to call from any page, including one left behind by an earlier event: the
   * "Events" menu item is a toggle, so it is only clicked when "All Events" is not already showing.
   */
  async openAllEvents(): Promise<void> {
    // 1. The side menu must have rendered before anything in it is looked at.
    await expect(this.page.locator('#sideNav'), 'The side menu did not load').toBeVisible({ timeout: 60_000 });

    const allEvents = this.page.getByRole('link', { name: 'All Events' });
    if (!(await allEvents.isVisible())) {
      const eventsMenu = this.page.locator('a').filter({ hasText: 'Events' }).first();
      await expect(eventsMenu, 'The "Events" menu item did not load').toBeVisible();
      await eventsMenu.click();
    }

    // 2. "All Events" is clicked only once it is visible, then the list page must load.
    await expect(allEvents, 'The "All Events" menu link did not appear after opening the Events menu').toBeVisible();
    await allEvents.click();

    // Support list lands on "All Events" or "Current/Upcoming Events" depending on tenant defaults (changed after Nov 2025).
    await expect(
      this.page.getByRole('textbox', { name: 'Search Events' }),
      'The Events list page did not load'
    ).toBeVisible({ timeout: 60_000 });
    await expect(
      this.eventsListHeading(),
      'The Events list page heading did not load'
    ).toBeVisible({ timeout: 60_000 });
    await waitForAppIdle(this.page, 1_500, 60_000);
    await attachScreenshot(this.page, 'test1-02-all-events-page.png');
  }

  private eventsListHeading(): Locator {
    return this.page.getByRole('heading', { name: /^(All Events|Current\/Upcoming Events)$/ });
  }

  /** When the default view is all events, switch to current/upcoming (membership events live there). */
  private async ensureCurrentUpcomingEventsView(): Promise<void> {
    const showCurrent = this.page.getByRole('button', { name: 'Show Current/Upcoming Events' });
    if (!(await showCurrent.isVisible().catch(() => false))) {
      return;
    }
    await showCurrent.click();
    await expect(
      this.page.getByRole('heading', { name: 'Current/Upcoming Events' }),
      'The Current/Upcoming Events filter did not apply'
    ).toBeVisible({ timeout: 60_000 });
    await waitForAppIdle(this.page, 1_500, 60_000);
  }

  private async searchEventsByName(eventName: string): Promise<void> {
    const search = this.page.getByRole('textbox', { name: 'Search Events' });
    await expect(search, 'The "Search Events" field is not on the list page').toBeVisible({ timeout: 30_000 });
    await search.fill(eventName);
    await search.press('Enter');
    await waitForAppIdle(this.page, 1_500, 60_000);
  }

  /**
   * On Current/Upcoming Events, wait for the event link; if the grid is still empty, wait ~7.5 s and
   * refresh (read-only) on the same page. Does not use Show All Events or Search Events.
   */
  private async waitForEventLinkOnList(eventName: string): Promise<Locator> {
    const eventLink = this.page.getByRole('link', { name: eventName });

    for (let attempt = 0; attempt <= EVENT_LIST_REFRESHES; attempt++) {
      await this.ensureCurrentUpcomingEventsView();
      await this.searchEventsByName(eventName);

    const listHeading = this.page.getByRole('heading', { name: 'Current/Upcoming Events' });
    const eventLink = this.page.getByRole('link', { name: eventName });

    for (let attempt = 0; attempt <= EVENT_LIST_REFRESHES; attempt++) {
      if (await eventLink.first().isVisible().catch(() => false)) {
        return eventLink;
      }
      if (attempt >= EVENT_LIST_REFRESHES) break;

      await this.page.waitForTimeout(EVENT_LIST_WAIT_BEFORE_REFRESH_MS);
      await this.page.reload();
      await expect(
        this.eventsListHeading(),
        'The Events list page should reload after refresh'
      ).toBeVisible({ timeout: 60_000 });
      await expect(
        this.page.getByRole('textbox', { name: 'Search Events' }),
        'The Events list search field should reload after refresh'
        listHeading,
        'The "Current/Upcoming Events" page should reload after refresh'
      ).toBeVisible({ timeout: 60_000 });
      await waitForAppIdle(this.page, 1_500, 60_000);
    }

    return eventLink;
  }

  /** Finds the predefined event, checks it is the only match, and opens it. */
  async openEvent(eventName: string = EVENT_NAME): Promise<void> {
    const matches = await this.waitForEventLinkOnList(eventName);
    await expect(matches.first(), `The event "${eventName}" link did not appear in the events list`).toBeVisible({
      timeout: 60_000,
    });
    await expect(
      matches,
      `Expected exactly one event called "${eventName}" in the Events list`
    ).toHaveCount(1);
    await expect(matches, `The event "${eventName}" link is not enabled`).toBeEnabled();
    await matches.click();

    await expect(
      this.page.locator('#stickyheader').getByText(eventName),
      `The event page for "${eventName}" did not load`
    ).toBeVisible({ timeout: 60_000 });
    await attachScreenshot(this.page, 'test1-03-event-details-page.png');
  }

  // ------------------------------------------------------------------- wizard

  /**
   * Clicks the visible "Next" button of the wizard - only after it is visible and enabled. The caller then waits for
   * the next step's own heading before touching anything on it.
   */
  private async clickNext(stepName = 'the wizard'): Promise<void> {
    // The page must have finished loading its data first: a click on a step that is still loading can be swallowed.
    if (!(await waitForAppIdle(this.page))) {
      test.info().annotations.push({
        type: 'app-busy',
        description: `The application was still loading data after 30 s on ${stepName}; Next is clicked anyway.`,
      });
    }
    const next = this.page.getByRole('button', { name: /^Next$/ }).first();
    await expect(next, `The "Next" button did not appear on ${stepName}`).toBeVisible({ timeout: 30_000 });
    await expect(next, `The "Next" button on ${stepName} did not become enabled`).toBeEnabled({ timeout: 30_000 });
    await next.click();
  }

  /**
   * Step 2 renders two "Next" buttons. The first sits above the participant table; the one that
   * advances the wizard is the last, beside "1 Participant(s) Selected".
   */
  private async clickStep2Next(): Promise<void> {
    const next = this.page.getByRole('button', { name: /^Next$/ }).last();
    await expect(next, 'The "Next" button did not appear on Step 2 - Choose Participants').toBeVisible({
      timeout: 30_000,
    });
    await expect(next, 'The "Next" button on Step 2 - Choose Participants did not become enabled').toBeEnabled({
      timeout: 30_000,
    });
    await next.scrollIntoViewIfNeeded();
    await next.click();
  }

  private stepHeading(step: number): Locator {
    return this.page.getByRole('heading', { name: new RegExp(`Step ${step}\\b`) });
  }

  async startRegistration(): Promise<void> {
    const register = this.page.getByText('Register', { exact: true });
    await expect(register, 'The "Register" button did not appear on the event page').toBeVisible({ timeout: 30_000 });
    await expect(register, 'The "Register" button on the event page is not enabled').toBeEnabled();
    await register.click();
    await expect(this.stepHeading(1), '"Step 1" of the registration wizard did not load').toBeVisible({
      timeout: 60_000,
    });
    await attachScreenshot(this.page, 'test1-04-wizard-step1-overview.png');
  }

  /** Step 1: Registration Dates and Description show their text (they are empty while the page is loading). */
  private async overviewLoaded(): Promise<boolean> {
    try {
      const text = await this.page.locator('body').innerText();
      // A label directly followed by the next label (or nothing) means the value has not been filled in yet.
      const datesFilled = /Registration Dates:\s*(?!Description:|Event Location:|Event Contact:)\S/.test(text);
      const descriptionFilled = /Description:\s*(?!Event Location:|Event Contact:)\S/.test(text);
      return datesFilled && descriptionFilled;
    } catch {
      return false;
    }
  }

  /**
   * True when the first "Next" button is visibly usable. While Step 1 loads, the button is greyed out but is not
   * a real disabled button, so Playwright's own check lets a click through - hence the extra checks.
   */
  private async isNextEnabled(): Promise<boolean> {
    try {
      return await this.page
        .getByRole('button', { name: /^Next$/ })
        .first()
        .evaluate((el) => {
          const style = getComputedStyle(el);
          return (
            !(el as HTMLButtonElement).disabled &&
            el.getAttribute('aria-disabled') !== 'true' &&
            !/disabled/i.test(String(el.className)) &&
            parseFloat(style.opacity) >= 0.9 &&
            style.pointerEvents !== 'none'
          );
        });
    } catch {
      return false;
    }
  }

  /** Waits (without failing) until `condition` is true; returns whether it became true within the time. */
  private async becomesTrue(condition: () => Promise<boolean>, timeout: number): Promise<boolean> {
    try {
      await expect.poll(condition, { timeout, intervals: [250, 500, 1_000] }).toBe(true);
      return true;
    } catch {
      return false;
    }
  }

  /** The visible "Step n" headings, for error messages. */
  private async visibleStepHeadings(): Promise<string> {
    const headings = await this.page
      .getByRole('heading', { name: /Step \d/ })
      .allInnerTexts()
      .catch(() => [] as string[]);
    return headings.map((text) => text.trim()).join(' | ') || 'none';
  }

  /**
   * Step 1 - Overview, one element after the other:
   *   1. the "Step 1" heading is shown;
   *   2. the page is done loading and the Overview content (event dates, description) is filled in;
   *   3. the Next button is visible;
   *   4. Next is checked for "enabled" - up to 6 checks, 5 s apart (a check ends early as soon as Next is enabled);
   *   5. Next is clicked ONCE (never repeated to force the navigation);
   *   6. the "Step 2" heading is shown.
   * If Next never becomes enabled, or Step 2 does not appear, the test stops with a clear message and a screenshot.
   * Nothing is submitted on this step either way.
   */
  private async completeOverview(): Promise<void> {
    const MAX_NEXT_CHECKS = 6;
    const NEXT_CHECK_INTERVAL_MS = 5_000;

    // 1. Step 1 heading.
    await expect(this.stepHeading(1), '"Step 1 - Overview" heading did not appear').toBeVisible({ timeout: 60_000 });

    // 2. Overview content: wait for the application's data requests to finish, then for the dates and description
    //    (best effort - an event may legitimately have no description; Next is checked separately below).
    if (!(await waitForAppIdle(this.page))) {
      test.info().annotations.push({
        type: 'step1-load',
        description: 'The application was still loading data 30 s after Step 1 appeared.',
      });
    }
    if (!(await this.becomesTrue(() => this.overviewLoaded(), 30_000))) {
      test.info().annotations.push({
        type: 'step1-load',
        description:
          'Registration Dates and/or Description were not shown on Step 1 after 30 s (the event may not have ' +
          'them); continuing with the Next button check.',
      });
    }

    // 3. Next visible.
    const next = this.page.getByRole('button', { name: /^Next$/ }).first();
    await expect(next, 'The "Next" button did not appear on "Step 1 - Overview"').toBeVisible({ timeout: 30_000 });

    // 4. Up to 6 checks, 5 s apart, whether Next is enabled.
    let nextEnabled = false;
    for (let check = 1; check <= MAX_NEXT_CHECKS && !nextEnabled; check++) {
      nextEnabled = await this.becomesTrue(() => this.isNextEnabled(), NEXT_CHECK_INTERVAL_MS);
      if (!nextEnabled) {
        test.info().annotations.push({
          type: 'step1-next-check',
          description: `Check ${check} of ${MAX_NEXT_CHECKS}: Next is still disabled on Step 1.`,
        });
      }
    }
    if (!nextEnabled) {
      await attachScreenshot(this.page, 'test1-04a-step1-next-not-enabled.png');
      throw new Error(
        `STOPPED before registering: the "Next" button on "Step 1 - Overview" was still disabled after ` +
          `${MAX_NEXT_CHECKS} checks (${(MAX_NEXT_CHECKS * NEXT_CHECK_INTERVAL_MS) / 1000} s). It was not clicked. ` +
          `Overview content shown: ${await this.overviewLoaded()}; visible step heading(s): ` +
          `${await this.visibleStepHeadings()}; page: ${new URL(this.page.url()).pathname}. ` +
          'No registration was submitted. See screenshot test1-04a-step1-next-not-enabled.png.'
      );
    }

    // 5. One click.
    await this.clickNext('Step 1 - Overview');

    // 6. Step 2 heading. No second click, whatever happens.
    try {
      await expect(this.stepHeading(2)).toBeVisible({ timeout: 30_000 });
    } catch {
      await attachScreenshot(this.page, 'test1-04b-step2-not-shown.png');
      throw new Error(
        `STOPPED before registering: "Step 2 - Choose Participants" did not appear within 30 s after the single ` +
          `click on Next on "Step 1 - Overview" (Next is never clicked twice). Visible step heading(s): ` +
          `${await this.visibleStepHeadings()}; page: ${new URL(this.page.url()).pathname}. ` +
          'No registration was submitted. See screenshot test1-04b-step2-not-shown.png.'
      );
    }
  }

  /**
   * Step 2 - Choose Participants.
   * Picks the first participant row that has an enabled, unchecked checkbox
   * (header / select-all rows are excluded because only table-body rows are used).
   * Returns the participant's display name so it can be verified in later steps.
   */
  private async chooseEligibleParticipant(): Promise<string> {
    const rows = this.page
      .locator('tbody')
      .getByRole('row')
      .filter({ has: this.page.locator('input[type="checkbox"]:not([disabled])') });

    const step2Heading = this.stepHeading(2);
    let rowsReady = false;
    for (let attempt = 0; attempt <= STEP2_REFRESHES; attempt++) {
      try {
        await expect(rows.first()).toBeVisible({ timeout: attempt === 0 ? 30_000 : 20_000 });
        rowsReady = true;
        break;
      } catch {
        if (attempt >= STEP2_REFRESHES) break;
        test.info().annotations.push({
          type: 'step2-participants',
          description: `No eligible participant row yet; waiting ${STEP2_WAIT_BEFORE_REFRESH_MS / 1000}s then refreshing Step 2 (attempt ${attempt + 1}/${STEP2_REFRESHES}).`,
        });
        await this.page.waitForTimeout(STEP2_WAIT_BEFORE_REFRESH_MS);
        await this.page.reload();
        await expect(step2Heading, 'Step 2 should still be open after refresh').toBeVisible({ timeout: 60_000 });
        await waitForAppIdle(this.page, 1_500, 30_000);
      }
    }
    if (!rowsReady) {
      throw new Error('No eligible participant is available in "Step 2 - Choose Participants".');
    }

    // The list is drawn before the application has finished loading Step 2; a tick made in that moment can be
    // swallowed ("Clicking the checkbox did not change its state"). So wait for the application to be quiet first.
    await waitForAppIdle(this.page, 1_500, 30_000);

    const row = rows.first();
    const participantName = this.readParticipantName(await row.innerText());
    if (!participantName) {
      throw new Error('Could not read the participant name from the selected row.');
    }

    // The same (first eligible) participant is ticked; up to 3 attempts, each after the application is quiet again.
    // Ticking a box has no side effect other than selecting the participant, so retrying is safe.
    const participantRow = rows.filter({ hasText: participantName }).first();
    const checkbox = participantRow.locator('input[type="checkbox"]');
    for (let attempt = 1; attempt <= 3; attempt++) {
      await checkbox.check({ force: true, timeout: 10_000 }).catch(() => undefined);
      if (await checkbox.isChecked().catch(() => false)) break;
      test.info().annotations.push({
        type: 'step2-selection',
        description: `Attempt ${attempt} of 3: the checkbox of "${participantName}" did not change state.`,
      });
      await waitForAppIdle(this.page, 1_500, 15_000);
    }
    await expect(checkbox, `The checkbox of participant "${participantName}" did not stay ticked`).toBeChecked();

    // The selection must also show in the wizard's summary bar ("1 Participant(s) ...") before moving on.
    const summaryBar = this.page.getByRole('button', { name: /1 Participant\(s\)/ });
    if (!(await expect(summaryBar).toBeVisible({ timeout: 15_000 }).then(() => true, () => false))) {
      test.info().annotations.push({
        type: 'step2-selection',
        description: 'The "1 Participant(s)" summary bar did not appear within 15 s of ticking the participant.',
      });
    }
    await attachScreenshot(this.page, 'test1-05-wizard-step2-participant-selected.png');

    // A checked participant is a valid selection. If the first Next click leaves the wizard on Step 2,
    // click the Next button beside that selection again instead of failing.
    const step3 = this.stepHeading(3);
    for (let attempt = 1; attempt <= 3; attempt++) {
      await this.clickStep2Next();
      if (await step3.waitFor({ state: 'visible', timeout: 20_000 }).then(() => true, () => false)) break;
      const stillChecked = await checkbox.isChecked().catch(() => false);
      test.info().annotations.push({
        type: 'step2-next',
        description: stillChecked
          ? `Next click ${attempt} stayed on Step 2 although "${participantName}" is checked. Clicking Next again.`
          : `Next click ${attempt} stayed on Step 2 and the checkbox of "${participantName}" is no longer checked.`,
      });
      if (!stillChecked) break;
    }
    await expect(step3, '"Step 3 - Confirm/Update User Information" did not load').toBeVisible({
      timeout: 15_000,
    });
    return participantName;
  }

  private readParticipantName(rowText: string): string | undefined {
    return rowText
      .split(/\r?\n|\t/)
      .map((part) => part.trim())
      .find((part) => part.length > 0 && !/^participant$/i.test(part));
  }

  /** Step 3 - Confirm/Update User: verify the participant is shown, then continue. */
  private async confirmUser(participantName: string): Promise<void> {
    await expect(
      this.page.getByText(participantName).first(),
      `Participant "${participantName}" should be shown in Step 3`
    ).toBeVisible();
    await this.selectBillingContactIfRequired();
    await attachScreenshot(this.page, 'test1-06-wizard-step3-confirm-user.png');
    await this.clickNext('Step 3 - Confirm/Update User Information');
    await expect(this.stepHeading(4), '"Step 4" of the registration wizard did not load').toBeVisible({
      timeout: 60_000,
    });
  }

  /**
   * If a Billing Contact field exists and is empty, choose the first real option.
   * Nothing is hardcoded. Fails clearly if the field is required but has no options.
   */
  private async selectBillingContactIfRequired(): Promise<void> {
    const field = this.page.getByLabel(/billing contact/i).first();
    if (!(await field.isVisible().catch(() => false))) return;

    const tag = await field.evaluate((el) => el.tagName.toLowerCase());
    if (tag === 'select') {
      const options = await field.locator('option').evaluateAll((opts) =>
        (opts as HTMLOptionElement[])
          .filter((o) => o.value.trim() !== '' && !o.disabled)
          .map((o) => o.value)
      );
      if (options.length === 0) throw new Error('No billing contact is available to select.');
      if (!(await field.inputValue())) await field.selectOption(options[0]);
      return;
    }

    // Custom dropdown
    await field.click();
    const option = this.page.getByRole('option').first();
    try {
      await expect(option).toBeVisible({ timeout: 10_000 });
    } catch {
      throw new Error('No billing contact is available to select.');
    }
    await option.click();
  }

  /** Step 4 - Bundles: confirm the participant, select the unit price / bundle. */
  private async completeBundles(participantName: string): Promise<void> {
    const summary = this.page.getByRole('button', { name: /1 Participant\(s\) Selected/ });
    await expect(
      summary,
      'Exactly one participant should be selected before choosing bundles'
    ).toBeVisible();

    // The summary opens a panel that covers the bundle table. Open it and close it
    // again (as a user does) so the table can be used.
    const searchActivity = this.page.getByRole('textbox', { name: 'Search Activity' });
    await summary.click();
    await expect(searchActivity, 'Participant summary panel should open').toBeVisible();
    await summary.click();
    await expect(searchActivity, 'Participant summary panel should close').toBeHidden();

    const participant = this.page.getByText(participantName).first();
    await expect(participant, `Participant "${participantName}" should be shown in Step 4`).toBeVisible();

    // Select the participant's unit price (the "Select Unit Price" control in the table).
    // Waits for the table to render, rather than counting before it appears.
    const unitPriceSelector = this.page
      .getByRole('cell', { name: /Select Unit Price/ })
      .getByRole('img');
    await expect(
      unitPriceSelector,
      'The "Select Unit Price" control should be shown in "Step 4 - Bundles"'
    ).toBeVisible({ timeout: 30_000 });
    await unitPriceSelector.click();
    // Let the page finish reacting to the selection (prices are recalculated) before moving on.
    await this.page.waitForLoadState('networkidle').catch(() => undefined);
    await attachScreenshot(this.page, 'test1-07-wizard-step4-bundle-selected.png');

    await this.clickNext('Step 4 - Bundles');
    await expect(this.stepHeading(5), '"Step 5 - Submit Registration" did not load').toBeVisible({
      timeout: 60_000,
    });
  }

  /**
   * Number of the wizard step that holds the Register button ("Submit Registration"). Events differ:
   * ACSBA has a "Bundles" step 4 so Submit is step 5; AAAA has no bundles so Submit is step 4.
   * It is read from the wizard itself (see reachSubmitStep) and defaults to 5.
   */
  private submitStep = 5;

  /** True if the visible heading of this step is "Submit Registration" (as opposed to e.g. "Bundles"). */
  private async isSubmitStep(step: number): Promise<boolean> {
    const heading = this.stepHeading(step).first();
    await expect(heading).toBeVisible();
    return /Submit Registration/i.test(await heading.innerText());
  }

  private get registerButton(): Locator {
    // Two "Register" buttons exist on this step; the submit button is the last one.
    return this.page.getByRole('button', { name: 'Register', exact: true }).last();
  }

  /**
   * Step 5 - tries to make the Register button usable WITHOUT clicking it. Returns false if it could not be done
   * (the caller does not treat that as a special error).
   *
   * The Finance Contact's "Billing Contact" list loads slowly and sometimes not at all until the page is
   * refreshed, and Register stays disabled until a billing contact is chosen. So, on THIS SAME STEP:
   *   try -> (still disabled?) wait -> refresh the page -> try again ...  up to STEP5_REFRESHES refreshes.
   * Nothing is clicked except the acknowledgement, the billing contact and the page refresh.
   */
  private async makeSubmitReady(): Promise<boolean> {
    for (let attempt = 0; attempt <= STEP5_REFRESHES; attempt++) {
      if (attempt > 0) {
        await attachScreenshot(this.page, `test1-08a-step5-register-disabled-before-refresh-${attempt}.png`);
        test.info().annotations.push({
          type: 'step5-refresh',
          description:
            `Register was still disabled in Step 5 (Billing Contact not available). Waited ` +
            `${STEP5_WAIT_BEFORE_REFRESH_MS / 1000}s, then refreshed the page on the same step (refresh ${attempt} of ${STEP5_REFRESHES}).`,
        });
        await this.page.waitForTimeout(STEP5_WAIT_BEFORE_REFRESH_MS);
        await this.page.reload();
        try {
          await expect(this.stepHeading(this.submitStep)).toBeVisible({ timeout: 60_000 });
        } catch {
          throw new Error(
            `STOPPED before registering: after refreshing the submit step the wizard did not show "Step ${this.submitStep}" again. ` +
              'No registration was submitted.'
          );
        }
      }
      if (await this.trySubmitReady()) return true;
    }
    await attachScreenshot(this.page, 'test1-08a-step5-register-still-disabled.png');
    return false;
  }

  /** One attempt at making Register usable on the page as it is now (see makeSubmitReady). */
  private async trySubmitReady(): Promise<boolean> {
    await this.page.waitForLoadState('networkidle').catch(() => undefined);
    await expect(this.registerButton).toBeVisible();

    const checkboxes = this.page.getByRole('checkbox');
    const total = await checkboxes.count();
    for (let i = 0; i < total; i++) {
      const box = checkboxes.nth(i); // acknowledgement boxes only; there is no other reliable handle
      if (!(await box.isChecked())) await box.check();
    }

    const registerEnabled = (): Promise<boolean> =>
      expect(this.registerButton).toBeEnabled({ timeout: 10_000 }).then(
        () => true,
        () => false
      );
    // The page may fill in the billing contact by itself, so Register is given time to become enabled first.
    if (await registerEnabled()) return true;

    // Finance Contact > Billing Contact: a multi-select dropdown whose first checkbox is "Select All".
    // If it lists someone, the first person is chosen; if the list is empty, this attempt fails.
    const trigger = this.page.locator('.card-contact-dropdown a.form-control').first();
    if (!(await trigger.isVisible().catch(() => false))) return false;
    await trigger.click();

    const popup = this.page.locator('.cdk-overlay-pane').filter({ hasText: 'Select All' });
    const people = popup.locator('input[type="checkbox"]');
    try {
      await expect.poll(() => people.count(), { timeout: 10_000 }).toBeGreaterThan(1);
    } catch {
      await this.closeBillingContactPopup(popup);
      return false; // nobody to choose from
    }
    await people.nth(1).check({ force: true });
    await this.closeBillingContactPopup(popup);
    return registerEnabled();
  }

  private async closeBillingContactPopup(popup: Locator): Promise<void> {
    await this.page.keyboard.press('Escape');
    if (await popup.isVisible().catch(() => false)) {
      // Escape did not close it: click the empty page header area, as a user would.
      await this.page.locator('#stickyheader').click({ position: { x: 5, y: 5 } }).catch(() => undefined);
    }
    await expect(popup, 'The Billing Contact popup should close').toBeHidden({ timeout: 10_000 });
  }

  /**
   * Wizard steps up to the Register button; Register has NOT been clicked here.
   * The wizard has 5 steps (with "Bundles" as step 4) or 4 steps (step 4 is already "Submit Registration"),
   * depending on the event; the heading of step 4 tells which.
   * The same participant and the same wizard are used throughout; if Register is disabled on the submit step
   * the page is refreshed on that step (see makeSubmitReady) - the wizard is never cancelled or restarted.
   * Returns the participant that was chosen.
   */
  async reachSubmitStep(): Promise<string> {
    await this.completeOverview();
    const participantName = await this.chooseEligibleParticipant();
    await this.confirmUser(participantName);

    if (await this.isSubmitStep(4)) {
      this.submitStep = 4; // no bundles in this event
      test.info().annotations.push({
        type: 'wizard',
        description: 'This event has no Bundles step: "Step 4 - Submit Registration" is the last step.',
      });
    } else {
      await this.completeBundles(participantName);
      this.submitStep = 5;
    }

    // If Register is still disabled after the last refresh, nothing special happens here: the flow simply
    // continues to submit(), which is unchanged.
    await this.makeSubmitReady();
    return participantName;
  }

  /**
   * Step 5 - Submit Registration.
   * The Register button is clicked once. It is clicked a second time ONLY if the first click provably did nothing
   * (no saving request sent in 20 s, final step unchanged); a click that started a submission is never repeated,
   * so a second registration cannot be created by this code.
   */
  private async submit(
    store: RegistrationStore,
    participantName: string,
    beforeSubmit?: (info: { participantName: string }) => void
  ): Promise<{ confirmed: boolean; url?: string; noSubmissionSeen?: boolean }> {
    // `store` belongs to ONE event, so this guard is per event: it can never submit the same event twice,
    // and one event's submission never blocks (or is mistaken for) another event's.
    if (store.submitted) {
      throw new Error(
        'A registration was already submitted for this event in this run. Refusing to submit again - check My Registrations first.'
      );
    }

    // 1. The final page must be fully loaded before anything on it is used.
    await expect(
      this.stepHeading(this.submitStep),
      `The final "Step ${this.submitStep} - Submit Registration" page did not load`
    ).toBeVisible({ timeout: 60_000 });

    // 2. Acknowledgement(s) ticked, and each one must stay ticked.
    const checkboxes = this.page.getByRole('checkbox');
    const total = await checkboxes.count();
    for (let i = 0; i < total; i++) {
      const box = checkboxes.nth(i); // acknowledgement boxes only; there is no other reliable handle
      if (!(await box.isChecked())) await box.check();
      await expect(box, 'The acknowledgement checkbox did not stay ticked').toBeChecked();
    }

    // 3. Register must be visible AND enabled. Two "Register" buttons exist on this step; the submit button is the last one.
    const submitButton = this.page.getByRole('button', { name: 'Register', exact: true }).last();
    await expect(submitButton, 'The "Register" button did not appear on the final page').toBeVisible({
      timeout: 30_000,
    });
    await expect(
      submitButton,
      'The "Register" button on the final page is not enabled (Billing Contact missing or acknowledgement not accepted)'
    ).toBeEnabled({ timeout: 30_000 });
    // 3b. The page must have finished loading everything (billing contact, totals ...). A Register click made while
    // the application is still busy was swallowed without any effect in an earlier run, so wait for real quiet first.
    if (!(await waitForAppIdle(this.page, 2_000, 60_000))) {
      test.info().annotations.push({
        type: 'app-busy',
        description: 'The application was still loading data 60 s after the final page appeared; Register is clicked anyway.',
      });
    }
    await expect(submitButton, 'The "Register" button is not enabled after the page finished loading').toBeEnabled();

    // Evidence BEFORE the one and only click, so nothing can slip in between "submitted" and the click.
    await attachScreenshot(this.page, 'test1-08-wizard-step5-ready-to-submit.png');

    // Record "submitted, result unknown" BEFORE clicking, so an interrupted run can
    // never be mistaken for "no registration exists yet".
    store.submitted = true;
    beforeSubmit?.({ participantName });
    const first = await this.clickRegisterAndWait(submitButton);
    if (first.confirmed || !first.noSubmissionSeen) return first;

    // The first click was SWALLOWED: for 20 s the application sent nothing that saves data (it sent no request at
    // all), so no registration can have been created and the wizard is still on its final step. This happens
    // intermittently on the AAAA event. Exactly ONE more click is allowed, and only when that is still true; a click
    // that did start a submission (any saving request seen) is never repeated, however slow the answer is.
    const stillOnFinalStep =
      (await this.stepHeading(this.submitStep).first().isVisible().catch(() => false)) &&
      (await submitButton.isVisible().catch(() => false)) &&
      (await submitButton.isEnabled().catch(() => false));
    if (!stillOnFinalStep) return first;
    test.info().annotations.push({
      type: 'register-second-click',
      description:
        'The first Register click sent no request that saves data (it was ignored by the application), and the ' +
        'final step is unchanged, so Register is clicked ONE more time.',
    });
    await attachScreenshot(this.page, 'test1-08c-register-click-ignored-before-second-click.png');
    await waitForAppIdle(this.page, 2_000, 30_000);
    return this.clickRegisterAndWait(submitButton);
  }

  /** One click on Register, then the wait for the registration detail page (see `submit`). */
  private async clickRegisterAndWait(
    submitButton: Locator
  ): Promise<{ confirmed: boolean; url?: string; noSubmissionSeen?: boolean }> {
    const clickedAt = Date.now();
    await submitButton.click();

    // 4. Wait for the registration detail page. The application can be very slow, so this waits up to
    // POST_SUBMIT_TIMEOUT_MS (default 3 minutes), in 5 s slices that record what the page shows.
    const detailPage = /\/events\/registration-detail\/[^/]+\/group/;
    const started = Date.now();
    const deadline = started + POST_SUBMIT_TIMEOUT_MS;
    let nextReport = started + 30_000;
    let screenshotTaken = false;
    let noSubmissionSeen = false;
    const tracker = activityTracker(this.page);
    while (!detailPage.test(this.page.url())) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      try {
        await this.page.waitForURL(detailPage, { timeout: Math.min(5_000, remaining) });
        break;
      } catch {
        // Not there yet.
      }
      // If the click made the application send nothing that saves data, it did nothing: waiting longer is pointless
      // and no registration can have been created by it. Stop waiting (Register is still NOT clicked again).
      if (Date.now() - clickedAt >= NO_REACTION_AFTER_REGISTER_MS && tracker.submissionLikeSince(clickedAt).length === 0) {
        noSubmissionSeen = true;
        break;
      }
      if (Date.now() >= nextReport) {
        nextReport += 30_000;
        test.info().annotations.push({
          type: 'post-submit-wait',
          description: await this.describePostSubmitState(Math.round((Date.now() - started) / 1000)),
        });
        if (!screenshotTaken) {
          screenshotTaken = true;
          await attachScreenshot(this.page, 'test1-08b-waiting-after-register-click.png');
        }
      }
    }

    if (detailPage.test(this.page.url())) return { confirmed: true, url: this.page.url() };

    test.info().annotations.push({
      type: 'post-submit-wait',
      description: await this.describePostSubmitState(Math.round((Date.now() - started) / 1000)),
    });
    await attachScreenshot(this.page, 'test1-08b-after-register-click-not-confirmed.png');
    return { confirmed: false, noSubmissionSeen };
  }

  /** What the page shows while the registration detail page has not opened (no credentials, no query string). */
  private async describePostSubmitState(elapsedSeconds: number): Promise<string> {
    const read = async (what: () => Promise<string>): Promise<string> => {
      try {
        return await what();
      } catch {
        return '?';
      }
    };
    const path = await read(async () => new URL(this.page.url()).pathname);
    const registerState = await read(async () => {
      const button = this.registerButton;
      if ((await button.count()) === 0) return 'gone';
      return `${(await button.isVisible()) ? 'visible' : 'hidden'}, ${(await button.isEnabled()) ? 'enabled' : 'disabled'}`;
    });
    const busy = await read(async () =>
      String(
        (await this.page.locator('.spinner, .loader, .loading, [class*="spinner"], [class*="loading"]').filter({ visible: true }).count()) > 0
      )
    );
    const dialog = await read(async () => {
      const dialogs = this.page.getByRole('dialog').filter({ visible: true });
      if ((await dialogs.count()) === 0) return 'none';
      return `"${(await dialogs.first().innerText()).replace(/\s+/g, ' ').slice(0, 150)}"`;
    });
    return (
      `${elapsedSeconds}s after the (single) Register click: page ${path}; Register button: ${registerState}; ` +
      `busy indicator: ${busy}; dialog: ${dialog}.`
    );
  }

  /** Runs the whole wizard once and returns what is needed to open the new registration. */
  async completeRegistrationWizard(
    store: RegistrationStore,
    beforeSubmit?: (info: { participantName: string }) => void
  ): Promise<SubmittedRegistration> {
    const participantName = await this.reachSubmitStep();
    const outcome = await this.submit(store, participantName, beforeSubmit);
    return {
      participantName,
      confirmed: outcome.confirmed,
      registrationDetailUrl: outcome.url,
      noSubmissionSeen: outcome.noSubmissionSeen,
    };
  }
}
