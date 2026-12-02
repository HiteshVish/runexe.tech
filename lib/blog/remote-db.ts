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

  const createRes = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(creds.account)}/storage/kv/namespaces`,
    {
      method: "POST",
      headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify({ title: KV_NAMESPACE_TITLE }),
      cache: "no-store",
    },
  );
  const createJson = (await createRes.json().catch(() => null)) as
    | { success?: boolean; result?: { id?: string }; errors?: unknown }
    | null;
  if (!createRes.ok || !createJson?.success || !createJson.result?.id) {
    console.error("[blog-db] KV create failed", createRes.status, createJson);
    return null;
  }

  g.__runexeBlogKvNsId = createJson.result.id;
  return createJson.result.id;
}

function valueUrl(account: string, namespaceId: string): string {
  return `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/storage/kv/namespaces/${encodeURIComponent(namespaceId)}/values/${encodeURIComponent(KV_DB_KEY)}`;
}

/** Download the shared blog.db from Cloudflare KV (Vercel multi-instance durable store). */
export async function pullRemoteBlogDb(): Promise<Buffer | null> {
  if (!isServerless()) return null;
  try {
    const creds = credentials();
    if (!creds) return null;
    const namespaceId = await resolveNamespaceId();
    if (!namespaceId) return null;

    const res = await fetch(valueUrl(creds.account, namespaceId), {
      headers: { Authorization: `Bearer ${creds.token}` },
      cache: "no-store",
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      console.error("[blog-db] KV pull failed", res.status, await res.text().catch(() => ""));
      return null;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 0 ? buf : null;
  } catch (err) {
    console.error("[blog-db] KV pull error", err);
    return null;
  }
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
