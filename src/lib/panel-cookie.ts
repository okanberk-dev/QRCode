/** True when the request carries a panel session cookie (cheap pre-check, no crypto). */
export function hasPanelCookie(cookieHeader: string | null | undefined): boolean {
  return /(?:^|;\s*)(?:user_token|admin_token)=[^;\s]/.test(cookieHeader ?? '');
}
