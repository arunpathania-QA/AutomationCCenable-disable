/**
 * Payment / card-popup validation matrix (Preview 8 — current registrant from env).
 * Implementations land in tests/PaymentUiTest and pages/MyRegstrationtPages / MyTransactionPaget.
 */
export type PaymentValidationToggle = {
  /** Product flag label from test matrix (e.g. card-blocked vs event cards). */
  label: string;
  value: 'ON' | 'OFF';
};

export type PaymentValidationCase = {
  id: string;
  title: string;
  area: 'registration-details' | 'my-transactions' | 'invoice-details' | 'public-payment' | 'my-registrations';
  persona: string;
  toggles: PaymentValidationToggle[];
  expected: 'PASS' | 'FAIL';
  notes: string;
};

export const PAYMENT_UI_VALIDATION_CASES: PaymentValidationCase[] = [
  {
    id: 'PV-REG-DETAIL-NO-POPUP',
    title: 'Registration — details open, no payment popup',
    area: 'registration-details',
    persona: 'Current registrant (PAYMENT_UI_REGISTRATION_EMAIL)',
    toggles: [
      { label: 'card-blocked', value: 'OFF' },
      { label: 'event cards', value: 'ON' },
    ],
    expected: 'PASS',
    notes: 'Brewton. Step says card-blocked, header says event cards on. Confirm event, retest Preview8.',
  },
  {
    id: 'PV-REG-DETAIL-COMPLETE-PAYMENT',
    title: 'Registration Details reload — Complete Payment',
    area: 'registration-details',
    persona: 'Current registrant (PAYMENT_UI_REGISTRATION_EMAIL)',
    toggles: [
      { label: 'card-blocked', value: 'OFF' },
      { label: 'event cards', value: 'ON' },
    ],
    expected: 'PASS',
    notes: 'Complete Payment button should show when event cards on. Retest Preview8.',
  },
  {
    id: 'PV-MY-TX-PAY-INVOICE',
    title: 'My Transactions — Pay invoice',
    area: 'my-transactions',
    persona: 'Current registrant (PAYMENT_UI_REGISTRATION_EMAIL)',
    toggles: [
      { label: 'card-blocked', value: 'OFF' },
      { label: 'event cards', value: 'ON' },
    ],
    expected: 'PASS',
    notes: 'Payment opens; Proceed calls the iframe.',
  },
  {
    id: 'PV-INVOICE-PAY',
    title: 'Invoice Details — Pay Invoice',
    area: 'invoice-details',
    persona: 'Current registrant (PAYMENT_UI_REGISTRATION_EMAIL)',
    toggles: [
      { label: 'card-blocked', value: 'OFF' },
      { label: 'event cards', value: 'ON' },
    ],
    expected: 'PASS',
    notes: 'Card popup opens.',
  },
  {
    id: 'PV-PUBLIC-PAYMENT',
    title: 'Public payment page',
    area: 'public-payment',
    persona: 'Current registrant (PAYMENT_UI_REGISTRATION_EMAIL)',
    toggles: [
      { label: 'card-blocked', value: 'OFF' },
      { label: 'event cards', value: 'ON' },
    ],
    expected: 'PASS',
    notes: 'Payment iframe opens. Do not take a charge.',
  },
  {
    id: 'PV-MY-REG-PAY-NOW',
    title: 'My Registrations — Actions — Pay Now',
    area: 'my-registrations',
    persona: 'Current registrant (PAYMENT_UI_REGISTRATION_EMAIL)',
    toggles: [
      { label: 'card-blocked', value: 'OFF' },
      { label: 'event cards', value: 'ON' },
    ],
    expected: 'PASS',
    notes: 'Pay Now should show when event cards on. Retest Preview8.',
  },
];