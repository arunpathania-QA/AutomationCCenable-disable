import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './base-page';
import type {
  IParticipantSelectionStrategy,
  SelectedParticipant,
} from './contracts/participant-selection.contracts';
import { waitForAppIdle } from '../../utils/app-activity';
import { pause } from '../../utils/pause';
import { expectParticipantsSelectedOnWizard } from '../RegistrationtProcess/wizard-navigation.helper';

const selectedParticipantsBar = /View Selected Participant\(s\):\s*[1-9]/i;

const PARTICIPANT_ROWS_WAIT_MS = 60_000;
const MAX_PARTICIPANT_GRID_RELOADS = 2;

/**
 * Choose Participants: first enabled row checkbox (no name/email search).
 * Reloads the page when the grid fails to paint rows within 1 minute (transient load errors).
 */
export class FirstAvailableParticipantSelector extends BasePage implements IParticipantSelectionStrategy {
  private peopleTable() {
    return this.page.locator('table').first();
  }

  private participantRows(table: Locator) {
    return table.locator('tbody tr');
  }

  private async rowCheckboxEnabled(row: Locator): Promise<boolean> {
    const roleCb = row.getByRole('checkbox').first();
    if (await roleCb.isVisible().catch(() => false)) {
      return !(await roleCb.isDisabled().catch(() => true));
    }
    const inputCb = row.locator('input[type="checkbox"]').first();
    if (!(await inputCb.count())) return false;
    return !(await inputCb.isDisabled().catch(() => true));
  }

  private async enabledParticipantRowCount(table: Locator): Promise<number> {
    const rows = this.participantRows(table);
    const n = await rows.count();
    let enabled = 0;
    for (let i = 0; i < n; i++) {
      if (await this.rowCheckboxEnabled(rows.nth(i))) enabled++;
    }
    return enabled;
  }

  private async rowDisplayName(row: Locator): Promise<string | undefined> {
    const nameInHeading = row
      .getByRole('heading', { level: 6 })
      .getByRole('link')
      .filter({ hasNotText: /@/ });
    const count = await nameInHeading.count();
    for (let i = count - 1; i >= 0; i--) {
      const text = (await nameInHeading.nth(i).innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
      if (text.length > 2) return text;
    }
    const crmLink = row.locator('a[href*="/pages/crm/"]:not(:has(img))');
    const text = (await crmLink.first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
    return text || undefined;
  }

  private rowIdentity(row: Locator, fallbackMatch: string) {
    return async (): Promise<{ participantMatch: string; displayName?: string }> => {
      const rowText = (await row.innerText()).trim();
      const email = rowText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0];
      const displayName = await this.rowDisplayName(row);
      const participantMatch =
        email ?? (fallbackMatch.trim() || displayName || rowText.split(/\s+/).slice(0, 3).join(' '));
      return { participantMatch, displayName: displayName ?? (email ? undefined : participantMatch) };
    };
  }

  async selectOnChooseParticipantsStep(_preferredMatch?: string): Promise<SelectedParticipant> {
    await this.expectChooseParticipantsStepReady();
    await this.ensureParticipantGridVisibleWithReload();

    return this.selectFirstEnabledRow();
  }

  private async expectChooseParticipantsStepReady() {
    await expect(this.page.getByRole('heading', { name: /Step \d+ - Choose Participants/i })).toBeVisible({
      timeout: 45_000,
    });

    await expect(this.page.getByRole('textbox', { name: 'Search All People' })).toBeVisible({ timeout: 45_000 });

    await this.page
      .getByText('Loading...', { exact: true })
      .waitFor({ state: 'hidden', timeout: 60_000 })
      .catch(() => undefined);
    await this.page.locator('.loader').first().waitFor({ state: 'hidden', timeout: 30_000 }).catch(() => undefined);
  }

  /** Wait up to 1 min for participant rows; reload at most twice when the grid never paints. */
  private async ensureParticipantGridVisibleWithReload() {
    for (let reload = 0; reload <= MAX_PARTICIPANT_GRID_RELOADS; reload++) {
      const outcome = await this.waitForParticipantGridOutcome(PARTICIPANT_ROWS_WAIT_MS);
      if (outcome === 'rows') {
        return;
      }
      if (outcome === 'empty') {
        return;
      }

      if (reload < MAX_PARTICIPANT_GRID_RELOADS) {
        console.log(
          `[Participants] grid not visible after ${PARTICIPANT_ROWS_WAIT_MS / 1000}s — reload ${reload + 1}/${MAX_PARTICIPANT_GRID_RELOADS}`,
        );
        await this.page.reload({ waitUntil: 'domcontentloaded' });
        await pause(2_000);
        await this.expectChooseParticipantsStepReady();
      }
    }
  }

  /** @returns `rows` when the table has content, `empty` when explicitly no attendees, `timeout` otherwise */
  private async waitForParticipantGridOutcome(timeoutMs: number): Promise<'rows' | 'empty' | 'timeout'> {
    let outcome: 'rows' | 'empty' | 'timeout' = 'timeout';
    try {
      await expect
        .poll(
          async () => {
            if (
              await this.page
                .getByRole('heading', { name: 'No attendees found' })
                .isVisible()
                .catch(() => false)
            ) {
              outcome = 'empty';
              return true;
            }
            if (await this.participantRowsVisible(this.peopleTable())) {
              outcome = 'rows';
              return true;
            }
            outcome = 'timeout';
            return false;
          },
          {
            timeout: timeoutMs,
            intervals: [500, 1_000, 2_000],
            message: 'Waiting for participant rows to appear on Choose Participants',
          },
        )
        .toBe(true);
    } catch {
      // Timed out — return last poll outcome (`rows`, `empty`, or `timeout`).
    }
    return outcome;
  }

  private async participantRowsVisible(table: Locator): Promise<boolean> {
    if ((await this.enabledParticipantRowCount(table)) > 0) {
      return true;
    }

    const rows = this.participantRows(table);
    const count = await rows.count();
    for (let i = 0; i < count; i++) {
      const row = rows.nth(i);
      if (!(await row.isVisible().catch(() => false))) continue;
      const text = (await row.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
      if (text.length > 8 && !/^loading/i.test(text)) {
        return true;
      }
    }

    const linkCount = await table.getByRole('link').count();
    return linkCount > 0;
  }

  private async selectFirstEnabledRow(): Promise<SelectedParticipant> {
    await expect
      .poll(async () => this.enabledParticipantRowCount(this.peopleTable()), {
        timeout: PARTICIPANT_ROWS_WAIT_MS,
        message: 'Waiting for at least one enabled participant checkbox',
      })
      .toBeGreaterThan(0);

    await waitForAppIdle(this.page, 1_500, 30_000);

    const rows = this.participantRows(this.peopleTable());
    const rowCount = await rows.count();

    for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) {
      const row = rows.nth(rowIndex);

      if (!(await this.rowCheckboxEnabled(row))) {
        console.log(`[Participants] row ${rowIndex + 1} skipped — no enabled checkbox (likely already registered)`);
        continue;
      }

      const identity = await this.rowIdentity(row, '')();
      const selected = await this.tickRowAndConfirmCart(row, identity.participantMatch, rowIndex + 1, identity.displayName);
      if (selected) {
        console.log(
          `[Participants] selected row ${rowIndex + 1}: ${identity.participantMatch}` +
            (identity.displayName ? ` (${identity.displayName})` : ''),
        );
        return selected;
      }
    }

    throw new Error(
      'No enabled participant checkbox found. All listed participants may already be registered for this event.',
    );
  }

  private async tickRowAndConfirmCart(
    row: Locator,
    participantMatch: string,
    rowIndex: number,
    displayName?: string,
  ): Promise<SelectedParticipant | null> {
    const selectedBar = this.page.getByRole('button', { name: selectedParticipantsBar });
    const roleCheckbox = row.getByRole('checkbox').first();
    const inputCheckbox = row.locator('input[type="checkbox"]').first();
    const checkbox = (await inputCheckbox.count()) ? inputCheckbox : roleCheckbox;

    for (let attempt = 1; attempt <= 3; attempt++) {
      await waitForAppIdle(this.page, 1_000, 15_000);
      await row.locator('td').first().click({ force: true }).catch(() => undefined);
      await pause(300);
      await checkbox.check({ force: true, timeout: 10_000 }).catch(async () => {
        await roleCheckbox.evaluate((el: HTMLElement) => el.click()).catch(() => undefined);
      });

      const checked = await (await inputCheckbox.count())
        ? inputCheckbox.isChecked().catch(() => false)
        : roleCheckbox.isChecked().catch(() => false);
      if (!checked) {
        await pause(500);
        continue;
      }

      try {
        await expectParticipantsSelectedOnWizard(this.page);
        const name = displayName ?? (await this.rowDisplayName(row));
        return { participantMatch, rowIndex, displayName: name };
      } catch {
        if (await selectedBar.isVisible({ timeout: 1_500 }).catch(() => false)) {
          return { participantMatch, rowIndex, displayName: displayName ?? (await this.rowDisplayName(row)) };
        }
      }
    }

    if (await selectedBar.isVisible({ timeout: 2_000 }).catch(() => false)) {
      return { participantMatch, rowIndex, displayName: displayName ?? (await this.rowDisplayName(row)) };
    }
    return null;
  }
}