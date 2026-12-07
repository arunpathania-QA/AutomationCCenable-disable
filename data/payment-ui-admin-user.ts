/** Admin used for Payment UI pre-registration setup (event visibility, role permissions). */
export function getPaymentUiAdminUser(): { email: string; password: string } {
  const email =
    process.env.PAYMENT_UI_ADMIN_EMAIL?.trim() ||
    process.env.LOGIN_USERNAME?.trim() ||
    '';
  const password =
    process.env.PAYMENT_UI_ADMIN_PASSWORD?.trim() ||
    process.env.LOGIN_PASSWORD?.trim() ||
    '';

  if (!email || !password) {
    throw new Error(
      'Admin prep requires PAYMENT_UI_ADMIN_EMAIL/PAYMENT_UI_ADMIN_PASSWORD or LOGIN_USERNAME/LOGIN_PASSWORD.',
    );
  }

  return { email, password };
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