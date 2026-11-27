import { Locator } from '@playwright/test';

/** The event that already exists in the MOL workspace. We never create events. */
export const EVENT_NAME = '2026-2027 ACSBA Membership';

/**
 * Shapes of the identifiers shown by the application, e.g. "AASB-GR-..." for a
 * Group ID and "AASB-RG-E-..." for a Registration ID. These are PATTERNS only -
 * the real values are always read from the screen during the test.
 */
export const GROUP_ID_PATTERN = /[A-Z0-9]+-GR-[A-Za-z0-9-]+/;
export const REGISTRATION_ID_PATTERN = /[A-Z0-9]+-RG-[A-Za-z0-9-]+/;
/** Invoice links in the application start with "Inv". */
export const INVOICE_LINK_PATTERN = /^\s*Inv/i;

export interface RegistrationData {
  /** Group ID read from the Event Registration Detail header. */
  groupId: string;
  /** Registration ID read from the Registrant List. */
  registrationId: string;
  /** Detail page address of the new registration (read from the browser after submit). */
  registrationDetailUrl: string;
  /** Participant that was selected dynamically. */
  participantName: string;
  /** Invoice number (for example "Inv 1000..."), read from the matching My Registrations row. */
  invoiceNumber?: string;
  /** Address of the invoice detail page, read from the browser after the invoice was opened. */
  invoiceDetailUrl?: string;
}

/** Turns "Inv 123" into a pattern that tolerates different spacing, e.g. /Inv\s*123/i. */
export function flexibleTextPattern(text: string): RegExp {
  const parts = text.trim().split(/\s+/).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(parts.join('\\s*'), 'i');
}

/**
 * In-memory hand-off between the four tests of ONE event (they run one after another in a
 * single worker). Every event gets its own store, so one event can never see another event's
 * registration, invoice or "already submitted" flag. Nothing is written to disk here.
 */
export class RegistrationStore {
  private data?: RegistrationData;
  /** Set as soon as Register is clicked, so we never submit a second time for this event. */
  submitted = false;
  /** Search features the application does not offer (shown in the HTML report). */
  readonly limitations: string[] = [];

  set(data: RegistrationData): void {
    this.data = data;
  }

  /** The data of this event's registration, or undefined if it has not been confirmed (yet). */
  peek(): RegistrationData | undefined {
    return this.data;
  }

  get(): RegistrationData {
    if (!this.data) {
      throw new Error(
        'No registration data is available. Test 1 (registration) must pass first - ' +
          'the later tests use the Group ID and Registration ID it captured.'
      );
    }
    return this.data;
  }

  setInvoiceNumber(invoiceNumber: string): void {
    this.get().invoiceNumber = invoiceNumber;
  }

  setInvoiceDetailUrl(invoiceDetailUrl: string): void {
    this.get().invoiceDetailUrl = invoiceDetailUrl;
  }

  /** The invoice number captured from My Registrations; fails clearly if it is missing. */
  requireInvoiceNumber(): string {
    const invoiceNumber = this.get().invoiceNumber;
    if (!invoiceNumber) {
      throw new Error(
        'No invoice number has been captured yet. The "My Registrations - Verify Registration Details" test ' +
          'reads it from the matching result row and must pass first.'
      );
    }
    return invoiceNumber;
  }

  addLimitation(text: string): void {
    this.limitations.push(text);
  }
}

/** Returns the first piece of text inside the locator that matches the pattern. */
export async function readMatch(locator: Locator, pattern: RegExp, what: string): Promise<string> {
  const text = (await locator.first().innerText()).trim();
  const match = text.match(pattern);
  if (!match) {
    throw new Error(`Could not read the ${what} from the page (the displayed text did not look like an ID).`);
  }
  return match[0];
}
