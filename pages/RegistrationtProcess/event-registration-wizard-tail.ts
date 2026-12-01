import { BasePage } from '../Abstract/base-page';
import { RegistrationWizardDriver } from './registration-wizard-driver';

/** @deprecated Prefer RegistrationWizardDriver — kept for callers that start after Choose Participants. */
export class EventRegistrationWizardTail extends BasePage {
  async runFromConfirmUser(options: { participantMatch: string; financeOrgName?: string }): Promise<string> {
    return new RegistrationWizardDriver(this.page).run({
      participantMatch: options.participantMatch,
      financeOrgName: options.financeOrgName,
    });
  }
}