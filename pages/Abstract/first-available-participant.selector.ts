import { expect } from '@playwright/test';
import { BasePage } from './base-page';
import type {
  IParticipantSelectionStrategy,
  SelectedParticipant,
} from './contracts/participant-selection.contracts';
import { pause } from '../../utils/pause';
import { expectParticipantsSelectedOnWizard } from '../RegistrationtProcess/wizard-navigation.helper';

const selectedParticipantsBar = /View Selected Participant\(s\):\s*[1-9]/i;

/**
 * Choose Participants: pick the first row whose checkbox is enabled (skip already-registered / disabled).
 * Waits for the people grid to finish loading (same signals as legacy event-registration.page).
 */
export class FirstAvailableParticipantSelector extends BasePage implements IParticipantSelectionStrategy {
  private peopleTable() {
    return this.page.locator('table').first();
  }

  async selectOnChooseParticipantsStep(): Promise<SelectedParticipant> {
    await expect(this.page.getByRole('heading', { name: /Step \d+ - Choose Participants/i })).toBeVisible({
      timeout: 45_000,
    });

    const nameSearch = this.page.getByRole('textbox', { name: 'Search All People' });
    await expect(nameSearch).toBeVisible({ timeout: 45_000 });

    await this.page
      .getByText('Loading...', { exact: true })
      .waitFor({ state: 'hidden', timeout: 60_000 })
      .catch(() => undefined);
    await this.page.locator('.loader').first().waitFor({ state: 'hidden', timeout: 30_000 }).catch(() => undefined);

    const emailSearch = this.page.getByRole('textbox', { name: 'Search Email' });
    await nameSearch.fill('');
    if (await emailSearch.isVisible().catch(() => false)) {
      await emailSearch.fill('');
    }
    await nameSearch.press('Enter').catch(() => undefined);
    await pause(800);

    const table = this.peopleTable();
    await expect
      .poll(
        async () => {
          const links = await table.getByRole('link').count();
          const enabled = await table.locator('input[type="checkbox"]:not([disabled])').count();
          const rows = await table.locator('tbody tr').count();
          const empty = await this.page
            .getByRole('heading', { name: 'No attendees found' })
            .isVisible()
            .catch(() => false);
          return links > 0 || enabled > 0 || empty;
        },
        { timeout: 45_000, message: 'Waiting for participant list to load (links or checkboxes)' },
      )
      .toBe(true);

    await expect
      .poll(async () => table.locator('input[type="checkbox"]:not([disabled])').count(), {
        timeout: 45_000,
        message: 'Waiting for at least one enabled participant checkbox',
      })
      .toBeGreaterThan(0);

    const rows = table.locator('tbody tr');
    const rowCount = await rows.count();

    for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) {
      const row = rows.nth(rowIndex);
      const enabledCheckbox = row.locator('input[type="checkbox"]:not([disabled])').first();

      if (!(await enabledCheckbox.count())) {
        console.log(`[Participants] row ${rowIndex + 1} skipped — no enabled checkbox (likely already registered)`);
        continue;
      }

      const rowText = (await row.innerText()).trim();
      const email = rowText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0];
      const participantMatch = email ?? rowText.split(/\s+/).slice(0, 3).join(' ');

      const selectedBar = this.page.getByRole('button', { name: selectedParticipantsBar });

      // Styled grid: click the first cell (legacy event-registration.page pattern).
      await row.locator('td').first().click({ force: true });
      await pause(400);

      const roleCheckbox = row.getByRole('checkbox').first();
      const landed = await selectedBar.isVisible({ timeout: 2_000 }).catch(() => false);
      if (!landed) {
        if (await roleCheckbox.count()) {
          await roleCheckbox.evaluate((el: HTMLElement) => el.click());
        } else {
          await enabledCheckbox.evaluate((el: HTMLElement) => (el as HTMLInputElement).click());
        }
        await pause(400);
      }
      if (!(await selectedBar.isVisible({ timeout: 2_000 }).catch(() => false))) {
        await enabledCheckbox.check({ force: true }).catch(() => undefined);
      }

      try {
        await expectParticipantsSelectedOnWizard(this.page);
        console.log(`[Participants] selected row ${rowIndex + 1}: ${participantMatch}`);
        return { participantMatch, rowIndex: rowIndex + 1 };
      } catch {
        console.log(`[Participants] row ${rowIndex + 1} click did not update cart — trying next row`);
      }
    }

    throw new Error(
      'No enabled participant checkbox found. All listed participants may already be registered for this event.',
    );
  }
}