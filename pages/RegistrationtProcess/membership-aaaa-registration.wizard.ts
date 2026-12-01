import type { Page } from '@playwright/test';
import { PRECREATED_EVENTS } from '../../data/precreated-events.config';
import { EventRegistrationPage } from '../event-registration.page';
import type {
  IRegistrationWizardFlow,
  RegistrationWizardOptions,
} from '../Abstract/contracts/registration-setup.contracts';

/**
 * AAAA Membership–style events on an existing record.
 * Uses the legacy wizard adapter until a slimmer membership-only step path exists.
 */
export class MembershipAaaaRegistrationWizardFlow implements IRegistrationWizardFlow {
  readonly flowId = 'membership-aaaa-via-legacy-wizard-adapter';

  constructor(private readonly page: Page) {}

  isApplicable(eventName: string): boolean {
    if (/Annual Convention/i.test(eventName)) {
      return false;
    }
    if (eventName === PRECREATED_EVENTS.membership_2026_27.eventName) {
      return true;
    }
    return /AAAA Membership/i.test(eventName);
  }

  async completeRegistration(options: RegistrationWizardOptions): Promise<string> {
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