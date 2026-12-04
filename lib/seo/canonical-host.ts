const APEX_HOST = "runexe.tech";

/**
 * One public origin: https://runexe.tech.
 * www and plain HTTP on that name redirect once. Local hosts are left alone.
 * Query strings are kept. The function never returns the URL it was already given.
 */
export function canonicalRedirectUrl(input: {
  host: string | null;
  forwardedProto: string | null;
  pathname: string;
  search: string;
}): string | null {
  const host = (input.host ?? "").trim().toLowerCase().replace(/\.$/, "").split(":")[0];
  const proto = (input.forwardedProto ?? "").split(",")[0].trim().toLowerCase();
  const isWww = host === `www.${APEX_HOST}`;
  const isApex = host === APEX_HOST;
  const insecure = proto === "http";
  if (!isWww && !(isApex && insecure)) return null;

  const path = input.pathname.startsWith("/") ? input.pathname : `/${input.pathname}`;
  const search = input.search ? (input.search.startsWith("?") ? input.search : `?${input.search}`) : "";
  return `https://${APEX_HOST}${path}${search}`;
}
