import type { Page } from '@playwright/test';
import { EventRegistrationPage } from '../event-registration.page';
import { FirstAvailableParticipantSelector } from '../Abstract/first-available-participant.selector';
import type {
  IRegistrationWizardFlow,
  RegistrationWizardOptions,
} from '../Abstract/contracts/registration-setup.contracts';
import { RegistrationWizardDriver } from './registration-wizard-driver';

/**
 * Annual Convention (and similar): skip already-registered participants; pick first enabled checkbox.
 */
export class AnnualConventionRegistrationWizardFlow implements IRegistrationWizardFlow {
  readonly flowId = 'annual-convention-first-available-participant';

  constructor(private readonly page: Page) {}

  isApplicable(eventName: string): boolean {
    return /Annual Convention/i.test(eventName);
  }

  async completeRegistration(options: RegistrationWizardOptions): Promise<string> {
    const opener = new EventRegistrationPage(this.page);
    await opener.openRegisterFromEventDetail();

    const driver = new RegistrationWizardDriver(this.page);
    return driver.run({
      participantMatch: options.participantMatch,
      financeOrgName: options.financeOrgName,
      chooseParticipants: () =>
        new FirstAvailableParticipantSelector(this.page).selectOnChooseParticipantsStep(options.participantMatch),
    });
  }
}