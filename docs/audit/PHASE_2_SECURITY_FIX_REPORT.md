# Phase 2 security fix report

Date: 2026-12-03  
Scope: public API abuse controls and atomic admin login limits.  
Phase 1 secret removal and admin session checks are still in place.  
Nothing was deployed. Production was not probed. No new paid vendor was added.

## Issues fixed

### Temporary mail

- Inbox tags are 128 bits. A short or guessed tag is rejected.
- Reading an inbox requires an HttpOnly cookie signed with `TEMPMAIL_INBOX_SECRET`. The cookie matches one tag, expires after 2 hours, and is not readable by page script. A request for any other tag returns 404.
- Messages timestamped before that inbox was created are dropped.
- `Access-Control-Allow-Origin: *` is gone. The route sends no CORS headers.
- Email HTML is sanitized on the server before it is returned. Scripts, event handlers, and non-https images are removed. The preview page sanitizes again before `innerHTML`.
- The provider `raw` object is no longer returned. Attachment and raw-message links are kept only when they are `https` on `testmail.app`.
- Generate is limited to 10 per hour per IP, inbox refresh to 40 per minute, and unknown actions to 30 per minute. On Vercel the counter is the atomic D1 store. If that store is missing, the API returns 503 instead of using a per-instance memory map.

### Invoice generator

- Logo and signature bytes are checked as PNG or JPEG, then re-encoded with `sharp`. The HTML `src` is only a `data:image/png` or `data:image/jpeg` URL built from that output. A remote URL in `logo_data` or `signature_data` is ignored, including when a file field is also present.
- The PDF renderer aborts every Chromium request that is not `data:` or `about:blank`. Rendering waits for DOM content, not for remote loads, and is capped at 20 seconds.
- The local Chrome fallback no longer adds `--no-sandbox`. The serverless Chromium package still supplies the arguments that binary needs.
- Validation already capped text fields, quantities, and prices. Line items are now capped at 100. Uploads over 6 MB, or slower than 15 seconds to read, return 413.
- Preview, PDF, GST, IFSC/VAT/pincode lookup, and geo lookup are rate limited. PDF is 8 requests per 10 minutes per IP. Preview is 40. Lookups are 30.
- Invoice responses use `Cache-Control: no-store`. Nothing is written to disk or to the blog database. 422 HTML error text is escaped.

### Speed test

- Download size is clamped to 15 MB, which is what one client request asks for. The stream closes after 12 seconds.
- Upload reading stops at 2.5 MB or 12 seconds. The browser sends 2 MB chunks, so a normal test still completes.
- Each IP is limited per 10 minutes: 80 downloads and 1.5 GB, 800 uploads and 2 GB, 180 pings, 30 info lookups. Those ceilings allow one fast test. They block a continuous transfer.
- The info lookup uses the platform client IP, and only if it is an IP address. A spoofed left-most `X-Forwarded-For` value is not sent to the geo provider.
- Responses stay `no-store`.

### Admin login limits

Cloudflare KV cannot do this job. A KV write replaces the whole value, concurrent updates keep only the last write, and another region can keep seeing the old value for up to a minute. Phase 1 stored the login counter in KV with that read-modify-write pattern.

Production now increments the counter with one SQLite `INSERT ... ON CONFLICT DO UPDATE` on Cloudflare D1. That statement is atomic. A unit test ran the same statement ten times and the count was 10, including a window reset.

If `CF_D1_DATABASE_ID` is missing on Vercel or Lambda, login returns 503. It does not fall back to the per-instance SQLite file or to memory. Local development and the existing admin test still use the local SQLite counter, because that process is not serverless.

The same D1 rule covers temp mail, invoices, and the speed test.

## Files modified in this phase

- `app/api/tempmail/route.ts`
- `lib/tempmail/tempmail-app.ts`
- `lib/tempmail/inbox-access.ts` (new)
- `lib/tempmail/sanitize-email-html.ts` (new)
- `lib/tempmail/__tests__/inbox-security.test.ts` (new)
- `lib/tempmail/rate-limit.ts` (removed; it was the in-memory limiter)
- `lib/invoice/invoice-build.ts`
- `lib/invoice/invoice-images.ts` (new)
- `lib/invoice/render-invoice.ts`
- `lib/invoice/request-guard.ts` (new)
- `lib/invoice/__tests__/invoice-build.test.ts`
- `lib/invoice/__tests__/invoice-safety.test.ts` (new)
- `app/api/invoice/pdf/route.ts`
- `app/api/invoice/preview/route.ts`
- `app/api/invoice/lookup/route.ts`
- `app/api/invoice/gst-lookup/route.ts`
- `app/api/invoice/geo/route.ts`
- `app/api/speed-test/download/route.ts`
- `app/api/speed-test/upload/route.ts`
- `app/api/speed-test/ping/route.ts`
- `app/api/speed-test/info/route.ts`
- `lib/speed-test/limits.ts` (new)
- `lib/speed-test/__tests__/limits.test.ts` (new)
- `lib/security/client-ip.ts` (new)
- `lib/security/d1.ts` (new)
- `lib/security/rate-limit.ts` (new)
- `lib/security/__tests__/rate-limit.test.ts` (new)
- `lib/blog/login-rate-limit.ts`
- `app/api/admin/login/route.ts`
- `.env.example`
- `package.json` and `package-lock.json` (`sanitize-html` and its types)

Phase 1 files were not reverted.

## Before and after

| Behavior | Before | After |
| --- | --- | --- |
| Temp-mail inbox | Any caller with the short tag could read it | Cookie must match that 128-bit tag, and the cookie expires in 2 hours |
| Temp-mail CORS | `Access-Control-Allow-Origin: *` | No CORS headers |
| Email HTML | Passed through to `innerHTML` | Server sanitizer, then a second pass in the preview |
| Temp-mail limits | Memory map on each instance, first `X-Forwarded-For` hop | Shared D1 counter in production, platform IP |
| Invoice images | Remote `logo_data` could be copied into HTML and fetched by Chromium | Re-encoded data URLs only; other Chromium requests aborted |
| Invoice body | Unbounded read, no PDF time limit, no rate limit | 6 MB / 15 s read, 20 s render, per-IP limits |
| Invoice storage | Not written, but errors could echo into HTML unescaped | Still not written. Error HTML is escaped. `no-store` |
| Speed test | 25 MB downloads, unlimited uploads | 15 MB downloads, 2.5 MB upload reads, time limits, byte budgets |
| Login counter | KV read-modify-write plus local SQLite | D1 UPSERT on Vercel. Missing D1 returns 503 |

## Environment variables

Set these before the next deploy. `.env.example` has empty placeholders.

| Variable | Required when | Notes |
| --- | --- | --- |
| `TEMPMAIL_INBOX_SECRET` | Temp mail | Random, at least 32 characters. `openssl rand -base64 48`. Rotating it expires every open inbox. |
| `TESTMAIL_APIKEY`, `TESTMAIL_NAMESPACE` | Temp mail | Still required from Phase 1. |
| `CF_D1_DATABASE_ID` | Production rate limits and admin login | Id of a D1 database on the Cloudflare account already used for images. |
| `CF_ACCOUNT_ID`, `CF_API_TOKEN` | Same | The token needs D1 edit permission in addition to the existing KV and Workers AI use. |
| `BLOG_ADMIN_SECRET` | Admin | Unchanged from Phase 1. |

Local `next dev` works without D1. It uses an in-memory counter for the public APIs and SQLite for admin login. That memory counter is not shared across processes and is refused when `VERCEL` or `AWS_LAMBDA_FUNCTION_NAME` is set.

### Create the D1 database

Do this in the Cloudflare account. Do not put the token in the repo.

```bash
curl -X POST "https://api.cloudflare.com/client/v4/accounts/$CF_ACCOUNT_ID/d1/database" \
  -H "Authorization: Bearer $CF_API_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"name":"runexe-rate-limit"}'
```

Copy the returned database id into `CF_D1_DATABASE_ID`. The app creates `rate_buckets` on first use. D1's free allotment covers this counter. This is not a new billing vendor. If the token cannot use D1, the production APIs stay on 503 until it can.

## Test results

Passed:

- `npx tsc --noEmit` — exit 0.
- `npm run build` — exit 0. All 13 tool pages are still in the build: invoice, temp mail, JSON formatter, Base64, JWT decoder, UUID, hash, image compressor, QR, password, word counter, PDF editor, and speed test.
- `npm run test:blog` — 30 passed, including the Phase 1 admin cases (valid login, bad password, bootstrap password, expired and modified cookies, missing session, 429 after repeated failures).
- `npm run test:qr` — 10 passed.
- `npm run test:text` — 4 passed.
- `npm run test:pdf-studio` — 12 passed.
- `npm run test:password` — 5 passed.
- Phase 2 tests — 15 passed:
  - D1 upsert keeps 10 sequential increments and then resets the window.
  - Production without `CF_D1_DATABASE_ID` refuses the counter.
  - Inbox cookie rejects a flipped signature, a different tag, and an expired claim.
  - Email HTML loses `<script>`, `javascript:` links, and `data:` images.
  - Generate sets an HttpOnly cookie and sends no CORS header. Inbox without that cookie, or for another tag, returns 404.
  - A PNG is re-encoded and a remote logo URL is dropped.
  - Invoice PDF with a declared body over 6 MB returns 413.
  - A download request above 15 MB stays within the cap. An upload larger than 2.5 MB is reported as 2.5 MB.

Local production server (`next start`) returned HTTP 200 for all 13 tool pages, `GET /api/speed-test/ping`, a 1 KB download, and `GET /api/invoice/geo`. `POST /api/tempmail` and `GET /api/admin/posts` returned 503 because this process did not have the temp-mail inbox secret and the admin session secret available. That is the fail-closed path. The admin unit test, which sets a test secret, still returns 401 for a missing cookie. No provider credentials were printed. Production hosts were not called.

`npm install` of `sanitize-html` reported 15 vulnerabilities (2 moderate, 12 high, 1 critical). The audit previously reported 14. `npm audit fix` was not run.

`npm run lint` was not re-run as a gate. Phase 1 already recorded that `next lint` fails on pre-existing invoice, temp-mail, and site-chrome issues. This phase did not try to clear that lint debt.

## What was not changed

- Page layout and the tool screens.
- Blog storage. The post database is still one KV object and can still lose a concurrent write. Rate limits no longer share that object.
- AI daily quotas. They are still in memory.
- Privacy, terms, security headers, and the `www` redirect.
- The archived PHP temp-mail scripts under `tools/` and `legacy/`. The live route is `app/api/tempmail/route.ts`.

## Rollback

Revert this phase's application commit. Leave Phase 1 in place.

Without `CF_D1_DATABASE_ID`, a rollback is not required for safety: the new code fails closed. Restoring the old temp-mail route would bring back wildcard CORS, short tags, and unsanitized HTML. Restoring the old invoice renderer would allow remote image URLs into Chromium again.

## Remaining risks

- Production admin login, temp mail, invoices, and the speed test return 503 until D1 and `TEMPMAIL_INBOX_SECRET` are set. That is intentional.
- D1 is consistent for the counter statement. A failed D1 call fails closed. It does not limit the request and also serve it.
- The speed-test budgets are high enough for one fast test (about 1.5 GB down and 2 GB up per 10 minutes per IP). A determined client can still use that budget.
- Sanitized email can still load https images. Those are remote pixels in the visitor's browser, not server-side fetches.
- Someone who possesses the inbox cookie can read that inbox until it expires. The cookie is HttpOnly and SameSite=Lax.
- Invoice PDF still depends on Chromium. The serverless package's own launch arguments are unchanged.
- Blog KV and the in-memory AI quota are unchanged.
- `npm audit` findings are unchanged aside from the sanitizer install, and were not force-fixed.

Stopped here. Phase 3 was not started and nothing was deployed.
