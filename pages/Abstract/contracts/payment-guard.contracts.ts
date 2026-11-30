import type { Page } from '@playwright/test';

/**
 * Future: ensure payment endpoints are only invoked from allowed registration/payment pages,
 * not from unrelated navigation during setup or other flows.
 */
export interface IPaymentInvocationGuard {
  attach(page: Page): void;
  assertNoUnauthorizedPaymentCalls(): void;
}