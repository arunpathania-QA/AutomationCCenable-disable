import { expect } from '@playwright/test';
import { BasePage } from '../Abstract/base-page';
import type { SelectedParticipant } from '../Abstract/contracts/participant-selection.contracts';
import { confirmValidationMessage, settleConfirmUser } from '../../utils/confirm-user';
import { pause } from '../../utils/pause';
import {
  clickWizardNext,
  clickWizardNextUntilStepChanges,
  expectWizardStep,
} from './wizard-navigation.helper';
import { detectCurrentWizardStep, readWizardStepPlan, type WizardStepKind } from './wizard-step-kind';
import { hasClassSelectionOnGrid, selectAndVerifySessionOrClass } from './session-class-selection.helper';

export type RegistrationWizardDriverOptions = {
  participantMatch?: string;
  /** Text expected on Confirm/Update User (defaults to participantMatch). */
  confirmPersonMatch?: string;
  financeOrgName?: string;
  /** Runs on Choose Participants when set; otherwise only Next is used. */
  chooseParticipants?: () => Promise<SelectedParticipant>;
};

/**
 * Drives the registration wizard using the stepper plan and the active step heading.
 * Skips steps that are not in the plan (e.g. no Supporting Documents on Annual Convention).
 */
export class RegistrationWizardDriver extends BasePage {
  private stepPlan: WizardStepKind[] = [];

  async run(options: RegistrationWizardDriverOptions): Promise<string> {
    const initial = await detectCurrentWizardStep(this.page);
    if (!initial) {
      throw new Error(`Wizard not on a known step. URL: ${this.page.url()}`);
    }
    this.stepPlan = await readWizardStepPlan(this.page);
    console.log(`[Wizard] step plan: ${this.stepPlan.join(' → ') || '(heading-driven)'}`);

    const maxTransitions = 24;
    for (let i = 0; i < maxTransitions; i++) {
      const step = await detectCurrentWizardStep(this.page);
      if (!step) {
        throw new Error(`Unknown wizard step at ${this.page.url()}`);
      }

      if (this.stepPlan.length && !this.stepPlan.includes(step)) {
        console.log(`[Wizard] step "${step}" not in stepper plan — still handling via heading`);
      }

      console.log(`[Wizard] on step: ${step}`);

      switch (step) {
        case 'overview':
          await clickWizardNextUntilStepChanges(this.page, 'overview', 3);
          break;

        case 'choose-participants':
          if (options.chooseParticipants) {
            const selected = await options.chooseParticipants();
            options.participantMatch = selected.participantMatch;
            options.confirmPersonMatch = selected.displayName ?? selected.participantMatch;
          } else if (!options.participantMatch) {
            throw new Error('Choose Participants requires chooseParticipants() or participantMatch.');
          }
          await clickWizardNextUntilStepChanges(this.page, 'choose-participants');
          break;

        case 'confirm-user': {
          const stillConfirm = (await detectCurrentWizardStep(this.page)) === 'confirm-user';
          if (!stillConfirm) {
            console.log('[Wizard] Confirm/Update User skipped — wizard already on a later step');
            break;
          }
          await this.advanceFromConfirmUser(options.confirmPersonMatch ?? options.participantMatch ?? '');
          break;
        }

        case 'select-sessions':
          if (this.stepPlan.length > 0 && !this.stepPlan.includes('select-sessions')) {
            throw new Error('On Select Sessions but step is not in the stepper plan — check step detection.');
          }
          await selectAndVerifySessionOrClass(this.page, 'session');
          await this.clickNextFromStep();
          await this.waitForStepChange('select-sessions');
          break;

        case 'select-classes':
          if (this.stepPlan.length > 0 && !this.stepPlan.includes('select-classes')) {
            throw new Error('On Select Classes but step is not in the stepper plan — check step detection.');
          }
          await selectAndVerifySessionOrClass(this.page, 'class');
          await expect
            .poll(
              async () => {
                const gridOk = await hasClassSelectionOnGrid(this.page);
                const blocked = await this.page
                  .getByText(/select one class per registrant/i)
                  .isVisible()
                  .catch(() => false);
                return gridOk && !blocked;
              },
              { timeout: 30_000, message: 'Waiting for at least one class row to be selected' },
            )
            .toBe(true);
          await this.clickNextFromStep();
          await clickWizardNextUntilStepChanges(this.page, 'select-classes', 5);
          break;

        case 'supporting-documents':
          if (this.stepPlan.length > 0 && !this.stepPlan.includes('supporting-documents')) {
            throw new Error('On Supporting Documents but step is not in the stepper plan — check step detection.');
          }
          await pause(500);
          await this.clickNextFromStep();
          await this.waitForStepChange('supporting-documents');
          break;

        case 'submit-registration':
          return this.finishSubmitRegistration(options.financeOrgName);

        default:
          throw new Error(`Unhandled wizard step: ${step}`);
      }
    }

    throw new Error('Wizard exceeded maximum step transitions.');
  }

  private async advanceFromConfirmUser(participantMatch: string) {
    const afterConfirmHeading = /Step \d+ - (Select Sessions|(?:Select )?Classes|Supporting Documents|Submit Registration)/i;

    if (await this.page.getByRole('heading', { name: afterConfirmHeading }).first().isVisible().catch(() => false)) {
      console.log('[Wizard] Confirm/Update User — content already on a later step (fast navigation)');
      return;
    }

    await expect
      .poll(
        async () => {
          const current = await detectCurrentWizardStep(this.page);
          if (
            current === 'select-sessions' ||
            current === 'select-classes' ||
            current === 'supporting-documents' ||
            current === 'submit-registration'
          ) {
            return 'past-confirm';
          }
          const confirmHeading = await this.page
            .getByRole('heading', { name: /Step \d+ - Confirm\/Update User/i })
            .first()
            .isVisible()
            .catch(() => false);
          const contactPanel = await this.page
            .getByText(/Contact Details|Basic Information|User Information/i)
            .first()
            .isVisible()
            .catch(() => false);
          if (confirmHeading || contactPanel) return 'confirm-ready';
          return current === 'confirm-user' ? 'confirm-step-detected' : null;
        },
        { timeout: 45_000, intervals: [300, 500, 1_000] },
      )
      .not.toBeNull();

    const currentAfterWait = await detectCurrentWizardStep(this.page);
    if (
      currentAfterWait === 'select-sessions' ||
      currentAfterWait === 'select-classes' ||
      currentAfterWait === 'supporting-documents' ||
      currentAfterWait === 'submit-registration'
    ) {
      console.log(`[Wizard] Confirm/Update User skipped — wizard on ${currentAfterWait}`);
      return;
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      const stillOnLater = await this.page
        .getByRole('heading', { name: afterConfirmHeading })
        .first()
        .isVisible()
        .catch(() => false);
      if (stillOnLater) return;

      await settleConfirmUser(this.page, participantMatch);
      await clickWizardNext(this.page);

      const leftConfirm = await expect
        .poll(async () => {
          const current = await detectCurrentWizardStep(this.page);
          return current !== null && current !== 'confirm-user';
        }, { timeout: 45_000 })
        .toBe(true)
        .then(() => true)
        .catch(() => false);

      if (leftConfirm) return;

      if (await this.page.getByRole('heading', { name: afterConfirmHeading }).first().isVisible().catch(() => false)) {
        return;
      }

      if (!/\/pages\/home/i.test(this.page.url())) continue;
      await this.page.goBack({ waitUntil: 'domcontentloaded' });
      await pause(1_500);
      if (attempt === 2) {
        const validation = await confirmValidationMessage(this.page);
        throw new Error(`Confirm/Update User failed. Validation: ${validation}`);
      }
    }
  }

  private async clickNextFromStep() {
    await pause(400);
    await this.page.getByRole('button', { name: /^Next$/ }).first().click({ force: true }).catch(async () => {
      await clickWizardNext(this.page, true);
    });
  }

  private async waitForStepChange(from: WizardStepKind) {
    await expect
      .poll(async () => detectCurrentWizardStep(this.page), {
        timeout: 60_000,
        message: `Waiting to leave wizard step "${from}"`,
      })
      .not.toEqual(from);
  }

  private async finishSubmitRegistration(financeOrgName?: string): Promise<string> {
    await expectWizardStep(this.page, /Step \d+ - Submit Registration/i);

    const financeSearch = this.page.getByRole('textbox', { name: 'Search people or organizations' });
    const needsOrganization = await financeSearch
      .waitFor({ state: 'visible', timeout: 8_000 })
      .then(() => true)
      .catch(() => false);
    if (needsOrganization) {
      await this.selectFinanceOrganization(financeOrgName || 'ServiceBus Organization');
    }
    await this.ensureBillingContactSelected();
    await this.dismissOpenOverlays();
    await this.acceptCertificationAgreement();

    const registerSubmit = this.page.getByRole('button', { name: 'Register' }).last();
    await expect(registerSubmit).toBeEnabled({ timeout: 45_000 });

    const submitting = this.page.getByText(/Submitting your Registration/i);
    await registerSubmit.click({ force: true });
    await submitting.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => undefined);
    await submitting.waitFor({ state: 'hidden', timeout: 180_000 }).catch(() => undefined);
    await expect(this.page).toHaveURL(/\/pages\/events\/registration-detail\//i, { timeout: 180_000 });
    await expect(this.page.getByText('Registration Status: Complete')).toBeVisible({ timeout: 45_000 });
    return this.page.url();
  }

  private async selectFinanceOrganization(orgName: string) {
    const search = this.page.getByRole('textbox', { name: 'Search people or organizations' });
    await expect(search).toBeVisible({ timeout: 15_000 });
    await search.scrollIntoViewIfNeeded();
    await pause(800);

    const orgTab = this.page.getByText(/Organizations\s*\(\s*\d+\s*Records?\s*\)/i).first();
    let resultsVisible = false;
    for (let attempt = 1; attempt <= 3; attempt++) {
      await search.click();
      await pause(300);
      await search.fill('');
      await pause(500);
      await search.pressSequentially(orgName, { delay: 90 });
      await pause(2_000);
      resultsVisible = await orgTab.isVisible().catch(() => false);
      if (resultsVisible) break;
      console.log(`[Finance] organization results not visible, retry ${attempt}`);
      await pause(1_000);
    }

    await expect(orgTab).toBeVisible({ timeout: 20_000 });
    await orgTab.click();
    await pause(1_000);

    const escaped = orgName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const orgLink = this.page.locator('a').filter({ hasText: new RegExp(escaped, 'i') }).first();
    await expect(orgLink).toBeVisible({ timeout: 20_000 });
    await orgLink.click();
    await pause(1_000);

    await expect(
      this.page.getByText('Finance contact details will display after a person or organization is selected.'),
    ).toBeHidden({ timeout: 20_000 });
  }

  private async dismissOpenOverlays() {
    const filterOpen = this.page.getByPlaceholder(/Type to Filter/i);
    if (await filterOpen.isVisible().catch(() => false)) {
      await this.page.keyboard.press('Escape');
      await pause(300);
    }
    await this.page.keyboard.press('Escape').catch(() => undefined);
    await pause(200);
  }

  private async acceptCertificationAgreement() {
    await this.page.getByRole('button', { name: 'Register' }).last().scrollIntoViewIfNeeded().catch(() => undefined);
    const certifyText = this.page.getByText(/By clicking Register,\s*I/i);
    if (!(await certifyText.isVisible({ timeout: 8_000 }).catch(() => false))) {
      return;
    }

    const host = certifyText.locator('xpath=ancestor::*[.//input[@type="checkbox"]][1]');
    const agree = host.locator('input[type="checkbox"]').first();
    if (await agree.isChecked().catch(() => false)) {
      return;
    }

    await host.click({ force: true });
    await pause(400);
    if (!(await agree.isChecked().catch(() => false))) {
      await agree.evaluate((el: HTMLInputElement) => el.click());
      await pause(400);
    }
    await expect.poll(async () => agree.isChecked().catch(() => false), { timeout: 8_000 }).toBeTruthy();
  }

  private async ensureBillingContactSelected() {
    const billingLabel = this.page.getByText('Billing Contact:', { exact: true }).first();
    if (!(await billingLabel.isVisible({ timeout: 3_000 }).catch(() => false))) {
      return;
    }

    const filter = this.page.getByPlaceholder(/Type to Filter/i);
    const selectTrigger = this.page
      .locator('sd-multi-select-dropdown a, a.form-control')
      .filter({ hasText: /^\s*Select\s*$/ })
      .first();
    if (!(await filter.isVisible().catch(() => false))) {
      if (await selectTrigger.isVisible().catch(() => false)) {
        await selectTrigger.click({ force: true });
      } else {
        const trigger = billingLabel.locator('xpath=following::*[1]');
        await trigger.click({ force: true }).catch(async () => {
          await billingLabel.click({ force: true });
        });
      }
      await pause(500);
    }

    if (await filter.isVisible().catch(() => false)) {
      await filter.fill('Aaman');
      await pause(600);
    }

    const personRow = this.page
      .locator('li, tr, .dropdown-item, .cdk-overlay-pane div')
      .filter({ hasText: /Aaman/i })
      .filter({ has: this.page.locator('input[type="checkbox"]') })
      .first();
    const anyRow = this.page
      .locator('.cdk-overlay-pane, .dropdown-menu')
      .locator('li, tr, .dropdown-item, div')
      .filter({ has: this.page.locator('input[type="checkbox"]:not([disabled])') })
      .first();
    const row = (await personRow.isVisible({ timeout: 5_000 }).catch(() => false)) ? personRow : anyRow;
    if (await row.isVisible({ timeout: 5_000 }).catch(() => false)) {
      const box = row.locator('input[type="checkbox"]').first();
      if (!(await box.isChecked().catch(() => false))) {
        await box.check({ force: true }).catch(async () => row.click({ force: true }));
      }
    }

    await this.dismissOpenOverlays();
  }
}