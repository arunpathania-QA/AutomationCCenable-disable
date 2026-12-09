import type { Page } from '@playwright/test';
import { PRECREATED_EVENTS } from '../../data/precreated-events.config';
import { FirstAvailableParticipantSelector } from '../Abstract/first-available-participant.selector';
import { EventRegistrationPage } from '../event-registration.page';
import type {
  IRegistrationWizardFlow,
  RegistrationWizardOptions,
} from '../Abstract/contracts/registration-setup.contracts';
import { RegistrationWizardDriver } from './registration-wizard-driver';

/**
 * AAAA Membership–style events on an existing record.
 * Catalog pre-created events use RegistrationWizardDriver; other membership events use the legacy adapter.
 */
export class MembershipAaaaRegistrationWizardFlow implements IRegistrationWizardFlow {
  readonly flowId = 'membership-aaaa-via-legacy-wizard-adapter';

  constructor(private readonly page: Page) {}

  isApplicable(eventName: string): boolean {
    if (/Annual Convention/i.test(eventName)) {
      return false;
    }
    if (Object.values(PRECREATED_EVENTS).some((entry) => eventName === entry.eventName)) {
      return true;
    }
    if (/^Test event decouple /i.test(eventName)) return true;
    return /AAAA Membership|Policy Pipeline|Orientations/i.test(eventName);
  }

  usesDriverForEvent(eventName?: string): boolean {
    if (!eventName) return false;
    if (/^Test event decouple /i.test(eventName)) return true;
    return Object.values(PRECREATED_EVENTS).some((entry) => entry.eventName === eventName);
  }

  async completeRegistration(options: RegistrationWizardOptions): Promise<string> {
    if (this.usesDriverForEvent(options.eventName)) {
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

    const wizard = new EventRegistrationPage(this.page);
    return wizard.completeRegistration({
      participantMatch: options.participantMatch,
      financeOrgName: options.financeOrgName,
      eventName: options.eventName,
      eventUrl: options.eventUrl,
      sessionName: options.sessionName,
      className: options.className,
    });
  }
}