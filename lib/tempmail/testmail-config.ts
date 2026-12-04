import "server-only";

/** Server-only Testmail credentials. Never import this from a client component. */
export function resolveTestmailApiKey(): string {
  return process.env.TESTMAIL_APIKEY?.trim() ?? "";
}

export function resolveTestmailNamespace(): string {
  return process.env.TESTMAIL_NAMESPACE?.trim() ?? "";
}

export function testmailConfigError(): string | null {
  if (!resolveTestmailApiKey() || !resolveTestmailNamespace()) {
    return "Temporary email is not configured.";
  }
  return null;
}
