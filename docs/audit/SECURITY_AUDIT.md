# RunExe.tech security audit

Date: 2026-12-03  
Companion to `PRODUCTION_READINESS_AUDIT.md`. This file is the security evidence pack for checks 1–16 and the RunExe-specific risks. No secret values are included. No production login, temp-mail, or invoice request was sent.

## Result

**Fail.** The site is exploitable by anyone who has the repository, and the repository is the source of the credentials.

The highest-risk chain is:

1. Read `lib/blog/admin-defaults.ts` and `lib/blog/ai/config.ts`.
2. If production is still on the built-in session secret, mint a `blog_admin_session` cookie (HMAC of a base64url JSON payload, 7-day `exp`).
3. Call `/api/admin/generate`, `/api/admin/posts`, and publish. Handlers do not check the cookie themselves; middleware does, and middleware uses the same secret.
4. Or skip forging and log in: the shipped `data/blog.db` accepts the default password for the default admin email. `ensureAdminUsersSeeded` writes that same account when `admin_users` is empty.

Even if the live site has already overridden the secret and the password, the Gemini key, Cloudflare token, and Testmail key in git and git history must be treated as public and rotated. Obfuscation with `Buffer.from(parts.join(""), "base64")` does not hide them.

## Secret inventory (values omitted)

| Item | Tracked in git | What the audit established |
| --- | --- | --- |
| Gemini API key | Yes, `lib/blog/ai/config.ts` lines 15–18 | Base64 parts decode to a 53-character Gemini-like string (`AQ.` shape). |
| Cloudflare account id | Yes, line 20 | Decodes to 32 hex characters. |
| Cloudflare API token | Yes, lines 22–25 | Decodes to a 53-character `cfut_`-shaped token. |
| Testmail API key and namespace | Yes, `lib/tempmail/testmail-config.ts` lines 2–3 | Hardcoded assignment. Also non-empty assignments in tracked `legacy/tools/tempmail-config.php` lines 7–8. History commits `059ec1c` and `d277d8c` add apikey lines. |
| Admin password | Yes, `lib/blog/admin-defaults.ts` lines 7–8 | Password string equals the admin email string. Local `data/blog.db` (also tracked) verifies that password. Hash scheme is `scrypt`, hash length 116. One admin row, role `admin`. |
| Session signing secret | Yes, line 16 | 50-character static fallback. Used when `BLOG_ADMIN_SECRET` is unset or shorter than 16 (`resolveAdminSessionSecret`). |
| Local-only copies | No | `.env.local` and `lib/blog/ai/config.secrets.ts` are gitignored and also contain credential-shaped values. They were not printed. |

`NEXT_PUBLIC_` secrets: none found.

Root `package.json` has no install scripts that would exfiltrate these on `npm install`.

## Check summary

| ID | Check | Status | Severity |
| --- | --- | --- | --- |
| 1 | Hardcoded secrets and history | FAIL | P0 |
| 2 | Env, gitignore, rotation | FAIL | P0 |
| 3 | Authentication | FAIL | P0 |
| 4 | Authorization | FAIL | P1 |
| 5 | IDOR | FAIL | P1 |
| 6 | SQL injection | PASS | P3 |
| 7 | XSS | FAIL | P1 |
| 8 | Input limits | FAIL | P1 |
| 9 | Files and traversal | PARTIAL | P1 |
| 10 | CORS | FAIL | P1 |
| 11 | Cookies and revocation | PARTIAL | P1 |
| 12 | Rate limits | FAIL | P1 |
| 13 | Headers and CSRF | PARTIAL | P1 |
| 14 | Dependency authenticity | PARTIAL | P2 |
| 15 | npm audit | FAIL | P2 |
| 16 | Reproducible install | PARTIAL | P2 |

Detail, file lines, impact, and verification steps for each row are in `PRODUCTION_READINESS_AUDIT.md`. The notes below add the attack paths.

## Admin authentication

`middleware.ts` lines 9–37:

- Matcher is `/admin/:path*` and `/api/admin/:path*` (lines 40–42).
- Login POST and logout POST skip the check.
- Other requests need `verifySessionTokenEdge` to succeed.

`verifySessionTokenEdge` (`lib/blog/admin-session.ts` 39–57) checks HMAC and `exp` only. It does not look up the user. `app/api/admin/posts/route.ts`, `generate/route.ts`, `[slug]/route.ts`, `cover/route.ts`, and `publish/route.ts` do not call `verifySessionToken`.

Live evidence from a normal browser-style GET: `https://runexe.tech/admin` followed through to `/admin/login?from=%2Fadmin` and the final response was `cache-control: private, no-cache, no-store`. That shows the redirect works today. It does not show that a forged cookie would fail, and the audit did not send one.

Cookie flags (`lib/blog/admin-auth.ts` 59–66): HttpOnly, SameSite Lax, 7 days, Secure only in production. Logout clears the cookie and does not store a denylist. A copied cookie keeps working until expiry.

Login (`app/api/admin/login/route.ts`):

- No rate limit.
- No maximum password length before `scryptSync` (`lib/blog/password.ts` 6–10). Node's default scrypt cost is high enough to matter if many large passwords arrive.
- Failed login returns the same "Invalid credentials" message (good).
- A thrown error returns `err.message` to the client (lines 40–46), which can leak server paths.
- `ensureAdminUsersSeeded` runs on login if the table is empty (line 27), so a wiped database recreates the known account.

Roles are not enforced. `authenticateAdminUser` returns the user but routes never check `editor` vs `admin`.

## Temp mail

`app/api/tempmail/route.ts`:

- CORS `*` on every method (lines 6–9).
- `generate` returns `namespace.tag@inbox.testmail.app` with a 3-byte hex tag (line 99).
- `inbox` accepts any `tag` query value and sends it upstream with the server API key (lines 109–131). There is no cookie binding.
- The JSON response includes `html`, `text`, attachments, `downloadUrl`, and the provider `raw` object (lines 167–183).
- Rate limit is an in-memory map (`lib/tempmail/rate-limit.ts` lines 1–3). IP is the first `X-Forwarded-For` value (route lines 19–24).

`lib/tempmail/tempmail-app.ts` lines 279–293 put `e.html` into `innerHTML`. A message can run script in the site origin. That script can call same-site admin APIs if the visitor is logged into admin, because SameSite=Lax cookies are sent on same-site `fetch`.

The config module comment says "server-only" but the file does not import `server-only`. A future client import would bundle the key.

## Invoice PDF and preview

Text fields go through `e()` in `lib/invoice/render-invoice.ts` lines 10–17. That part is in good shape.

`partialLogo` and `partialSignature` (lines 300–313) concatenate `inv.logo` and `inv.signature` into an attribute.

`InvoiceBuilder.image` (`lib/invoice/invoice-build.ts` 221–278):

- If `files[field].data` is truthy, the data-URL prefix check is skipped.
- `parseFormData` sets `data` to `new ArrayBuffer(0)` for any file part (`lib/invoice/form-data.ts` 41–45), which is truthy.
- The function then returns `this.post[field + '_data']` unchanged (line 278).

Preview writes that HTML into `iframe.srcdoc` with no sandbox (`lib/invoice-ui/invoice-app.ts` 868). PDF does `page.setContent(html, { waitUntil: "load" })` (`app/api/invoice/pdf/route.ts` 73). Chromium will request remote image URLs. The fallback launcher adds `--no-sandbox` when a local Chrome binary is used (lines 43–46). The primary path downloads a Chromium tarball from GitHub on cold start (lines 33–34). There is no rate limit. `vercel.json` allows 60 seconds and 1024 MB.

The 422 HTML error page inserts `errors` with no encoding (lines 58–61). Current messages are mostly fixed strings, so this is a smaller hole than the image `src`, but it is still the wrong pattern.

Invoices are not stored. That claim in the tool copy matches the code.

`lib/blog/security/safe-url.ts` blocks private IPs for citation URLs. Invoice PDF does not use it.

GST and IFSC lookups build URLs from a validated GSTIN or IFSC, not from a free-form URL. That is acceptable. They have no app-level rate limit, so a enabled GST key can be exhausted.

## Speed test

- `GET /api/speed-test/download` streams up to 25_000_000 bytes (`download/route.ts` 6–12).
- The browser engine uses 4 parallel downloads for about 8 seconds (`lib/speed-test/engine.ts` 8–13).
- `POST /api/speed-test/upload` reads `request.body` until it ends, with no maximum (`upload/route.ts` 7–14).
- Responses are `no-store`. There is no rate limit.

This is a bandwidth-cost bug, not a data-theft bug. The info route returns IP and geo fields to the person running the test (`lib/speed-test/types.ts`). That should be described in the privacy policy.

## AI generation

`POST /api/admin/generate` is not self-authenticated. Limits in `lib/blog/ai/costs.ts` live in a process-local `Map`, default 3 posts/day, 30-second cooldown, and a 2 USD estimate. A new instance starts at zero. `recordGenerationStart` increments before success, which is fine for a single process and useless across processes.

Research text is wrapped as untrusted in `lib/blog/security/source-sanitise.ts`, with a small list of instruction phrases. That reduces prompt injection; it does not remove it. Output is validated with Zod. Articles are saved as drafts. Public rendering uses React text nodes, so a model's HTML is shown as text, not executed.

`redactSecrets` (`lib/blog/ai/provider.ts` 41–46) covers Bearer, `AIza`, and `AQ.` shapes. It does not cover the Cloudflare token prefix. Log lines can still contain that token if a provider echoes it.

## SQL, files, headers, dependencies

SQL: placeholders are used. See check 6. No injection finding.

Media: `FILE_RE` in `lib/blog/media.ts` line 16 rejects `..` and slashes. The route then `readFile`s only that joined path. Traversal was not found. The durability problem is separate: on Vercel, new covers never hit this route; they are data URLs inside SQLite, and the whole database is one KV key with no compare-and-swap (`lib/blog/remote-db.ts` 97–118).

Headers: Vercel added HSTS on the homepage. The app did not add CSP, frame denial, nosniff, or a referrer policy. See check 13.

`npm audit` (network retry): 1 critical, 12 high, 1 moderate. Direct: `next@15.5.29`, `puppeteer-core@24.43.1`, `sharp@0.34.5`. Do not apply the suggested downgrades. `npm ci` was not run.

Browser tools (JSON, Base64, JWT, UUID, hash, image, QR, password, word count, PDF Studio) do not upload their inputs to a RunExe API. There is no analytics SDK in the repo that would send those inputs elsewhere. That statement is about this codebase, not about a browser extension on the user's machine.

## What this audit did not do

- Did not log into production.
- Did not call Testmail, Gemini, Cloudflare, or the invoice PDF endpoint.
- Did not forge a session cookie.
- Did not print or copy secret strings into this report.
- Did not run `npm audit fix`.

Assume the leaked keys are live until rotation is confirmed at each provider.
