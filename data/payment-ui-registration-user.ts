const DEFAULT_EMAIL = 'jnenglett@yopmail.com';

/** Credentials for Payment UI registration tests (registrant signs in and completes the wizard). */
export function getPaymentUiRegistrationUser() {
  const email =
    process.env.PAYMENT_UI_REGISTRATION_EMAIL?.trim() ||
    process.env.REGISTRATION_USER_EMAIL?.trim() ||
    DEFAULT_EMAIL;

  const password =
    process.env.PAYMENT_UI_REGISTRATION_PASSWORD?.trim() ||
    process.env.REGISTRATION_USER_PASSWORD?.trim() ||
    '';

  if (!password) {
    throw new Error(
      'Set PAYMENT_UI_REGISTRATION_PASSWORD or REGISTRATION_USER_PASSWORD for the registrant account.',
    );
  }

  const participantMatch =
    process.env.PAYMENT_UI_PARTICIPANT_MATCH?.trim() ||
    process.env.PARTICIPANT_MATCH?.trim() ||
    email;

  return { email, password, participantMatch };
}

export function getPaymentUiFinanceOrgName(): string {
  return (
    process.env.PAYMENT_UI_FINANCE_ORG_NAME?.trim() ||
    process.env.FINANCE_ORG_NAME?.trim() ||
    'ServiceBus Organization'
  );
}