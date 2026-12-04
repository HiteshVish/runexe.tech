# Test checklist

Date: 2026-12-03  
Use this after the fix plan is approved and implemented. Do not run the intrusive production cases against the live site until the leaked keys are rotated. Staging is the right place for login, temp mail, invoice PDF, and speed-test abuse cases.

Checkout: **N/A.** There is no checkout flow.

## Already executed in this audit

| Case | Result |
| --- | --- |
| `npx tsc --noEmit` | Pass, exit 0 |
| `npm run build` (Next.js 15.5.29) | Pass. Lint skipped. 136 pages. Home first-load JS 170 kB. |
| `npm run lint` | Fail, exit 1 |
| `npm run test:blog` | 28 pass |
| `npm run test:text` | 4 pass |
| `npm run test:qr` | 10 pass |
| `npm run test:pdf-studio` | 12 pass |
| `npm run test:password` | 4 pass, 1 fail (`includes each enabled category`) |
| `npm audit` | 14 advisories (1 critical, 12 high, 1 moderate) |
| Local `data/blog.db` vs default admin password | Password matches. Do not repeat this against production. |
| `GET https://runexe.tech/` | 200, HSTS present, no CSP/nosniff/frame/referrer headers in the response |
| `GET https://www.runexe.tech/` | 200, no redirect to apex |
| `GET https://runexe.tech/robots.txt` | 200, disallow `/api/` and `/admin` |
| `GET https://runexe.tech/sitemap.xml` | 200, first loc is `https://runexe.tech/` |
| `GET https://runexe.tech/tools` | 200 |
| `GET https://runexe.tech/admin` | Ends on `/admin/login?from=%2Fadmin`, `cache-control: private, no-store` |
| `GET https://runexe.tech/legacy/index.html` | 404 |
| `GET https://runexe.tech/privacy` and `/terms` | 404 |
| Temp mail, invoice PDF, admin password login, speed-test upload flood | Not run |

## Smoke, public

Run on staging, then a short pass on production after deploy.

- [ ] `/` loads, contact mailto is `info@runexe.tech`, footer shows privacy and terms once those pages exist.
- [ ] `/projects` lists the four projects and external links open the right sites.
- [ ] `/blog` lists only published posts. A known draft slug returns 404.
- [ ] `/tools` shows 13 tools.
- [ ] Each tool route returns 200: invoice, tempmail, json-formatter, base64, jwt-decoder, uuid-generator, hash-generator, image-compressor, qr-code-generator, password-generator, word-counter, pdf-editor, speed-test.
- [ ] SEO landings return 200 and a canonical on `https://runexe.tech`: one password length, one image target size, one PDF verb, WiFi QR, character counter.
- [ ] `www` host returns a 301 to the apex (currently fails: it returns 200).
- [ ] `/robots.txt` disallows `/admin` and `/api/` and declares the sitemap.
- [ ] `/sitemap.xml` has no `/admin` or `/api/` locs.
- [ ] `/legacy/index.html` stays 404.

## Admin

Use a staging database. Do not type the old default password into production.

- [ ] `POST /api/admin/posts` with no cookie returns 401 from the route handler, not only from middleware.
- [ ] Same for generate, cover, publish, and `GET/PUT/DELETE` by slug.
- [ ] Login with the new password sets `blog_admin_session` with HttpOnly, Secure, SameSite=Lax.
- [ ] Login with the old password returns 401.
- [ ] Ten bad passwords from one IP are rate limited.
- [ ] A password longer than the new cap is rejected before scrypt.
- [ ] Logout makes the previous cookie return 401.
- [ ] Create draft, preview, publish, confirm it appears on `/blog` and in the sitemap, then unpublish or delete on staging only.
- [ ] AI generate without env keys returns 503 and does not call Gemini.
- [ ] AI generate over the daily cap returns 429 on a second serverless instance, not only the first.
- [ ] Login 503 body does not include a filesystem path.

## Invoice

- [ ] A normal invoice previews and downloads a PDF. Nothing is written to `data/` or the blog database.
- [ ] `logo_data=https://example.com/x.png` plus a dummy file part does not cause the server to request example.com.
- [ ] `logo_data` with a quote and an event handler does not execute in the preview iframe.
- [ ] The 422 error page escapes `<` in a forced validation message.
- [ ] A second rapid PDF burst is rate limited.
- [ ] GST lookup stays disabled when `GST_LOOKUP_ENABLED` is not `true`.

## Temp mail

- [ ] Generate returns a long random tag, not 6 hex characters.
- [ ] Inbox with that tag works in the same browser.
- [ ] Inbox with that tag and no cookie, or from another browser, returns 404.
- [ ] A page on another origin cannot read `/api/tempmail` (no CORS `*`).
- [ ] An HTML mail body with a script does not run.
- [ ] Rate limit still holds if `X-Forwarded-For` is set to a fresh fake IP.

## Speed test

- [ ] One run completes and shows download, upload, and ping.
- [ ] Upload larger than the cap returns 413 and the function does not read the rest.
- [ ] Responses include `cache-control: no-store`.

## Browser-only tools

Confirm in the network panel that the file, token, or password is not sent to `runexe.tech` or to a third party.

- [ ] JSON formatter: format, minify, invalid JSON shows an error.
- [ ] Base64: text and a small file, URL-safe mode.
- [ ] JWT: sample token shows header and payload, and the page still says the signature is not verified.
- [ ] UUID: one and many, copy.
- [ ] Hash: text and a small file, SHA-256.
- [ ] Image compressor: jpeg under the size cap, target size, nothing uploaded.
- [ ] QR: URL, WiFi, WhatsApp, UPI, PNG download.
- [ ] Password: length 16, passphrase, characters come from `crypto.getRandomValues` (code in `lib/password/rng.ts`).
- [ ] Word counter: English and a Hindi sentence (unit test already counts Hindi).
- [ ] PDF Studio: merge two small files, reject a non-PDF, reject an encrypted PDF, whiteout still says it is not secure redaction, a file near 80 MB is refused.

## Security headers

On `/`, `/admin/login`, and `/tools/invoice`:

- [ ] `strict-transport-security` present.
- [ ] `x-content-type-options: nosniff`.
- [ ] Framing blocked.
- [ ] `referrer-policy` present.
- [ ] CSP present and the page still works.

## Accessibility (manual)

Not run in the audit. Do these with a keyboard first, then one screen reader.

- [ ] Tab order on home, blog article, admin login, invoice, and PDF studio is visible (`:focus-visible`).
- [ ] Admin login fields are named Email and Password.
- [ ] Invoice errors are announced and point at the field.
- [ ] Blog cover alt text is the article's `coverAlt`, not the filename.
- [ ] Decorative duplicate logo stays empty.
- [ ] Contrast 4.5:1 for body text and 3:1 for large text in light and dark theme. Record the tool and the pages. This audit did not measure contrast.
- [ ] One `h1` on home, tools, blog index, article, and a tool page.

## SEO

- [ ] View source on `/` shows a canonical of `https://runexe.tech/`.
- [ ] A blog article canonical includes its slug and Open Graph type `article`.
- [ ] Titles differ across three PDF landing pages and three password lengths.
- [ ] Rich Results test on the home page and one article (external tool, after deploy).

## Legal copy

- [ ] `/privacy` describes invoice data, temp mail, speed-test IP, admin cookie, and AI processors.
- [ ] `/terms` is linked from the footer.
- [ ] Newsletter does not say "Subscribed!" unless a real subscribe request succeeded.
- [ ] JWT, PDF signature, and whiteout disclaimers are still on the page.

## Performance (do not invent numbers)

- [ ] Lighthouse mobile on `/` and one blog article. Record LCP, INP or TBT, and CLS with the URL and the date.
- [ ] Targets to compare against: LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1. This audit has no measurement, so the current site is not claimed to meet them.
- [ ] `curl -H 'Accept-Encoding: br' -I https://runexe.tech/` shows a compressed body when fetched with GET.

## Regression gate for CI

- [ ] `npm ci` from an empty `node_modules`.
- [ ] `npx tsc --noEmit`.
- [ ] `npm run lint` with no errors.
- [ ] `npm run test:blog`, `test:password`, `test:text`, `test:qr`, `test:pdf-studio`.
- [ ] `npm run build` fails if lint fails.
- [ ] `npm audit` reviewed. No `--force`.
