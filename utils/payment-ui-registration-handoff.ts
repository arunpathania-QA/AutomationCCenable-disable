import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import type { RegistrationIdentity } from '../pages/registration-detail.page';

const AUTH_DIR = path.resolve(__dirname, '..', 'playwright', '.auth');
export const PAYMENT_UI_HANDOFF_PATH = path.join(AUTH_DIR, 'payment-ui-registration-handoff.json');

export type PaymentUiRegistrationHandoff = RegistrationIdentity & {
  eventName: string;
  eventId: string;
  participantMatch: string;
  selectedParticipantRow?: number;
  /** Digits only, e.g. 10004795 */
  invoiceNumber?: string;
  /** My Transactions Search ID, e.g. Inv 10004795 */
  invoiceSearchId?: string;
  origin: string;
  registrationUrl: string;
  savedAt: string;
};

export function savePaymentUiRegistrationHandoff(
  payload: PaymentUiRegistrationHandoff,
): PaymentUiRegistrationHandoff {
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  fs.writeFileSync(PAYMENT_UI_HANDOFF_PATH, JSON.stringify(payload, null, 2));
  return payload;
}

export function readPaymentUiRegistrationHandoff(): PaymentUiRegistrationHandoff {
  if (!fs.existsSync(PAYMENT_UI_HANDOFF_PATH)) {
    throw new Error(
      `No Payment UI handoff at ${PAYMENT_UI_HANDOFF_PATH}. Run tests/PaymentUiTest/payment-ui-preview8.spec.ts first.`,
    );
  }
  return JSON.parse(fs.readFileSync(PAYMENT_UI_HANDOFF_PATH, 'utf8')) as PaymentUiRegistrationHandoff;
}

export function requireInvoiceSearchId(handoff: PaymentUiRegistrationHandoff): string {
  const fromHandoff = handoff.invoiceSearchId?.trim();
  if (fromHandoff) return fromHandoff;
  const fromEnv = process.env.PAYMENT_UI_INVOICE_SEARCH_ID?.trim();
  if (fromEnv) return fromEnv;
  throw new Error(
    'invoiceSearchId missing from handoff. Re-run payment-ui-preview8.spec.ts or set PAYMENT_UI_INVOICE_SEARCH_ID.',
  );
}

export async function buildPaymentUiHandoffFromPage(
  page: Page,
  identity: RegistrationIdentity,
  details: Pick<PaymentUiRegistrationHandoff, 'eventName' | 'eventId' | 'participantMatch' | 'selectedParticipantRow'>,
): Promise<PaymentUiRegistrationHandoff> {
  return {
    ...identity,
    ...details,
    origin: new URL(page.url()).origin,
    registrationUrl: page.url(),
    savedAt: new Date().toISOString(),
  };
}