import "server-only";
import { resolveCfAccountId, resolveCfApiToken } from "@/lib/blog/ai/config";

const QUERY_TIMEOUT_MS = 4_000;

export function d1DatabaseId(): string | null {
  const id = process.env.CF_D1_DATABASE_ID?.trim() ?? "";
  return id.length > 0 ? id : null;
}

/** True when this process can run an atomic SQL update. */
export function d1Configured(): boolean {
  return Boolean(d1DatabaseId() && resolveCfAccountId() && resolveCfApiToken());
}

type D1QueryResult = { results?: Array<Record<string, unknown>> };

/**
 * One SQL statement on the Cloudflare D1 database named by CF_D1_DATABASE_ID.
 * D1 executes each statement atomically. Throws when the call fails.
 */
export async function d1Query(sql: string, params: Array<string | number> = []): Promise<Array<Record<string, unknown>>> {
  const databaseId = d1DatabaseId();
  if (!databaseId) throw new Error("D1 is not configured");
  return d1QueryDatabase(databaseId, sql, params);
}

/** Runs one statement on an explicit D1 database. The rate-limit helper keeps using its own id. */
export async function d1QueryDatabase(
  databaseId: string,
  sql: string,
  params: Array<string | number> = [],
): Promise<Array<Record<string, unknown>>> {
  const account = resolveCfAccountId();
  const token = resolveCfApiToken();
  if (!account || !token || !databaseId) {
    throw new Error("D1 is not configured");
  }

  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/d1/database/${encodeURIComponent(databaseId)}/query`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ sql, params }),
    cache: "no-store",
    signal: AbortSignal.timeout(QUERY_TIMEOUT_MS),
  });
  const json = (await res.json().catch(() => null)) as { success?: boolean; result?: D1QueryResult[] } | null;
  if (!res.ok || !json?.success) {
    console.error("[rate-limit] D1 query failed", res.status);
    throw new Error("D1 query failed");
  }
  return json.result?.[0]?.results ?? [];
}
