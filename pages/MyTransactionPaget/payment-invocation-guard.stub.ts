import type { Page } from '@playwright/test';
import type { IPaymentInvocationGuard } from '../Abstract/contracts/payment-guard.contracts';

/** No-op guard until payment route allowlists and network interception are implemented. */
export class PaymentInvocationGuardStub implements IPaymentInvocationGuard {
  attach(_page: Page): void {
    // Future: page.route / request listeners scoped to payment APIs.
  }

  assertNoUnauthorizedPaymentCalls(): void {
    // Future: fail when disallowed URLs were requested during the test.
  }
}