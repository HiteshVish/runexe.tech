import "server-only";
import { getCache } from "@vercel/functions";
import { MAX_SNAPSHOT_BYTES } from "@/lib/blog/snapshot";

const CACHE_KEY = "blog-db-v1";
const CACHE_TTL_SECONDS = 60 * 60 * 24 * 30;

function runtimeCacheReady(): boolean {
  return Boolean(process.env.RUNTIME_CACHE_ENDPOINT && process.env.RUNTIME_CACHE_HEADERS);
}

function cache() {
  return getCache({ namespace: "runexe-blog" });
}

/** Latest blog.db written by any serverless instance, or null when that copy is missing. */
export async function readSharedBlogDb(): Promise<Buffer | null> {
  if (!runtimeCacheReady()) return null;
  try {
    const value = await cache().get(CACHE_KEY);
    if (typeof value !== "string" || value.length < 16) return null;
    const bytes = Buffer.from(value, "base64");
    if (bytes.length < 16 || bytes.length > MAX_SNAPSHOT_BYTES) return null;
    return bytes;
  } catch (err) {
    console.error("[blog-db] Shared catalog read failed", err instanceof Error ? err.name : "error");
    return null;
  }
}

/** Stores blog.db where every serverless instance can read it. Returns false when the write did not stick. */
export async function writeSharedBlogDb(bytes: Buffer): Promise<boolean> {
  if (!runtimeCacheReady() || bytes.length < 16 || bytes.length > MAX_SNAPSHOT_BYTES) return false;
  try {
    await cache().set(CACHE_KEY, bytes.toString("base64"), { ttl: CACHE_TTL_SECONDS, name: "blog-db" });
    return true;
  } catch (err) {
    console.error("[blog-db] Shared catalog write failed", err instanceof Error ? err.name : "error");
    return false;
  }
}
