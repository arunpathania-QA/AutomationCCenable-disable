import { RegistrationDetailPage, type RegistrationIdentity } from '../registration-detail.page';
import type { Page } from '@playwright/test';

/** Reads Group ID, Registration ID, UUID from registration detail (uses legacy page object, new wrapper). */
export class RegistrationDetailIdentityReader {
  private readonly detail: RegistrationDetailPage;

  constructor(private readonly page: Page) {
    this.detail = new RegistrationDetailPage(page);
  }

  async readAfterComplete(): Promise<RegistrationIdentity> {
    return this.detail.readIdentity();
  }
}