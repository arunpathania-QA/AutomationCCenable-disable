import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import type { RegistrationIdentity } from '../pages/registration-detail.page';
import { currentTestEnvironment } from './payment-ui-environment';

const AUTH_DIR = path.resolve(__dirname, '..', 'playwright', '.auth');

export function paymentUiHandoffPath(env = currentTestEnvironment()): string {
  return path.join(AUTH_DIR, `payment-ui-registration-handoff-${env}.json`);
}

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
  const filePath = paymentUiHandoffPath();
  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2));
  return payload;
}

export function readPaymentUiRegistrationHandoff(): PaymentUiRegistrationHandoff {
  const filePath = paymentUiHandoffPath();
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `No Payment UI handoff at ${filePath}. Run the Payment UI registration test (TC-PAY-UI-REG-001) first.`,
    );
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as PaymentUiRegistrationHandoff;
}

export function requireInvoiceSearchId(handoff: PaymentUiRegistrationHandoff): string {
  const fromHandoff = handoff.invoiceSearchId?.trim();
  if (fromHandoff) return fromHandoff;
  const fromEnv = process.env.PAYMENT_UI_INVOICE_SEARCH_ID?.trim();
  if (fromEnv) return fromEnv;
  throw new Error(
    'invoiceSearchId missing from handoff. Re-run TC-PAY-UI-REG-001 or set PAYMENT_UI_INVOICE_SEARCH_ID.',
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