import { visitorCountry } from "@/lib/invoice";
import { clientIpFromRequest } from "@/lib/security/client-ip";
import { enforceInvoiceLimit } from "@/lib/invoice/request-guard";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const limited = await enforceInvoiceLimit(request, "lookup");
  if (limited) return limited;
  const url = new URL(request.url);
  const override = url.searchParams.get("country");
  if (override && /^[A-Za-z]{2}$/.test(override)) {
    return Response.json({ country: override.toUpperCase() });
  }

  const ip = clientIpFromRequest(request);
  const vercelCountry = request.headers.get("x-vercel-ip-country");
  const country =
    visitorCountry(ip) ||
    (vercelCountry && /^[A-Z]{2}$/.test(vercelCountry) ? vercelCountry : null);

  return Response.json({ country });
}