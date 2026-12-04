import { errorName, errorText, logError } from "@/lib/log/log";
import { safePath } from "@/lib/log/redact";

export async function onRequestError(
  err: unknown,
  request: { path: string; method: string; headers: { [key: string]: string | string[] | undefined } },
  context: { routerKind: string; routePath: string; routeType: string },
): Promise<void> {
  const header = request.headers["x-request-id"];
  const requestId = Array.isArray(header) ? header[0] : header;
  logError({
    scope: "request",
    requestId,
    name: errorName(err),
    message: errorText(err),
    path: safePath(request.path),
    status: context.routeType === "action" ? 500 : undefined,
  });
}
