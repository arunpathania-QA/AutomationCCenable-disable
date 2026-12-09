/** When true, Payment UI creates a fresh event in admin setup instead of using catalog PRECREATED_EVENT_* */
export function isPaymentUiCreateEventMode(): boolean {
  const raw = process.env.PAYMENT_UI_CREATE_EVENT?.trim().toLowerCase();
  if (raw === '0' || raw === 'false' || raw === 'no') return false;
  if (raw === '1' || raw === 'true' || raw === 'yes') return true;
  return true;
}