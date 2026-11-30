/** My Registrations area (member list + registration detail payment). */
export interface IMyRegistrationsGrid {
  rowByGroupId(groupId: string): Promise<import('@playwright/test').Locator>;
  clickPayNowInRow(row: import('@playwright/test').Locator): Promise<void>;
  openRegistrationDetailByGroupId(groupId: string): Promise<void>;
}

/** My Transactions + invoice detail. */
export interface IMyTransactionsGrid {
  rowBySearchId(searchId: string): Promise<import('@playwright/test').Locator>;
  clickPayInvoiceForRow(row: import('@playwright/test').Locator): Promise<void>;
}