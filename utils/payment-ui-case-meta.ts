import { PAYMENT_UI_VALIDATION_CASES, type PaymentValidationCase } from '../data/payment-ui-validation.cases';
import { annotateCase } from './report-meta';

export function findPaymentUiValidationCase(id: string): PaymentValidationCase {
  const found = PAYMENT_UI_VALIDATION_CASES.find((item) => item.id === id);
  if (!found) {
    throw new Error(`Unknown Payment UI validation case id "${id}".`);
  }
  return found;
}

/** QA report metadata aligned with data/payment-ui-validation.cases.ts */
export function annotatePaymentUiValidationCase(id: string): void {
  const meta = findPaymentUiValidationCase(id);
  const toggles = meta.toggles.map((t) => `${t.label}=${t.value}`).join(', ');
  annotateCase({
    id: meta.id,
    title: meta.title,
    module: `Payment UI / ${meta.area}`,
    preconditions: `Prior registration complete (TC-PAY-UI-REG-001). Persona: ${meta.persona}. Toggles: ${toggles}.`,
    expected:
      meta.expected === 'PASS'
        ? meta.notes
        : `Expected behavior does not pass toggles: ${meta.notes}`,
    testData: { area: meta.area, expectedMatrix: meta.expected },
  });
}