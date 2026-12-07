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