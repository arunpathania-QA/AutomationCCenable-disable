import type { IRegistrationWizardFlow } from '../Abstract/contracts/registration-setup.contracts';

/**
 * Placeholder until event-specific wizard strategies exist.
 * Different events may use different steps — add concrete flows without changing this stub.
 */
export class StubRegistrationWizardFlow implements IRegistrationWizardFlow {
  readonly flowId = 'stub-pending-event-specific-steps';

  isApplicable(_eventName: string): boolean {
    return false;
  }

  async completeRegistration(): Promise<string> {
    throw new Error('No registration wizard is configured for this event profile.');
  }
}