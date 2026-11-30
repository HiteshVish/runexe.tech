import "server-only";
import dns from "dns/promises";
import net from "net";

const BLOCKED_HOSTS = new Set(["localhost", "metadata.google.internal"]);

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, octet) => (acc << 8) + Number(octet), 0) >>> 0;
}

function isPrivateOrLocalIp(ip: string): boolean {
  if (net.isIPv6(ip)) {
    const normalised = ip.toLowerCase();
    if (normalised === "::1") return true;
    if (normalised.startsWith("fc") || normalised.startsWith("fd")) return true;
    if (normalised.startsWith("fe80")) return true;
    // IPv4-mapped IPv6
    if (normalised.startsWith("::ffff:")) {
      return isPrivateOrLocalIp(normalised.slice(7));
    }
    return false;
  }
  if (!net.isIPv4(ip)) return true;
  const n = ipv4ToInt(ip);
  const ranges: Array<[number, number]> = [
    [ipv4ToInt("0.0.0.0"), ipv4ToInt("0.255.255.255")],
    [ipv4ToInt("10.0.0.0"), ipv4ToInt("10.255.255.255")],
    [ipv4ToInt("127.0.0.0"), ipv4ToInt("127.255.255.255")],
    [ipv4ToInt("169.254.0.0"), ipv4ToInt("169.254.255.255")],
    [ipv4ToInt("172.16.0.0"), ipv4ToInt("172.31.255.255")],
    [ipv4ToInt("192.168.0.0"), ipv4ToInt("192.168.255.255")],
    [ipv4ToInt("100.64.0.0"), ipv4ToInt("100.127.255.255")],
  ];
  return ranges.some(([from, to]) => n >= from && n <= to);
}

export type SafeUrlResult =
  | { ok: true; href: string; hostname: string }
  | { ok: false; reason: string };

/** Validates a citation/source URL for display and optional fetch. Rejects non-http(s) and local hosts by hostname. */
export function validatePublicHttpsUrl(raw: string, opts?: { allowHttp?: boolean }): SafeUrlResult {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, reason: "empty" };
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, reason: "malformed" };
  }
  const proto = url.protocol.toLowerCase();
  if (proto === "https:") {
    // ok
  } else if (proto === "http:" && opts?.allowHttp) {
    // ok
  } else {
    return { ok: false, reason: `protocol ${proto}` };
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || BLOCKED_HOSTS.has(host)) return { ok: false, reason: "blocked host" };
  if (host === "metadata" || host.endsWith(".localhost")) return { ok: false, reason: "blocked host" };
  if (net.isIP(host) && isPrivateOrLocalIp(host)) return { ok: false, reason: "private ip" };
  return { ok: true, href: url.href, hostname: host };
}

/** DNS-resolves and rejects private destinations. Use before any server-side fetch. */
export async function assertSafeFetchUrl(raw: string, opts?: { allowHttp?: boolean }): Promise<SafeUrlResult> {
  const base = validatePublicHttpsUrl(raw, opts);
  if (!base.ok) return base;
  if (net.isIP(base.hostname)) {
    if (isPrivateOrLocalIp(base.hostname)) return { ok: false, reason: "private ip" };
    return base;
  }
  try {
    const records = await dns.lookup(base.hostname, { all: true });
    if (!records.length) return { ok: false, reason: "dns empty" };
    for (const rec of records) {
      if (isPrivateOrLocalIp(rec.address)) return { ok: false, reason: "private dns" };
    }
  } catch {
    return { ok: false, reason: "dns failed" };
  }
  return base;
}

export function sanitiseCitationUrl(raw: string | undefined | null): string | undefined {
  if (!raw) return undefined;
  const result = validatePublicHttpsUrl(raw);
  return result.ok ? result.href : undefined;
}
