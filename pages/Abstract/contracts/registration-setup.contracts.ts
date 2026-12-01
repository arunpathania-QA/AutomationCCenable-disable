/**
 * Contracts for pre-created event registration setup.
 * Wizard step implementations will vary by event profile and plug in behind IRegistrationWizardFlow.
 */

export type OpenedPrecreatedEvent = {
  eventName: string;
  eventId: string;
  eventUrl: string;
};

export type PrecreatedEventTarget = {
  eventName: string;
  eventId: string;
  catalogKey: string;
};

export interface IPrecreatedEventResolver {
  resolve(): PrecreatedEventTarget;
}

export interface IPrecreatedEventAccess {
  openEventDetail(target: PrecreatedEventTarget): Promise<OpenedPrecreatedEvent>;
  expectReadyForRegistration(eventName: string): Promise<void>;
}

export type RegistrationWizardOptions = {
  participantMatch: string;
  eventName: string;
  eventUrl: string;
  financeOrgName?: string;
  sessionName?: string;
  className?: string;
};

/** Event-specific registration wizard (steps differ per event — implement later). */
export interface IRegistrationWizardFlow {
  readonly flowId: string;
  isApplicable(eventName: string): boolean;
  completeRegistration(options: RegistrationWizardOptions): Promise<string>;
}