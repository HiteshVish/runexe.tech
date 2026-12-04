import "server-only";
import { verifyPassword } from "@/lib/blog/password";

/**
 * Identity of the removed bootstrap account.
 * Its password was this same email address. Used only to detect and reject that password.
 * Never use this value to create an account or sign a session.
 */
export const REMOVED_BOOTSTRAP_EMAIL = "runexe.tech@gmail.com";

export const MIN_ADMIN_PASSWORD_LENGTH = 12;
export const MAX_ADMIN_PASSWORD_LENGTH = 128;

/** True when a password must not be accepted for any admin account. */
export function isDisallowedAdminPassword(email: string, password: string): boolean {
  const pw = password.trim().toLowerCase();
  const em = email.trim().toLowerCase();
  if (!pw || !em) return true;
  if (pw.length > MAX_ADMIN_PASSWORD_LENGTH) return true;
  if (pw === em) return true;
  if (pw === REMOVED_BOOTSTRAP_EMAIL.toLowerCase()) return true;
  return false;
}

/** True when a stored hash still matches the removed bootstrap password. */
export function hashMatchesRemovedBootstrap(passwordHash: string): boolean {
  return verifyPassword(REMOVED_BOOTSTRAP_EMAIL, passwordHash);
}

export function passwordMeetsAdminRules(email: string, password: string): string | null {
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH || password.length > MAX_ADMIN_PASSWORD_LENGTH) {
    return `Password must be ${MIN_ADMIN_PASSWORD_LENGTH} to ${MAX_ADMIN_PASSWORD_LENGTH} characters.`;
  }
  if (isDisallowedAdminPassword(email, password)) {
    return "That password is not allowed. Choose one that is not the account email.";
  }
  return null;
}
