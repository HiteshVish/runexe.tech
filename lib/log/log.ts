import { redactSecrets, safePath } from "@/lib/log/redact";

type LogFields = {
  scope: string;
  requestId?: string | null;
  name?: string;
  message?: string;
  path?: string;
  status?: number;
};

function line(level: "error" | "info", fields: LogFields): void {
  const payload = {
    level,
    ts: new Date().toISOString(),
    scope: fields.scope.slice(0, 80),
    requestId: fields.requestId?.slice(0, 80) || undefined,
    name: fields.name?.slice(0, 80) || undefined,
    path: fields.path ? safePath(fields.path) : undefined,
    status: fields.status,
    message: fields.message ? redactSecrets(fields.message).slice(0, 160) : undefined,
  };
  const text = JSON.stringify(payload);
  if (level === "error") console.error(text);
  else console.info(text);
}

export function logError(fields: LogFields): void {
  line("error", fields);
}

export function logInfo(fields: LogFields): void {
  line("info", fields);
}

export function errorName(err: unknown): string {
  return err instanceof Error ? err.name : "Error";
}

export function errorText(err: unknown): string {
  return err instanceof Error ? err.message : "unexpected error";
}
