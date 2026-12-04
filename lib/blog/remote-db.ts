import "server-only";
import { resolveCfAccountId, resolveCfApiToken } from "@/lib/blog/ai/config";

const KV_NAMESPACE_TITLE = "runexe-blog-db";
const KV_DB_KEY = "blog.db";

type GlobalKv = typeof globalThis & { __runexeBlogKvNsId?: string };

function isServerless(): boolean {
  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
}

function credentials(): { account: string; token: string } | null {
  const account = resolveCfAccountId();
  const token = resolveCfApiToken();
  if (!account || !token) return null;
  return { account, token };
}

async function resolveNamespaceId(): Promise<string | null> {
  const g = globalThis as GlobalKv;
  if (g.__runexeBlogKvNsId) return g.__runexeBlogKvNsId;

  const creds = credentials();
  if (!creds) return null;
  const auth = { Authorization: `Bearer ${creds.token}` };

  const listRes = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(creds.account)}/storage/kv/namespaces?per_page=100`,
    { headers: auth, cache: "no-store" },
  );
  const listJson = (await listRes.json().catch(() => null)) as
    | { success?: boolean; result?: Array<{ id: string; title: string }> }
    | null;
  if (!listRes.ok || !listJson?.success) {
    console.error("[blog-db] KV list failed", listRes.status, listJson);
    return null;
  }

  const existing = listJson.result?.find((ns) => ns.title === KV_NAMESPACE_TITLE);
  if (existing?.id) {
    g.__runexeBlogKvNsId = existing.id;
    return existing.id;
  }

  console.error("[blog-db] KV namespace runexe-blog-db was not found. This app does not create Cloudflare resources.");
  return null;
}

function valueUrl(account: string, namespaceId: string): string {
  return `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/storage/kv/namespaces/${encodeURIComponent(namespaceId)}/values/${encodeURIComponent(KV_DB_KEY)}`;
}

export type RemoteBlogOutcome =
  | { status: "skipped" }
  | { status: "empty" }
  | { status: "unavailable" }
  | { status: "ok"; bytes: Buffer };

/** Download the shared blog.db. A network or auth failure is unavailable, not an empty database. */
export async function pullRemoteBlogOutcome(): Promise<RemoteBlogOutcome> {
  if (!isServerless()) return { status: "skipped" };
  try {
    const creds = credentials();
    if (!creds) return { status: "unavailable" };
    const namespaceId = await resolveNamespaceId();
    if (!namespaceId) return { status: "unavailable" };

    const res = await fetch(valueUrl(creds.account, namespaceId), {
      headers: { Authorization: `Bearer ${creds.token}` },
      cache: "no-store",
    });
    if (res.status === 404) return { status: "empty" };
    if (!res.ok) {
      console.error("[blog-db] KV pull failed", res.status);
      return { status: "unavailable" };
    }
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 0 ? { status: "ok", bytes: buf } : { status: "empty" };
  } catch (err) {
    console.error("[blog-db] KV pull error", err instanceof Error ? err.name : "error");
    return { status: "unavailable" };
  }
}

/** Download the shared blog.db from Cloudflare KV (Vercel multi-instance durable store). */
export async function pullRemoteBlogDb(): Promise<Buffer | null> {
  const outcome = await pullRemoteBlogOutcome();
  return outcome.status === "ok" ? outcome.bytes : null;
}

/** Upload blog.db so other serverless instances can read the latest drafts/posts. */
export async function pushRemoteBlogDb(bytes: Buffer): Promise<boolean> {
  if (!isServerless()) return false;
  try {
    const creds = credentials();
    if (!creds) return false;
    const namespaceId = await resolveNamespaceId();
    if (!namespaceId) return false;

    const res = await fetch(valueUrl(creds.account, namespaceId), {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${creds.token}`,
        "Content-Type": "application/octet-stream",
      },
      body: new Uint8Array(bytes),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error("[blog-db] KV push failed", res.status, await res.text().catch(() => ""));
      return false;
    }
    return true;
  } catch (err) {
    console.error("[blog-db] KV push error", err);
    return false;
  }
}

async function sharedValueUrl(key: string): Promise<string | null> {
  if (!isServerless()) return null;
  const creds = credentials();
  if (!creds) return null;
  const namespaceId = await resolveNamespaceId();
  if (!namespaceId) return null;
  return `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(creds.account)}/storage/kv/namespaces/${encodeURIComponent(namespaceId)}/values/${encodeURIComponent(key)}`;
}

/** Reads a small shared string from Cloudflare KV. Null when KV is not configured or this is not serverless. */
export async function readSharedText(key: string): Promise<string | null> {
  try {
    const url = await sharedValueUrl(key);
    const creds = credentials();
    if (!url || !creds) return null;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${creds.token}` },
      cache: "no-store",
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      console.error("[blog-db] KV read failed", res.status);
      return null;
    }
    const text = await res.text();
    return text.length > 0 ? text : null;
  } catch (err) {
    console.error("[blog-db] KV read error", err);
    return null;
  }
}

/** Writes or deletes a small shared string. False when KV is not configured or this is not serverless. */
export async function writeSharedText(key: string, value: string): Promise<boolean> {
  try {
    const url = await sharedValueUrl(key);
    const creds = credentials();
    if (!url || !creds) return false;
    const res = await fetch(url, {
      method: value ? "PUT" : "DELETE",
      headers: {
        Authorization: `Bearer ${creds.token}`,
        ...(value ? { "Content-Type": "text/plain" } : {}),
      },
      body: value ? value : undefined,
      cache: "no-store",
    });
    if (!res.ok && res.status !== 404) {
      console.error("[blog-db] KV write failed", res.status);
      return false;
    }
    return true;
  } catch (err) {
    console.error("[blog-db] KV write error", err);
    return false;
  }
}
