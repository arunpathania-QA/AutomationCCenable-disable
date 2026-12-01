import type { Page } from '@playwright/test';
import type { IRegistrationWizardFlow } from '../Abstract/contracts/registration-setup.contracts';
import { AnnualConventionRegistrationWizardFlow } from './annual-convention-registration.wizard';
import { MembershipAaaaRegistrationWizardFlow } from './membership-aaaa-registration.wizard';
import { StubRegistrationWizardFlow } from './registration-wizard-flow.stub';

export class RegistrationWizardFlowResolver {
  constructor(private readonly page: Page) {}

  resolve(eventName: string): IRegistrationWizardFlow {
    const candidates: IRegistrationWizardFlow[] = [
      new AnnualConventionRegistrationWizardFlow(this.page),
      new MembershipAaaaRegistrationWizardFlow(this.page),
      new StubRegistrationWizardFlow(),
    ];
    const flow = candidates.find((c) => c.isApplicable(eventName));
    if (!flow || !flow.isApplicable(eventName)) {
      throw new Error(
        `No registration wizard is registered for event "${eventName}". Add a new IRegistrationWizardFlow implementation.`,
      );
    }
    return flow;
  }
}