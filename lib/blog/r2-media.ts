import "server-only";
import { resolveCfAccountId, resolveCfApiToken } from "@/lib/blog/ai/config";

const FILE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*\.(jpg|png|webp)$/;

export function r2Bucket(): string | null {
  const bucket = process.env.CF_R2_BUCKET?.trim() ?? "";
  return bucket.length > 0 ? bucket : null;
}

export function r2Configured(): boolean {
  return Boolean(r2Bucket() && resolveCfAccountId() && resolveCfApiToken());
}

function objectUrl(name: string): string | null {
  const account = resolveCfAccountId();
  const bucket = r2Bucket();
  if (!account || !bucket || !FILE_RE.test(name)) return null;
  return `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/r2/buckets/${encodeURIComponent(bucket)}/objects/${encodeURIComponent(name)}`;
}

export async function putCoverObject(name: string, bytes: Buffer, contentType: string): Promise<boolean> {
  const url = objectUrl(name);
  const token = resolveCfApiToken();
  if (!url || !token) return false;
  try {
    const res = await fetch(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": contentType,
      },
      body: new Uint8Array(bytes),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error("[blog-media] R2 upload failed", res.status);
      return false;
    }
    return true;
  } catch (err) {
    console.error("[blog-media] R2 upload error", err instanceof Error ? err.name : "error");
    return false;
  }
}

export async function getCoverObject(name: string): Promise<Buffer | null> {
  const url = objectUrl(name);
  const token = resolveCfApiToken();
  if (!url || !token) return null;
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      console.error("[blog-media] R2 read failed", res.status);
      return null;
    }
    return Buffer.from(await res.arrayBuffer());
  } catch (err) {
    console.error("[blog-media] R2 read error", err instanceof Error ? err.name : "error");
    return null;
  }
}

export async function deleteCoverObject(name: string): Promise<void> {
  const url = objectUrl(name);
  const token = resolveCfApiToken();
  if (!url || !token) return;
  try {
    const res = await fetch(url, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok && res.status !== 404) console.error("[blog-media] R2 delete failed", res.status);
  } catch (err) {
    console.error("[blog-media] R2 delete error", err instanceof Error ? err.name : "error");
  }
}
