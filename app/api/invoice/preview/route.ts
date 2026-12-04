import { buildInvoice, formatMoney, invoicePreviewHtml, parseInvoiceFormData } from "@/lib/invoice";
import { enforceInvoiceLimit, readLimitedBody, requestWithBody } from "@/lib/invoice/request-guard";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const limited = await enforceInvoiceLimit(request, "preview");
  if (limited) return limited;
  try {
    const body = await readLimitedBody(request);
    if (!body) {
      return Response.json({ ok: false, errors: ["Invoice upload is too large."] }, { status: 413 });
    }
    const { post, files } = await parseInvoiceFormData(requestWithBody(request, body));
    const { data: invoice, errors, issues } = await buildInvoice(post, files);

    return Response.json(
      {
        ok: true,
        errors,
        issues,
        html: invoicePreviewHtml(invoice),
        totals: {
          subtotal: formatMoney(invoice.subtotal, invoice.currency),
          tax: formatMoney(invoice.tax_total, invoice.currency),
          grand_total: formatMoney(invoice.grand_total, invoice.currency),
          balance_due: formatMoney(invoice.balance_due, invoice.currency),
        },
      },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (ex) {
    console.error("Invoice preview failed:", ex);
    return Response.json({ ok: false, errors: ["Preview failed. Please try again."] }, { status: 500 });
  }
}