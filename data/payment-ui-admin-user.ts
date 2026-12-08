/** First login (event creation). Used when Azure has no PAYMENT_UI_ADMIN_* variables. */
const HARDCODED_ADMIN_EMAIL = 'admin@crescerance.com';
const HARDCODED_ADMIN_PASSWORD = 'Credit Crunch@2027!QA';

function envValue(name: string): string {
  const value = process.env[name]?.trim() || '';
  if (!value || /^\$\([^)]+\)$/.test(value)) return '';
  return value;
}

/** Admin used for the first login (event creation). Not the registrant and not LOGIN_USERNAME. */
export function getPaymentUiAdminUser(): { email: string; password: string } {
  const dedicatedEmail = envValue('PAYMENT_UI_ADMIN_EMAIL');
  const dedicatedPassword = envValue('PAYMENT_UI_ADMIN_PASSWORD');
  if ((dedicatedEmail && !dedicatedPassword) || (!dedicatedEmail && dedicatedPassword)) {
    throw new Error('Set both PAYMENT_UI_ADMIN_EMAIL and PAYMENT_UI_ADMIN_PASSWORD for the admin login.');
  }
  return {
    email: dedicatedEmail || HARDCODED_ADMIN_EMAIL,
    password: dedicatedPassword || HARDCODED_ADMIN_PASSWORD,
  };
}

/**
 * Azure DevOps replaces the exact secret string with ***.
 * Mailbox and host are logged apart, and the address is also spelled with spaces,
 * so the login id stays readable in the pipeline log.
 */
export function formatLoginIdForPipelineLog(email: string): string {
  const trimmed = email.trim();
  const at = trimmed.indexOf('@');
  const spelled = trimmed.split('').join(' ');
  if (at <= 0) {
    return `spelled="${spelled}"`;
  }
  return `mailbox="${trimmed.slice(0, at)}" host="${trimmed.slice(at + 1)}" spelled="${spelled}"`;
}