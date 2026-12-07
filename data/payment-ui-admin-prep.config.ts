export type PaymentUiAdminPrepOptions = {
  eventId: string;
  eventGeneralPath?: string;
  /** Visibility label shown on General tab (opens audience picker). */
  visibilityAudienceLabel: string;
  /** Expected value after publish (substring match). */
  visibilityConfirmedPattern: RegExp;
  roleName: string;
  payInvoicesPermissionLabel: string;
  /** Skip General-tab visibility when creation flow already set Everyone. */
  skipEventVisibility?: boolean;
};

export function paymentUiAdminPrepOptionsFromEnv(eventId: string): PaymentUiAdminPrepOptions {
  const visibilityAudienceLabel = process.env.PAYMENT_UI_EVENT_VISIBILITY_LABEL?.trim() || 'Everyone';
  const visibilityConfirmed = process.env.PAYMENT_UI_EVENT_VISIBILITY_CONFIRMED?.trim() || 'Everyone';
  const roleName = process.env.PAYMENT_UI_ROLE_NAME?.trim() || 'Board Secretary';

  return {
    eventId,
    visibilityAudienceLabel,
    visibilityConfirmedPattern: new RegExp(visibilityConfirmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'),
    roleName,
    payInvoicesPermissionLabel:
      process.env.PAYMENT_UI_PAY_INVOICES_PERMISSION?.trim() || 'Pay my Invoices',
  };
}

export function isPaymentUiAdminPrepEnabled(): boolean {
  const raw = process.env.PAYMENT_UI_ADMIN_PREP?.trim().toLowerCase();
  if (raw === '0' || raw === 'false' || raw === 'no') return false;
  return true;
}