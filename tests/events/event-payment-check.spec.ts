import * as fs from 'fs';
import type { BrowserContext, Page } from '@playwright/test';
import { test, expect } from '../../fixtures/base.fixture';
import { RegistrationStore } from '../../utils/test-data';
import { EVENTS, MolEvent } from '../../utils/events';
import { POST_SUBMIT_TIMEOUT_MS } from '../../utils/browser-settings';
import { attachLoginEvidence, attachScreenshot } from '../../utils/evidence';
import {
  clearPendingSubmission,
  loadPendingSubmission,
  knownGroupIdsFromEarlierRuns,
  saveRecoveredRegistration,
  saveRegistrationState,
  savePendingSubmission,
  updateRegistrationState,
  registrationStateFile,
  RegistrationState,
} from '../../utils/registration-state';

// The same four tests run once for every event listed in utils/events.ts, one event after the other, in
// the SAME browser, context and page (see fixtures/base.fixture.ts). The MOL login happened once, before
// the very first test. Each test carries on from the page the previous test left behind and navigates with
// the application's own menus - there is no new login and no reload between tests or between events.
//
// Every event has its OWN store, state files and "already submitted" guard, so the registration, Group ID,
// Registration ID and invoice number of one event are never used for another.
//
// Every run creates exactly ONE brand-new registration per event (Test 1 of that event). Tests 2-4 verify
// that same registration and its invoice, so they run in order. If Test 1 of an event fails (or its new IDs
// cannot be captured), the remaining tests of THAT event are skipped: they never run with missing identifiers
// and never fall back to an older registration. The other event is not affected and never uses its data.

/** One store per event (one worker, so this module-level map is shared by all tests of the run). */
const stores = new Map<string, RegistrationStore>();

/** Adds a note to the HTML report. */
function note(type: string, description: string): void {
  test.info().annotations.push({ type, description });
}

/** Closes every tab except the shared page (for example an invoice tab left open by a failed test). */
async function closeOtherTabs(context: BrowserContext, keep: Page): Promise<number> {
  let closed = 0;
  for (const page of context.pages()) {
    if (page === keep || page.isClosed()) continue;
    await page.close().catch(() => undefined);
    closed++;
  }
  return closed;
}

/** HTML report titles only. The suite name and the test name are joined by Playwright with " › ". */
const REPORT_TITLES: Record<string, { suite: string; tests: readonly [string, string, string, string] }> = {
  acsba: {
    suite: 'ACSBA - CC Payments Disabled',
    tests: [
      'Verify Event Registration and Payment Option Is Unavailable on Registration Details',
      'Verify Registration Details and Absence of Payment Options',
      'Verify Invoice and Absence of Record Payment and Pay Invoice Options',
      'Verify My Transactions and Absence of Pay Invoice Option',
    ],
  },
  aaaa: {
    suite: 'AAAA - CC Payments Disabled',
    tests: [
      'Verify Event Registration and Payment Option Is Unavailable on Registration Details',
      'Verify Registration Details and Absence of Payment Options',
      'Verify Invoice and Absence of Record Payment and Pay Invoice Options',
      'Verify My Transactions and Absence of Pay Invoice Option',
    ],
  },
};

function defineEventTests(event: MolEvent, eventIndex: number): void {
  const store = new RegistrationStore();
  stores.set(event.key, store);
  const titles = REPORT_TITLES[event.key];
  if (!titles) throw new Error(`No HTML report titles are defined for event key "${event.key}".`);

  test.describe(titles.suite, () => {
    test.describe.configure({ mode: 'serial' });

    // ---------------------------------------------------------------------------
    test(titles.tests[0], async ({
      sharedContext,
      loginPage,
      eventRegistrationPage,
      registrationDetailPage,
      myRegistrationsPage,
    }) => {
      // This is the ONLY test that submits a registration, and it must run exactly once per event per
      // execution. A retry (for example "--retries=1") would run it again and create a second real registration.
      if (test.info().retry > 0) {
        throw new Error(
          'Refusing to run the registration test again (retry). Check My Registrations first - a registration ' +
            'may already exist. Run without --retries.'
        );
      }

      // In Step 5 the Billing Contact list can load slowly (refreshes), and after Register the application can take
      // up to 3 minutes to answer, followed by the recovery search, so allow extra time.
      test.setTimeout(15 * 60 * 1000);

      note('event', event.name);

      // A fresh registration is created on every run - nothing from an earlier run is reused.
      // The only thing read from an earlier run is this event's "pending" marker, to mention in the report that
      // a registration may have been left behind. Nothing from an earlier run is changed here: the previous
      // run's record stays as it is until the new registration is confirmed.
      const pendingFromEarlierRun = loadPendingSubmission(event.key);
      if (pendingFromEarlierRun) {
        note(
          'previous-run',
          'The previous run clicked Register for this event but never confirmed the result, so it may have left a ' +
            `registration (participant "${pendingFromEarlierRun.participantName}"). It is looked up (read-only) ` +
            'before anything new is submitted.'
        );
      }

      if (eventIndex === 0) {
        await test.step('Confirm the login worked (shared page is on the MOL home page)', async () => {
          await loginPage.verifyHomePageDisplayed();
          await attachLoginEvidence(loginPage.page, 'test1-01-mol-login-success.png');
        });
      } else {
        // The login happened once, before the first event. This event continues in the same session, from
        // whatever page the previous event left open, and navigates with the application's own menus.
        await test.step('Continue in the shared login session (no new login)', async () => {
          const closed = await closeOtherTabs(sharedContext, loginPage.page);
          if (closed > 0) note('closed-tabs', `${closed} leftover tab(s) from the previous event were closed.`);
          await attachScreenshot(loginPage.page, 'test1-01-shared-session-start-page.png');
        });
      }

      // RECOVERY OF AN EARLIER, UNCONFIRMED SUBMISSION - before this run submits anything for the event.
      // Read-only: it only searches My Registrations (no Register click, nothing created). A registration found for
      // the participant of the pending marker is saved to its own file ".auth/recovered-registration-<key>-<groupId>.json"
      // (the event's last-run record is untouched) and the pending marker is then cleared. If nothing, or more than
      // one registration, matches, the marker is left as it is and the result is only reported.
      if (pendingFromEarlierRun) {
        await test.step(`Recover the earlier unconfirmed "${event.name}" registration of ${pendingFromEarlierRun.participantName}`, async () => {
          const excludeGroupIds = new Set(knownGroupIdsFromEarlierRuns());
          for (const other of stores.values()) {
            const data = other.peek();
            if (data) excludeGroupIds.add(data.groupId);
          }
          const found = await myRegistrationsPage.findSubmittedRegistration({
            eventName: event.name,
            participantName: pendingFromEarlierRun.participantName,
            excludeGroupIds: [...excludeGroupIds],
          });
          await attachScreenshot(myRegistrationsPage.page, 'test1-02-earlier-registration-lookup.png');

          if (found.status === 'found') {
            const file = saveRecoveredRegistration(event.key, {
              status: 'complete',
              source: 'created-by-test',
              groupId: found.groupId,
              registrationId: found.registrationId,
              registrationDetailUrl: '',
              participantName: pendingFromEarlierRun.participantName,
              invoiceNumber: found.invoiceNumber,
              recovered: true,
            });
            clearPendingSubmission(event.key);
            note(
              'recovered-earlier-registration',
              `Found the earlier registration of "${pendingFromEarlierRun.participantName}": Group ID ${found.groupId}, ` +
                `Registration ID ${found.registrationId}, invoice ${found.invoiceNumber}. Saved to ` +
                `${file.split(/[\\/]/).pop()}. The pending marker was cleared.`
            );
          } else {
            note(
              'recovered-earlier-registration',
              `No registration was recorded: ${
                found.status === 'none'
                  ? `none found for "${pendingFromEarlierRun.participantName}" (${found.eventRows} row(s) of the event listed)`
                  : found.status === 'multiple'
                    ? `${found.count} registrations match, so none was chosen`
                    : `a match could not be read (${found.reason})`
              }. The pending marker was left in place.`
            );
          }
        });
      }

      await test.step(`Events > All Events > open "${event.name}"`, async () => {
        await eventRegistrationPage.openAllEvents();
        await eventRegistrationPage.openEvent(event.name);
      });

      const submitted = await test.step('Register for the event (5-step wizard, submitted once)', async () => {
        await eventRegistrationPage.startRegistration();
        return eventRegistrationPage.completeRegistrationWizard(store, ({ participantName }) =>
          // Written just before Register is clicked, so an interrupted run is never mistaken for "nothing happened".
          savePendingSubmission(event.key, { participantName })
        );
      });

      await test.step('Confirm the registration and capture its identifiers', async () => {
        let groupId: string;
        let registrationId: string;
        let detailUrl = ''; // not known for a recovered registration
        let invoiceNumber: string | undefined;
        const recovered = !submitted.confirmed;

        if (submitted.confirmed) {
          try {
            await registrationDetailPage.verifyLoaded();
            groupId = await registrationDetailPage.readGroupId();
            registrationId = await registrationDetailPage.readRegistrationId();
          } catch (error) {
            await attachScreenshot(registrationDetailPage.page, 'test1-09-registration-ids-not-captured.png');
            const reason = error instanceof Error ? error.message.split('\n')[0] : String(error);
            throw new Error(
              'STOPPED: Register was clicked, but the Group ID / Registration ID could not be captured, so the new ' +
                `registration of "${event.name}" is not confirmed. No further registration will be submitted for ` +
                'this event and its remaining tests are skipped. Check My Registrations to see whether a ' +
                `registration was created. Reason: ${reason}`
            );
          }
          const url = new URL(submitted.registrationDetailUrl ?? registrationDetailPage.page.url());
          url.search = ''; // drop "?openPayment=true"
          detailUrl = url.toString();
        } else {
          // RECOVERY. Register was clicked once and the detail page never opened, so the registration may or may not
          // exist. Register is NOT clicked again. The registration is looked up (read-only) in My Registrations,
          // ignoring every Group ID recorded by an earlier run, so old data can never be taken for this submission.
          const waited = submitted.noSubmissionSeen
            ? 'after the Register click the application sent no request that saves data (the click had no effect)'
            : `the registration detail page did not open within ${POST_SUBMIT_TIMEOUT_MS / 1000}s of the Register click`;
          note(
            'post-submit-recovery',
            `${waited}. Looking for the registration of "${submitted.participantName}" in My Registrations ` +
              '(Register is not clicked again).'
          );
          const excludeGroupIds = new Set(knownGroupIdsFromEarlierRuns());
          for (const other of stores.values()) {
            const data = other.peek();
            if (data) excludeGroupIds.add(data.groupId);
          }
          const found = await myRegistrationsPage.findSubmittedRegistration({
            eventName: event.name,
            participantName: submitted.participantName,
            excludeGroupIds: [...excludeGroupIds],
          });
          await attachScreenshot(myRegistrationsPage.page, 'test1-09a-recovery-my-registrations.png');

          if (found.status !== 'found') {
            const detail =
              found.status === 'none'
                ? `no registration of "${event.name}" for that participant was found (${found.eventRows} row(s) of the ` +
                  `event listed; search filter applied: ${found.filterApplied})`
                : found.status === 'multiple'
                  ? `${found.count} registrations of "${event.name}" match that participant, so none was chosen automatically`
                  : `a matching registration was found but could not be read (${found.reason})`;
            if (submitted.noSubmissionSeen && found.status === 'none') {
              throw new Error(
                `REGISTER CLICK HAD NO EFFECT: Register was clicked once for "${submitted.participantName}", but the ` +
                  'application sent no request that saves data afterwards, and ' +
                  `${detail}. So no registration was created by this run. Register was NOT clicked again. ` +
                  `The pending marker .auth/pending-registration-${event.key}.json was kept (it can be deleted). ` +
                  `The remaining tests of "${event.name}" are skipped. Run again.`
              );
            }
            throw new Error(
              `UNCONFIRMED SUBMISSION: Register was clicked once for "${submitted.participantName}" but the detail page did ` +
                `not open within ${POST_SUBMIT_TIMEOUT_MS / 1000}s, and ${detail}. The registration may still be processing ` +
                'or may not have been created. Register was NOT clicked again. The pending marker ' +
                `.auth/pending-registration-${event.key}.json was kept. Check My Registrations by hand before running ` +
                `again; the remaining tests of "${event.name}" are skipped.`
            );
          }
          groupId = found.groupId;
          registrationId = found.registrationId;
          invoiceNumber = found.invoiceNumber;
        }

        // Safety net: another event's registration must never be mistaken for this one.
        for (const [otherKey, other] of stores) {
          const data = other.peek();
          if (otherKey === event.key || !data) continue;
          expect(groupId, `Group ID must differ from the "${otherKey}" event's registration`).not.toBe(data.groupId);
          expect(registrationId, `Registration ID must differ from the "${otherKey}" event's registration`).not.toBe(
            data.registrationId
          );
        }

        store.set({
          groupId,
          registrationId,
          registrationDetailUrl: detailUrl,
          participantName: submitted.participantName,
          invoiceNumber,
        });

        // Saved only now that the registration is confirmed. This replaces this event's previous record
        // (a different earlier record is first copied to last-run-registration-<key>.previous.json).
        saveRegistrationState(event.key, {
          status: 'complete',
          source: 'created-by-test',
          groupId,
          registrationId,
          registrationDetailUrl: detailUrl,
          participantName: submitted.participantName,
          ...(invoiceNumber ? { invoiceNumber } : {}),
          ...(recovered ? { recovered: true } : {}),
        });
        clearPendingSubmission(event.key);

        note(
          'registration',
          recovered
            ? 'RECOVERED: the registration detail page did not open, so the registration was found in My Registrations.'
            : 'A new registration was created in this run.'
        );
        note('group-id', groupId);
        note('registration-id', registrationId);
        if (invoiceNumber) note('invoice-number', invoiceNumber);
        await attachScreenshot(
          registrationDetailPage.page,
          recovered ? 'test1-09-registration-recovered.png' : 'test1-09-registration-complete.png'
        );

        if (submitted.confirmed) {
          await test.step('Hard refresh Registration Details before Complete Payment validation', async () => {
            await registrationDetailPage.hardRefreshRegistrationDetail(
              { groupId, registrationId },
              detailUrl || undefined
            );
            note('refreshed', 'Registration Details hard-refreshed (cache bypass); same Group/Registration ID re-verified.');
          });

          await test.step(
            'Verify Complete Payment control and payment gateway popup are not accessible on Registration Details',
            async () => {
              await registrationDetailPage.expectPaymentGatewayPopupAbsent();
              await registrationDetailPage.expectCompletePaymentAbsent();
              note(
                'verified',
                'No sd-payment-gateway-popup and no Complete Payment control on post-register Registration Details.'
              );
            }
          );
        }
      });
    });

    // ---------------------------------------------------------------------------
    test(titles.tests[1], async ({
      myRegistrationsPage,
      registrationDetailPage,
    }) => {
      note('event', event.name);
      const { groupId, registrationId } = store.get();

      await test.step('Step 1 - Open My Registrations and search by Group ID', async () => {
        await myRegistrationsPage.open();
        note('search-boxes', (await myRegistrationsPage.listSearchBoxes()).join(' | '));
        await myRegistrationsPage.searchByGroupId(groupId);
      });

      await test.step('Step 2 - Verify Group ID, Registration ID and invoice number are in the same row', async () => {
        const row = await myRegistrationsPage.readAndVerifyRow({ groupId, registrationId });
        store.setInvoiceNumber(row.invoiceNumber);
        updateRegistrationState(event.key, groupId, { invoiceNumber: row.invoiceNumber });
        note('invoice-number', row.invoiceNumber);
        await attachScreenshot(myRegistrationsPage.page, 'test2-01-my-registrations-row-verified.png');

        if (event.verifyNameInRegistrationRow) {
          // Evidence is attached above, so it is in the report even if this check fails.
          await expect(
            myRegistrationsPage.resultRow(groupId),
            `The My Registrations row of ${groupId} should show the event "${event.name}"`
          ).toContainText(event.name);
          note('verified', `The My Registrations row shows the event name "${event.name}".`);
        }
      });

      await test.step('Step 3 - Open Registration Details (Registration ID link)', async () => {
        const usedLink = await myRegistrationsPage.openRegistrationDetail(groupId);
        note('registration-details-opened-via', `${usedLink} link`);

        const { groupIdDisplayed } = await registrationDetailPage.verifyDisplayedIds({ groupId, registrationId });
        if (!(await registrationDetailPage.verifyStatusCompleteIfDisplayed())) {
          note('limitation', 'No "Registration Status" is displayed on the Registration Details page.');
        }

        // Evidence first, then the check, so the screenshot is attached even if the check fails.
        await attachScreenshot(registrationDetailPage.page, 'test2-02-registration-details-before-payment-check.png');

        // Step 4 - on this page
        await registrationDetailPage.expectCompletePaymentAbsent();
        note('verified', '"Complete Payment" is absent on the Registration Details page opened from the row.');

        if (!groupIdDisplayed) {
          // The single-registration page only shows the Registration ID, so the Group ID is verified
          // on the group page (opened with the Group ID link from the same row).
          note(
            'limitation',
            'The Registration ID page does not display the Group ID. The Group ID was verified on the page opened with the Group ID link.'
          );
          await myRegistrationsPage.open();
          await myRegistrationsPage.searchByGroupId(groupId);
          await myRegistrationsPage.openGroupRegistrationDetail(groupId);

          const group = await registrationDetailPage.verifyDisplayedIds({ groupId, registrationId });
          expect(group.groupIdDisplayed, 'The group page should display the Group ID').toBe(true);
          await registrationDetailPage.verifyStatusCompleteIfDisplayed();
          await attachScreenshot(
            registrationDetailPage.page,
            'test2-03-group-registration-details-before-payment-check.png'
          );
          await registrationDetailPage.expectCompletePaymentAbsent();
          note('verified', '"Complete Payment" is absent on the group Registration Details page too.');

          const groupUrl = new URL(registrationDetailPage.page.url());
          groupUrl.search = '';
          store.get().registrationDetailUrl = groupUrl.toString();
          updateRegistrationState(event.key, groupId, { registrationDetailUrl: groupUrl.toString() });
        }
      });
    });

    // ---------------------------------------------------------------------------
    test(titles.tests[2], async ({ myRegistrationsPage }) => {
      note('event', event.name);
      const { groupId } = store.get();
      const invoiceNumber = store.requireInvoiceNumber();

      await test.step('Step 5 - Open My Registrations, search Group ID and open the invoice of the same row', async () => {
        await myRegistrationsPage.open();
        await myRegistrationsPage.searchByGroupId(groupId);
        await attachScreenshot(myRegistrationsPage.page, 'test3-01-my-registrations-invoice-row.png');

        if (await myRegistrationsPage.actionsColumnVisible()) {
          await test.step('Step 5a - Pay Now on the stored registration shows disabled payment options', async () => {
            await myRegistrationsPage.expectPayNowShowsDisabledPaymentOptions(groupId);
            note(
              'verified',
              `Pay Now for Group ID ${groupId} showed "Payment Options Not Available" and returned to My Registrations.`
            );
          });
        } else {
          note(
            'limitation',
            'The Actions column is not shown on My Registrations, so the Pay Now check was skipped.'
          );
        }

        const { invoice, openedIn } = await myRegistrationsPage.openInvoiceFromRow(groupId, invoiceNumber);
        note('invoice-opened-in', openedIn);

        await invoice.verifyLoaded(invoiceNumber);
        store.setInvoiceDetailUrl(invoice.url);
        updateRegistrationState(event.key, groupId, { invoiceDetailUrl: invoice.url });
        // Evidence first, then the check, so the screenshot is attached even if the check fails.
        await attachScreenshot(invoice.page, 'test3-02-invoice-from-my-registrations.png');

        await test.step('Step 6 - "Record Payment" must be absent', async () => {
          await invoice.expectRecordPaymentAbsent(invoiceNumber);
          note('verified', `"Record Payment" is absent on invoice ${invoiceNumber} opened from My Registrations.`);
        });

        await test.step('Step 7 - Pay Invoice payment restriction', async () => {
          const outcome = await invoice.expectPayInvoicePaymentRestriction(invoiceNumber);
          note(
            'verified',
            outcome === 'absent'
              ? `"Pay Invoice" is absent on invoice ${invoiceNumber} opened from My Registrations (payment restricted).`
              : `Pay Invoice on ${invoiceNumber} showed "Payment Options Not Available" and returned to the invoice detail.`
          );
        });
        await invoice.close();
      });
    });

    // ---------------------------------------------------------------------------
    test(titles.tests[3], async ({ myTransactionsPage }) => {
      note('event', event.name);
      // A full run already has the invoice in memory. An isolated rerun of this test uses the invoice
      // saved for this event (".auth/last-run-registration-<key>.json") and does not register again.
      if (!store.peek()?.invoiceNumber) {
        const saved = fs.existsSync(registrationStateFile(event.key))
          ? (JSON.parse(fs.readFileSync(registrationStateFile(event.key), 'utf8')) as RegistrationState)
          : undefined;
        if (!saved?.invoiceNumber) {
          throw new Error(
            `No invoice number is in memory or in ${registrationStateFile(event.key)}. ` +
              'Run the registration tests first, or keep the last-run file for this event.'
          );
        }
        store.set({
          groupId: saved.groupId,
          registrationId: saved.registrationId,
          registrationDetailUrl: saved.registrationDetailUrl,
          participantName: saved.participantName,
          invoiceNumber: saved.invoiceNumber,
          invoiceDetailUrl: saved.invoiceDetailUrl,
        });
        note('stored-invoice', `Using saved invoice ${saved.invoiceNumber} for ${event.name}. No new registration.`);
      }
      const invoiceNumber = store.requireInvoiceNumber();

      await test.step('Step 1 - Open My Transactions and locate the Search ID textbox', async () => {
        await myTransactionsPage.open();
        const { box, label } = await myTransactionsPage.locateInvoiceSearch();
        note('invoice-search-box', label);
        note(
          'search',
          'My Transactions search box placeholder is "Search ID". The stored invoice number is entered there. "Search Invoices" belongs to My Registrations.'
        );

        await test.step('Step 2 - Enter the stored invoice number in Search ID', async () => {
          await myTransactionsPage.searchInvoice(box, invoiceNumber);
          await attachScreenshot(myTransactionsPage.page, 'test4-01-my-transactions-invoice-search-result.png');
        });

        if (await myTransactionsPage.paymentColumnVisible()) {
          await test.step('Step 2a - Pay Invoice on the stored transaction shows disabled payment options', async () => {
            await myTransactionsPage.expectListPayInvoiceShowsDisabledPaymentOptions(invoiceNumber);
            note(
              'verified',
              `Pay Invoice for ${invoiceNumber} on My Transactions showed "Payment Options Not Available" and stayed on My Transactions.`
            );
          });
        } else {
          note(
            'limitation',
            'The Payment column is not shown on My Transactions, so the list Pay Invoice check was skipped.'
          );
        }
      });

      await test.step('Step 3 - Open the matching invoice', async () => {
        const { invoice, openedIn } = await myTransactionsPage.openInvoice(invoiceNumber);
        note('invoice-opened-in', openedIn);
        await invoice.verifyLoaded(invoiceNumber);
        await attachScreenshot(invoice.page, 'test4-02-invoice-from-my-transactions.png');

        const storedUrl = store.get().invoiceDetailUrl;
        if (storedUrl) {
          expect(new URL(invoice.url).pathname, 'Same invoice as the one opened from My Registrations').toBe(
            new URL(storedUrl).pathname
          );
        }

        await test.step('Step 4 - "Record Payment" must be absent (independent check)', async () => {
          await invoice.expectRecordPaymentAbsent(invoiceNumber);
          note('verified', `"Record Payment" is absent on invoice ${invoiceNumber} opened from My Transactions.`);
        });

        await test.step('Step 5 - Pay Invoice payment restriction', async () => {
          const outcome = await invoice.expectPayInvoicePaymentRestriction(invoiceNumber);
          note(
            'verified',
            outcome === 'absent'
              ? `"Pay Invoice" is absent on invoice ${invoiceNumber} opened from My Transactions (payment restricted).`
              : `Pay Invoice on ${invoiceNumber} (My Transactions) showed "Payment Options Not Available" and returned to the invoice detail.`
          );
        });
        await invoice.close();
      });
    });
  });
}

EVENTS.forEach((event, index) => defineEventTests(event, index));
