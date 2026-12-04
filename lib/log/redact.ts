/** Removes credential-shaped text from a log line. The replacement is not the secret. */
export function redactSecrets(text: string): string {
  return text
    .replace(/Bearer\s+\S+/gi, "Bearer [REDACTED]")
    .replace(/x-goog-api-key["']?\s*[:=]\s*["']?\S+/gi, "x-goog-api-key:[REDACTED]")
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, "[REDACTED_KEY]")
    .replace(/AQ\.[A-Za-z0-9_\-]{20,}/g, "[REDACTED_KEY]")
    .replace(/(api[_-]?key|token|secret|password|authorization)\s*[=:]\s*\S+/gi, "$1=[REDACTED]")
    .replace(/eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}/g, "[REDACTED_JWT]");
}

/** Drops query strings so a logged path cannot carry tokens or tool input. */
export function safePath(value: string): string {
  const path = value.split("?")[0]?.split("#")[0] ?? "";
  return path.slice(0, 160);
}
