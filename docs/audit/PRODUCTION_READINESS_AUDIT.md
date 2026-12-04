# RunExe.tech production readiness audit

Date: 2026-12-03  
Scope: local repository on branch `hitesh-main`, plus passive public HTTPS reads of the live site (home, robots, sitemap, tools, admin redirect, legacy path, privacy, terms).  
Rule: audit only. No application code, dependencies, environment, or production data were changed. Secret values are not printed.

## Verdict

**Not production-ready.**

The public site builds and the live homepage answers over HTTPS, but committed credentials, a default admin password that still matches the shipped database, and a static session secret are critical blockers. Several public APIs can be abused for cost or data access. There is no privacy policy.

### Score (verified checks only)

| Bucket | Count |
| --- | --- |
| Checks in this audit | 51 |
| Not verified (no measurement) | 4 (24 LCP, 25 INP, 26 CLS, 28 contrast) |
| Not applicable | 0 (checkout does not exist; noted inside check 42) |
| Applicable and verified | 47 |
| PASS | 3 |
| PARTIAL | 28 |
| FAIL | 16 |

Strict pass rate: **3 / 47 = 6%**.  
Weighted score (PASS = 1, PARTIAL = 0.5, FAIL = 0): **(3 + 14) / 47 = 36%**.

A partial check is not a pass. Do not treat 36% as "mostly ready."

### Critical blockers (fix before any other feature work)

1. Live AI credentials are committed in `lib/blog/ai/config.ts` as base64 fragments. They decode to a Gemini-like key (53 chars), a 32-hex Cloudflare account id, and a Cloudflare API token (53 chars). Rotate them. Base64 is not protection. Commit `322efc2` said credentials were kept out of git; the obfuscated copies are still tracked.
2. `lib/tempmail/testmail-config.ts` hardcodes the Testmail API key and namespace. `legacy/tools/tempmail-config.php` (tracked) has non-empty credential assignments on lines 7–8. Git history also contains Testmail assignment lines (`059ec1c`, `d277d8c`). Rotate the key.
3. `DEFAULT_ADMIN_PASSWORD` is the same string as `DEFAULT_ADMIN_EMAIL` in `lib/blog/admin-defaults.ts`. The shipped `data/blog.db` (tracked) has one admin row for that email, scrypt hash length 116, and **the default password verifies**. An empty `admin_users` table is seeded with the same password.
4. `DEFAULT_ADMIN_SESSION_SECRET` is a 50-character static string used whenever `BLOG_ADMIN_SECRET` is missing or shorter than 16 characters. Anyone with the source can forge a 7-day admin cookie if production is using the fallback.
5. Admin API handlers do not check the session. Only `middleware.ts` does. That middleware did redirect `https://runexe.tech/admin` to `/admin/login` during this audit, but a middleware-only gate plus a forgeable secret is not an authorization control.

## Commands actually run

| Command | Result |
| --- | --- |
| `npx tsc --noEmit` | Exit 0 |
| `npm run lint` | Exit 1. `next lint` is deprecated. Errors include `@ts-nocheck`, `no-explicit-any`, `no-var` in ported invoice/tempmail scripts, `no-html-link-for-pages`, `no-img-element`. |
| `npm run test:blog` | 28 pass, 0 fail |
| `npm run test:password` | 4 pass, 1 fail (`includes each enabled category` in `lib/password/__tests__/generate.test.ts`). Looks like a probabilistic assertion, not a broken RNG. |
| `npm run test:text` | 4 pass |
| `npm run test:qr` | 10 pass |
| `npm run test:pdf-studio` | 12 pass |
| `npm audit` | Exit 1. 14 advisories: 1 critical, 12 high, 1 moderate. First attempt inside the sandbox returned npm 502; the retry with network succeeded. |
| `npm run build` | Exit 0. Next.js 15.5.29. Lint skipped (`eslint.ignoreDuringBuilds: true`). 136 static pages. Home first-load JS **170 kB**. Shared JS **104 kB**. |
| `npm ci` | **Not run.** The audit was not allowed to install packages. Lockfile is version 3 with 544 package entries. |
| Local DB check | `data/blog.db`: 1 admin, default email present, default password matches, posts = 3 draft + 14 published. Hash value not printed. |
| Passive production reads | See checks 34, 36, 39, 45. A follow-up read of `/api/admin/posts` was not performed. |

Installed versions from the audit tree: `next` 15.5.29, `puppeteer-core` 24.43.1, `sharp` 0.34.5.

`npm audit` suggested fixes that **downgrade** Next to 9.3.3 and puppeteer-core to 22.4.1. Do not run `npm audit fix --force`.

## What was not measured

No Lighthouse, CrUX, WebPageTest, axe, or screen reader pass. No LCP, INP, or CLS numbers are invented here. No Vercel project settings, DNS records, or secret values in the Vercel dashboard were opened. Temp mail was not called, so the live Testmail account was not queried.

---

## Checks 1–51

### 1. Hardcoded secrets

- **Status:** FAIL
- **Severity:** P0
- **Where:** `lib/blog/ai/config.ts` 15–25; `lib/blog/admin-defaults.ts` 7–16; `lib/tempmail/testmail-config.ts` 2–3; `legacy/tools/tempmail-config.php` 7–8; tracked `data/blog.db`; git history of those paths. Also on disk but gitignored: `.env.local`, `lib/blog/ai/config.secrets.ts` (credential-shaped values present, not printed).
- **Evidence:** Pattern scan found packed `unpack([...])` credentials. Local decode classified them only (Gemini-like, 32-hex account id, Cloudflare-token-like). Scanner also found a hardcoded password assignment and a Testmail assignment. `git ls-files` tracks all four source files above plus `data/blog.db`. No `AKIA` keys and no private-key blocks were found.
- **Impact:** Anyone with the repo or its history can spend the Gemini and Cloudflare accounts, read temp-mail inboxes, and forge or log into admin.
- **Fix:** Rotate every affected credential. Delete the built-in secrets. Rewrite or accept that git history stays dirty and treat every old value as public. See `FIX_PLAN.md`.
- **Verify:** `git grep` for `unpack([`, `TESTMAIL_APIKEY = "`, and `DEFAULT_ADMIN_PASSWORD` returns nothing. New keys exist only in the host's secret store. Old keys fail at the provider.

### 2. Environment variables, `NEXT_PUBLIC`, gitignore, rotation

- **Status:** FAIL
- **Severity:** P0
- **Where:** `.gitignore` 1–18; `.env.example`; `lib/blog/ai/config.ts` 35–44; `lib/blog/admin-defaults.ts` 19–22.
- **Evidence:** `.env*.local` and `lib/blog/ai/config.secrets.ts` are ignored. `config.ts`, `testmail-config.ts`, `admin-defaults.ts`, and `data/blog.db` are not. No `NEXT_PUBLIC_` secret usage was found (search of `process.env` in TS/TSX). Env still loses to built-in keys when unset, because `pick(env, builtin)` falls through. `.env.example` tells operators not to put the admin password in env, which keeps the known password as the real bootstrap.
- **Impact:** Production can boot with repo secrets and never notice a missing env var.
- **Fix:** Secrets only from env. Fail startup when they are missing. Ignore and untrack secret files and the live database. Rotate.
- **Verify:** Fresh clone has no usable key. App refuses AI, temp mail, and admin sessions until env is set.

### 3. Authentication on private pages, APIs, and server actions

- **Status:** FAIL
- **Severity:** P0
- **Where:** `middleware.ts` 6–37; `app/api/admin/posts/route.ts`; `app/api/admin/generate/route.ts`; `app/api/admin/posts/[slug]/route.ts`; `app/api/admin/posts/[slug]/cover/route.ts`; `app/api/admin/posts/[slug]/publish/route.ts`; `app/api/admin/login/route.ts`.
- **Evidence:** Middleware is the only session check. Handlers never call `verifySessionToken`. There are no `"use server"` actions. Live `GET /admin` ended at `https://runexe.tech/admin/login?from=%2Fadmin` with `cache-control: private, no-cache, no-store`. Login and logout are intentionally public. The unauthenticated admin API was not requested in the second pass.
- **Impact:** A middleware bypass or a forged cookie (check 1 and 11) reaches generate, publish, and the full post database with no second check.
- **Fix:** Call `verifySessionToken` at the start of every admin handler and admin server page. Keep middleware as a duplicate gate.
- **Verify:** Handler unit test returns 401 with no cookie even if middleware is skipped. Forged token using the old fallback secret is rejected.

### 4. Server-side authorization

- **Status:** FAIL
- **Severity:** P1
- **Where:** `lib/blog/admin-users.ts` 10–16 and 100–110; admin routes listed in check 3.
- **Evidence:** Roles `admin` and `editor` exist, but no handler checks `role`. Any valid session can publish, delete, and run paid AI. `adminAuthConfigError()` always returns null.
- **Impact:** There is no least privilege. Combined with check 3, one cookie is full control.
- **Fix:** Load the user from SQLite on each sensitive action and reject unknown or disabled users. Do not trust the email inside the cookie alone.
- **Verify:** A session for a removed user gets 401. An editor cannot publish if that split is required.

### 5. IDOR (ids, slugs, inbox tags)

- **Status:** FAIL
- **Severity:** P1
- **Where:** `app/api/tempmail/route.ts` 109–131; `lib/blog/posts.ts` 21–29 and 56–59; `app/blog/[slug]/page.tsx` 35–37.
- **Evidence:** Temp mail `action=inbox` forwards any `tag` to Testmail with the server API key. Tags are not tied to the browser that created them. Generate uses `randomBytes(3)` (24 bits) at line 99. Public blog reads use `queryPublishedPostBySlug` (drafts excluded). Admin slug routes return any post once the caller is authenticated, which is correct for a single-tenant admin and is not a second IDOR. Live Testmail was not queried.
- **Impact:** Knowing or guessing a tag reads that inbox, including reset links users may have received. 24-bit tags are brute-forceable when rate limits are per-instance (check 12).
- **Fix:** 128-bit tags, HMAC-bind the tag to an HttpOnly cookie, reject unbound tags, and stop returning the provider `raw` object.
- **Verify:** Inbox for a tag created in another browser returns 404. A six-hex guess is rate limited globally.

### 6. SQL injection

- **Status:** PASS
- **Severity:** P3
- **Where:** `lib/blog/db.ts` 238–248, 411–441, 475–556; `lib/blog/admin-users.ts` 39–79.
- **Evidence:** User values are bound with `?`. `updateGenerationRun` interpolates column names only from a fixed map in source, then binds values. `db.exec` is limited to the constant schema and `COUNT(*)` / `PRAGMA` queries.
- **Impact:** No SQL injection found in the blog database layer.
- **Fix:** Keep the column map closed. Do not pass request strings into `db.exec`.
- **Verify:** Existing blog tests plus a review that every new `db.run` uses placeholders.

### 7. XSS and HTML rendering

- **Status:** FAIL
- **Severity:** P1
- **Where:** `lib/tempmail/tempmail-app.ts` 279–293; `lib/invoice/invoice-build.ts` 221–278; `lib/invoice/render-invoice.ts` 300–313; `app/api/invoice/pdf/route.ts` 58–73; `lib/invoice-ui/invoice-app.ts` 867–868; `components/blog/ArticleView.tsx` 12–16 and 127; `components/seo/JsonLd.tsx` 21.
- **Evidence:** Email HTML is assigned to `innerHTML` with no sanitizer (`innerBody = e.html`). Text parts are escaped. Invoice text uses `e()`, but logo and signature are inserted into `src="${...}"` without `e()`. `image()` validates a data-URL prefix only in the branch with no file part. The form parser stores an uploaded file as a truthy empty `ArrayBuffer` (`lib/invoice/form-data.ts` 41–45), so a dummy file skips the prefix check and returns `logo_data` / `signature_data` unchanged. Preview assigns that HTML to `iframe.srcdoc` with no `sandbox`. PDF generation passes the same HTML to Puppeteer `setContent` with `waitUntil: "load"`. Blog body is rendered as React text, which escapes HTML. JSON-LD uses `dangerouslySetInnerHTML` for server-built JSON. Home and tool shells inject static HTML strings.
- **Impact:** A remote caller can put an external URL or markup into the PDF renderer (see RunExe invoice note). Temp-mail HTML is scriptable in the page that opens the message.
- **Fix:** Sanitize or iframe-sandbox mail HTML. Allow only `data:image/png` and `data:image/jpeg` after re-encoding. Escape the PDF error list. Set Puppeteer to block all network requests.
- **Verify:** A `logo_data` of `https://example.com/x` and a dummy file part produces no outbound request and no broken-out attribute. A mail body `<script>` does not run.

### 8. Server-side validation, limits, malformed input

- **Status:** FAIL
- **Severity:** P1
- **Where:** `lib/blog/validate.ts` (used by admin posts); `app/api/admin/generate/route.ts` 8 and 32–50; `lib/pdf-studio/validate.ts` 31–49; `app/api/speed-test/upload/route.ts` 3–14; `app/api/admin/login/route.ts` 19–22; `app/api/invoice/pdf/route.ts` 51–73.
- **Evidence:** Blog posts go through `parseBlogPost`. AI fields are length-capped. PDF bytes are capped at 80 MB and checked for `%PDF` in the browser. Login only checks non-empty password (no max length before scrypt). Speed-test upload reads the body with no byte cap. Invoice PDF has no body-size cap before Chromium starts. Temp-mail tag is not matched to a safe pattern.
- **Impact:** Large uploads and large passwords can exhaust a serverless instance. Malformed temp-mail tags are forwarded upstream.
- **Fix:** Cap login passwords (for example 128), cap upload bodies, cap invoice multipart size, and reject tags that are not the expected token format.
- **Verify:** A 100 MB upload returns 413 without buffering it all. A 1 MB password returns 400 before scrypt.

### 9. File type, size, names, path traversal, storage

- **Status:** PARTIAL
- **Severity:** P1
- **Where:** `lib/blog/media.ts` 16–47; `app/media/blog/[file]/route.ts` 6–17; `lib/pdf-studio/constants.ts` 3–5; `lib/image/constants.ts` 1–8; `lib/invoice/invoice-build.ts` 23 and 221–278.
- **Evidence:** Media names must match `^[a-z0-9]+(?:-[a-z0-9]+)*\.(jpg|png|webp)$` before `path.join`. That blocks traversal. On Vercel, `saveCover` does not write a file; it returns a `data:` URL stored in SQLite (lines 38–41). Existing files under `data/blog-media` are traced into the deployment (`next.config.ts` 12–17) and served with `nosniff` and a one-year public cache. Invoice image checks are bypassed as in check 7. PDF magic-byte check is client-side only. Image compressor allows jpeg/png/webp up to 25 MB in the browser.
- **Impact:** Path traversal on the media route was not found. New covers on Vercel live inside the database blob and can push Cloudflare KV toward its value size limit. Invoice uploads are not a reliable type gate.
- **Fix:** Store covers in object storage with a random name. Re-encode invoice images and drop the raw data URL. Keep the media filename regex.
- **Verify:** `../` and encoded slashes 404. A new cover still loads after a cold start on another instance. A non-image `logo_data` is rejected even if a file part is present.

### 10. CORS

- **Status:** FAIL
- **Severity:** P1
- **Where:** `app/api/tempmail/route.ts` 6–9 and 52–53.
- **Evidence:** `Access-Control-Allow-Origin: *` on GET, POST, and OPTIONS. No other route sets CORS. Admin routes rely on same-origin plus `SameSite=Lax`.
- **Impact:** Any website can call the temp-mail API and spend the Testmail quota, or read a tag it knows.
- **Fix:** Remove CORS, or allow only `https://runexe.tech`.
- **Verify:** A browser page on another origin cannot read `/api/tempmail`.

### 11. Cookies and session invalidation

- **Status:** PARTIAL
- **Severity:** P1
- **Where:** `lib/blog/admin-auth.ts` 10 and 59–76; `lib/blog/admin-session.ts` 39–57; `app/api/admin/logout/route.ts`.
- **Evidence:** Cookie `blog_admin_session` is HttpOnly, `SameSite=Lax`, `Path=/`, max-age 7 days. `Secure` is set only when `NODE_ENV === "production"`. Signature compare uses `timingSafeEqual`. There is no server-side session row. Logout clears the cookie only. A stolen token stays valid until `exp`. The signing secret falls back to the committed string (check 1).
- **Impact:** Logout does not revoke a copied token. If the fallback secret is live, cookies can be minted offline.
- **Fix:** Require a long random `BLOG_ADMIN_SECRET`. Store a session id and delete it on logout and password change. Shorten the lifetime.
- **Verify:** After logout, the old token returns 401. Changing the secret invalidates old cookies.

### 12. Distributed rate limiting

- **Status:** FAIL
- **Severity:** P1
- **Where:** `lib/tempmail/rate-limit.ts` 1–3 and 39–66; `lib/blog/ai/costs.ts` 11 and 42–57; `app/api/admin/login/route.ts`; `app/api/speed-test/upload/route.ts`; `app/api/invoice/pdf/route.ts`.
- **Evidence:** Temp-mail limits are an in-memory `Map` (10 generates/hour, 40 inbox/minute). The file says they are per instance, not global. Client IP is the first `X-Forwarded-For` hop (`app/api/tempmail/route.ts` 19–24), which callers can spoof if the platform appends rather than replaces. AI daily caps are also in-memory and reset on a cold start. Login, invoice PDF, GST lookup, and speed test have no app-level limiter. Login then runs scrypt.
- **Impact:** Attackers can burn Testmail, Gemini, Cloudflare, and Chromium concurrency, and can guess admin passwords across instances.
- **Fix:** Use a shared store (Vercel firewall, Cloudflare rate limits, or KV/Upstash) keyed by a platform-provided IP, not the raw left-most forwarded header. Add limits on login, PDF, and speed test.
- **Verify:** Two serverless instances share one counter. A spoofed `X-Forwarded-For` does not reset it. Login locks out after a small number of failures.

### 13. Security headers and CSRF

- **Status:** PARTIAL
- **Severity:** P1
- **Where:** `next.config.ts` 22–28; live response headers from `https://runexe.tech/`.
- **Evidence:** App code only adds `X-Robots-Tag: noindex, nofollow` on `/api/:path*`. Live homepage returned `strict-transport-security: max-age=63072000` and `server: Vercel`. It did **not** return `content-security-policy`, `x-frame-options`, `x-content-type-options`, `referrer-policy`, or `permissions-policy`. No CSRF token is issued. `SameSite=Lax` blocks cross-site cookie attachment on POST fetches, which covers cookie CSRF for admin mutations, not login CSRF and not the CORS-open temp-mail API. The media route sets `nosniff` for covers only.
- **Impact:** The site can be framed. There is no CSP if an XSS lands. Clickjacking of the admin login is possible.
- **Fix:** Add a CSP that fits Next.js, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` or `frame-ancestors 'none'`, `Referrer-Policy: strict-origin-when-cross-origin`, and a tight Permissions-Policy. Keep HSTS.
- **Verify:** Response headers on `/`, `/tools/invoice`, and `/admin/login` include those names. The site still renders.

### 14. Dependency authenticity and install scripts

- **Status:** PARTIAL
- **Severity:** P2
- **Where:** `package.json` `scripts`; `package-lock.json` `lockfileVersion` 3, 544 packages.
- **Evidence:** Root scripts are only `dev`, `build`, `start`, `lint`, `seed:blog`, `update-geoip`, and `test:*`. No `preinstall` or `postinstall` in the root package. The lockfile was not diffed package-by-package against the npm registry, and `npm ci` was not run.
- **Impact:** No unexpected root install hook was found. Registry tampering was not proven or disproven.
- **Fix:** Run `npm ci` in CI from a clean cache and fail on lockfile drift. Review new packages before adding them.
- **Verify:** CI log shows `npm ci` with zero `node_modules` present at start.

### 15. `npm audit`

- **Status:** FAIL
- **Severity:** P2
- **Where:** Lockfile tree. Direct packages called out by npm: `next` 15.5.29 (moderate, via PostCSS), `puppeteer-core` 24.43.1 (high), `sharp` 0.34.5 (high, libvips/libheif/librsvg ranges below 0.35.x).
- **Evidence:** `npm audit` reported critical 1, high 12, moderate 1, total 14. Critical is transitive `cross-spawn` 7.0.0–7.0.6 (Windows batch injection). High transitive items include `postcss` (<=8.5.22), `minimatch`, `basic-ftp`, `extract-zip`, and a transitive `zod` below 4.6.6 (the app's own dependency is `zod` ^4.6.7). Suggested "fix available" targets include downgrades and are not safe to apply blindly.
- **Impact:** `sharp` processes cover images. `puppeteer-core` renders untrusted invoice HTML, so bugs in that toolchain matter more than a Windows-only spawn bug on Vercel.
- **Fix:** Upgrade `sharp` to a patched 0.35.x after reading the changelog. Upgrade `puppeteer-core` forward, not backward. Wait for a Next.js release that bumps PostCSS, or track the advisory. Re-run `npm audit`. Do not use `--force`.
- **Verify:** `npm audit` no longer lists `sharp` below the patched range. PDF generation still works.

### 16. Lockfile and reproducible install

- **Status:** PARTIAL
- **Severity:** P2
- **Where:** `package-lock.json` (lockfileVersion 3).
- **Evidence:** The lockfile exists and `npm run build` succeeded with the installed tree. `npm ci` was not executed.
- **Impact:** Reproducible installs are likely but not proven in this audit.
- **Fix:** Add CI that runs `npm ci`, `tsc`, `lint`, tests, and `build`.
- **Verify:** A second machine with an empty `node_modules` matches the lockfile and builds.

### 17. Unused code

- **Status:** PARTIAL
- **Severity:** P3
- **Where:** Lint output for `lib/blog/admin-auth.ts` 6, `lib/blog/admin-users.ts` 109, `lib/home/runexe-home.ts` 16, `lib/invoice/render-invoice.ts` 6, `lib/qr/payloads.ts` 18, `lib/speed-test/engine.ts` 1, `lib/password/__tests__/generate.test.ts` 4.
- **Evidence:** `npm run lint` reported unused imports, unused vars, and an unused `SESSION_COOKIE` import. No full dead-code graph was generated. `three` is described in `README.md` but there is no `three` import and it is not a dependency.
- **Impact:** Noise and a misleading README. Not a runtime outage by itself.
- **Fix:** Clear the lint unused-var errors. Update the README so it does not claim Three.js.
- **Verify:** `npm run lint` reports zero unused-var warnings.

### 18. Duplicated logic

- **Status:** PARTIAL
- **Severity:** P3
- **Where:** `lib/invoice-ui/invoice-app.ts` and `tools/invoice/app.js` and `legacy/tools/invoice/app.js`; `lib/tempmail/tempmail-app.ts` and `tools/tempmail.html` and `legacy/tools/tempmail.html`; `lib/home/runexe-home.ts` and `index.html` / `legacy/index.html`.
- **Evidence:** The Next.js app keeps large copied client scripts beside legacy and `tools/` copies. Behavior can drift. The live invoice and temp-mail UIs are the copies under `lib/`.
- **Impact:** A security fix in one copy can be missed in another. Legacy is not the served app (check RunExe legacy note) but it is still a place people edit.
- **Fix:** Treat `lib/` as the only implementation. Archive `legacy/` outside the deploy repo when you are ready.
- **Verify:** One invoice renderer and one temp-mail client remain.

### 19. Deep nesting / early returns

- **Status:** PARTIAL
- **Severity:** P3
- **Where:** `lib/invoice/invoice-build.ts` (large `assemble`), `lib/tempmail/tempmail-app.ts`, `lib/blog/ai/orchestrator.ts`.
- **Evidence:** These files are long and branch-heavy. This audit did not rewrite them and did not count cyclomatic complexity with a tool.
- **Impact:** Reviewers miss branches such as the invoice image bypass.
- **Fix:** Split only when you touch the file for a security fix. Do not refactor for style in the same change as a secret rotation.
- **Verify:** The image() function is small enough that the data-URL rule is obvious.

### 20. Unclear names

- **Status:** PARTIAL
- **Severity:** P3
- **Where:** `lib/tempmail/tempmail-app.ts` (`el`, `pc`, `d`, `e`); `lib/invoice-ui/invoice-app.ts`.
- **Evidence:** Ported scripts keep single-letter DOM variables. Newer React tools (password, QR, PDF studio) use clearer names.
- **Impact:** Slows review of the XSS paths.
- **Fix:** Rename while sanitizing the mail renderer. Not a standalone release blocker.
- **Verify:** The mail open path reads as "sanitize then render" without a decoder ring.

### 21. TypeScript `any`, assertions, missing types

- **Status:** FAIL
- **Severity:** P2
- **Where:** `lib/tempmail/tempmail-app.ts` 1; `lib/invoice-ui/invoice-app.ts` 1; `lib/home/runexe-home.ts` 1; `lib/site/site-chrome.ts` 1; `lib/image/compress.worker.ts` 1; `lib/invoice/form-data.ts` 7; `lib/invoice/invoice-build.ts` 139; `lib/invoice/gst-lookup.ts` 45; `lib/invoice/geo.ts` 12–22; `lib/invoice/lookup.ts` 71.
- **Evidence:** `@ts-nocheck` on the largest client scripts. `no-explicit-any` errors in invoice code. `npx tsc --noEmit` still exited 0 because nocheck files are skipped and the other files typecheck.
- **Impact:** The compiler does not protect the invoice and temp-mail clients, which are the XSS-sensitive files.
- **Fix:** Remove `@ts-nocheck` in slices. Type `PostData` instead of an index signature of `any`.
- **Verify:** `tsc` and `lint` both pass with nocheck gone from those files.

### 22. AI generation safety

- **Status:** PARTIAL
- **Severity:** P1
- **Where:** `lib/blog/ai/orchestrator.ts`; `lib/blog/ai/research.ts`; `lib/blog/security/source-sanitise.ts`; `lib/blog/ai/fact-check.ts`; `lib/blog/ai/costs.ts`; `app/api/admin/generate/route.ts` 23–24.
- **Evidence:** Pipeline is research, write, fact-check, cover, then save a draft (not auto-publish). Zod schemas and a URL allowlist exist (`lib/blog/security/safe-url.ts`, tests pass). Prompt-injection defense is a short regex plus a delimiter. Research may continue as `partial`. Quotas are in-memory (check 12). Topic text from the admin is passed into the model. Render path is React text (check 7), so model HTML is not executed as HTML. Facts can still be wrong; this audit did not grade published articles for truth.
- **Impact:** A compromised admin, or a forged session, can spend the AI budget and publish later. Injection from a topic string is only lightly filtered. Readers can still see a wrong draft if a human publishes it.
- **Fix:** Shared quotas, require the admin session inside the handler, keep human publish, and surface `qualityStatus` / warnings in the editor before publish is enabled.
- **Verify:** Generate without a cookie is 401. A sixth generation in one day is 429 on every instance. A draft with `qualityStatus: failed` cannot be published without an explicit override.

### 23. Image optimization

- **Status:** PARTIAL
- **Severity:** P2
- **Where:** No `next/image` imports in the repo. Lint warnings in `components/site/SiteChrome.tsx` 77–78, `SiteFooter.tsx` 34–35, image compressor previews, PDF page sidebar.
- **Evidence:** Logos and content images use `<img>`. Blog covers can be `data:` URLs (check 9), which skip the image optimizer. Open Graph images are generated routes. No responsive `srcset` audit was completed file by file.
- **Impact:** Heavier downloads and a weaker LCP on the home page. Not measured (check 24).
- **Fix:** Use `next/image` for static logos and blog covers that are real URLs. Do not put multi-megabyte data URLs in `<img>`.
- **Verify:** Home HTML contains sized images and no giant data-URL covers above the fold.

### 24. LCP <= 2.5 s

- **Status:** NOT VERIFIED
- **Severity:** P2
- **Where:** Home route build output: 15.8 kB route JS, 170 kB first-load JS.
- **Evidence:** No lab or field LCP was collected. Bundle size is not LCP.
- **Impact:** Unknown.
- **Fix:** Run Lighthouse mobile on `/` after the P0 fixes. Do not block the secret rotation on this number.
- **Verify:** Field LCP p75 <= 2.5 s, or a documented lab run with URL, device, and throttling.

### 25. INP <= 200 ms

- **Status:** NOT VERIFIED
- **Severity:** P2
- **Where:** Home uses GSAP and Lenis (`lib/home/runexe-home.ts` 2–3). PDF Studio and the image compressor are the heavy interactions.
- **Evidence:** No field INP (CrUX) and no lab interaction trace.
- **Impact:** Unknown. Long main-thread work is plausible on the home intro and on PDF export.
- **Fix:** Measure after launch. Keep PDF work in workers where it already is.
- **Verify:** CrUX or RUM INP p75 <= 200 ms on `/` and `/tools/pdf-editor`.

### 26. CLS <= 0.1

- **Status:** NOT VERIFIED
- **Severity:** P2
- **Where:** Logo `<img>` tags include `width` and `height` in `SiteFooter.tsx` 34–35. Home markup is an HTML string.
- **Evidence:** No layout-shift trace.
- **Impact:** Unknown.
- **Fix:** Measure. Reserve space for hero and cover images.
- **Verify:** Lab CLS <= 0.1 on `/` and a blog article.

### 27. Caching, bundle, compression, minification, animation

- **Status:** PARTIAL
- **Severity:** P2
- **Where:** `next.config.ts`; build output; live `cache-control` headers; `lib/blog/media.ts` 24; `app/api/speed-test/download/route.ts` 29–34.
- **Evidence:** Production build minifies (Next compiler). Home first load 170 kB. PDF tool route first load is 108 kB in the route table, so pdf.js/konva are not all in the home bundle. Live `/` and `/tools` used `public, max-age=0, must-revalidate`. Live `/admin` final response used `private, no-cache, no-store`. Cover files, when served from disk, use `public, max-age=31536000, immutable`. Speed-test download sets `no-store`. No `content-encoding` was recorded because the audit client did not send `Accept-Encoding`. GSAP and Lenis run on the home script. Three.js is not in the code. Private admin HTML was not publicly cached in the observed response.
- **Impact:** Caching policy for public HTML is safe (revalidate). Animation cost is unmeasured. Compression was not proven.
- **Fix:** Confirm Brotli at the CDN. Keep `private`/`no-store` on admin and invoice/temp-mail responses. Avoid caching `/api/admin/*`.
- **Verify:** `curl -H 'Accept-Encoding: br' -D-` shows `content-encoding: br` on `/`. Admin and invoice responses stay `private` or `no-store`.

### 28. Color contrast

- **Status:** NOT VERIFIED
- **Severity:** P2
- **Where:** `styles/*.css`. Crimson-on-dark pairs are used widely and were not computed.
- **Evidence:** No contrast calculator run and no browser sample of computed colors.
- **Impact:** Unknown. Do not mark this as a pass.
- **Fix:** Check 4.5:1 for body text and 3:1 for large text in both themes.
- **Verify:** A recorded axe or contrast report for home, a tool, the blog, and admin login.

### 29. Keyboard, focus, dialogs

- **Status:** PARTIAL
- **Severity:** P2
- **Where:** Search for `aria-modal`, `focus-trap`, and `role="dialog"` in TSX found no dialog focus trap. Admin login is a normal form (`components/admin/LoginForm.tsx`).
- **Evidence:** No keyboard walk was done in a browser. PDF Studio and the invoice UI are custom widgets (canvas, legacy DOM) and are the likely failures.
- **Impact:** Keyboard users may be unable to operate PDF tools or the invoice preview. Not demonstrated live.
- **Fix:** After the security fixes, tab through each tool and add visible `:focus-visible` plus a trap only where a real dialog exists.
- **Verify:** Manual checklist in `TEST_CHECKLIST.md`.

### 30. Form labels and errors

- **Status:** PARTIAL
- **Severity:** P2
- **Where:** `components/admin/LoginForm.tsx` 79–110; `components/admin/GenerateWithAi.tsx` 147–232; `components/blog/NewsletterForm.tsx` 17–28; `components/blog/BlogExplorer.tsx` 57.
- **Evidence:** Admin login, AI form, newsletter, and blog search have associated labels. Newsletter errors are not real (the form never sends). Invoice fields live in an HTML string and were not exhaustively checked for `label for`.
- **Impact:** Admin login is in better shape than the legacy invoice form. Newsletter tells the user they subscribed when nothing was stored.
- **Fix:** Label every invoice control. Remove or implement the newsletter. Tie invoice validation messages to the fields.
- **Verify:** Browser accessibility tree shows a name for each control. Newsletter does not claim success until a real subscribe exists.

### 31. Alt text

- **Status:** PARTIAL
- **Severity:** P2
- **Where:** `components/site/SiteFooter.tsx` 34–35; `components/blog/ArticleView.tsx` 97–98.
- **Evidence:** Light logo has alt text. Dark logo is `alt=""` and `aria-hidden`, which is appropriate for a duplicate. Blog covers use `coverAlt`. Tool icons and home HTML images were not all reviewed.
- **Impact:** Some decorative treatment is correct. Missing alts elsewhere are possible.
- **Fix:** Require `coverAlt` before publish. Audit home `<img>` tags.
- **Verify:** Every informative image has alt text. Duplicates stay empty.

### 32. Headings and semantics

- **Status:** PARTIAL
- **Severity:** P3
- **Where:** `components/blog/ArticleView.tsx` 80 (`h1`); `app/tools/page.tsx` 48 (`h1`); `components/blog/BlogArticleSections.tsx` 31 (`h2`).
- **Evidence:** Blog and tools directory use one visible `h1` in the React tree. The home page is a large HTML string (`lib/home/home-body.html`) and its heading order was not parsed in a browser. Footer "Company" is a `<p class="sf-head">`, not a heading, inside a `<nav>`.
- **Impact:** Blog structure looks usable. Home outline is unconfirmed.
- **Fix:** Check the home outline when you next edit that HTML.
- **Verify:** One `h1` per page, no skipped levels, in the accessibility tree.

### 33. Automated accessibility and screen readers

- **Status:** PARTIAL
- **Severity:** P2
- **Where:** `eslint.config.mjs` extends `next/core-web-vitals` (includes jsx-a11y). Lint run did not complete clean, and the failure list was dominated by non-a11y rules.
- **Evidence:** No axe, pa11y, or VoiceOver/NVDA pass.
- **Impact:** Regressions in names, roles, and contrast can ship. Build already skips lint.
- **Fix:** Make lint blocking. Add an axe run on `/`, `/tools/invoice`, `/blog`, and `/admin/login`.
- **Verify:** `TEST_CHECKLIST.md` screen-reader section signed off.

### 34. Indexable public pages, non-indexable private pages

- **Status:** PASS
- **Severity:** P3
- **Where:** `app/layout.tsx` 36–39; `app/admin/layout.tsx` 9–10; `app/robots.ts` 24; `next.config.ts` 24–27.
- **Evidence:** Public layout allows index. Admin layout sets `robots: { index: false, follow: false }`. `robots.ts` disallows `/api/` and `/admin`. Live `https://runexe.tech/robots.txt` contained those Disallow lines. Live `/admin` ended on the login URL. API routes send `X-Robots-Tag: noindex` from config. `www` also serves the site (check 46); that is a duplicate-host issue, not a private-page index issue.
- **Impact:** Private admin URLs are disallowed and marked noindex in code. This does not fix the auth bypass risk.
- **Fix:** Keep the disallow list when routes are added. Add `X-Robots-Tag` on the login HTML response as a backup.
- **Verify:** Search Console shows no indexed `/admin` URLs. A new private route is added to robots and metadata together.

### 35. Sitemap and canonical URLs

- **Status:** PARTIAL
- **Severity:** P2
- **Where:** `app/sitemap.ts` 12–54; `lib/seo/site.ts` 3 and 251–263; live `https://runexe.tech/sitemap.xml`.
- **Evidence:** Sitemap source lists `/`, `/projects`, `/tools`, `/blog`, published posts, tool paths, and the SEO landing slugs. It does not list `/admin`. Live sitemap started with `<loc>https://runexe.tech/</loc>`. Every loc was not fetched. `pageMetadata` sets `alternates.canonical` to a path; `metadataBase` is `https://runexe.tech`, so canonicals should be absolute on the apex host. `www.runexe.tech` returned 200 and did not redirect.
- **Impact:** Both hosts can be indexed even if canonicals point at the apex. A broken landing URL would not have been caught.
- **Fix:** Redirect `www` to the apex with a 301. Crawl the sitemap and fail CI on non-200 locs.
- **Verify:** One host returns 200. The other returns 301. Every sitemap loc returns 200 and a canonical on `https://runexe.tech`.

### 36. robots.txt and sitemap declaration

- **Status:** PASS
- **Severity:** P3
- **Where:** `app/robots.ts` 23–28; live robots body.
- **Evidence:** Live file includes `Allow: /`, `Disallow: /api/`, `Disallow: /admin`, and a sitemap URL on `https://runexe.tech/sitemap.xml` (the declaration is in source line 27; the live body sample was truncated before the Sitemap line, and the sitemap URL itself returned 200). Named AI crawlers are given the same allow/disallow as `*`, on purpose.
- **Impact:** Crawlers are told to index the public site and skip admin and API. Training crawlers are allowed. That is a product choice, not an accident in the code comments (`app/robots.ts` 4–6).
- **Fix:** If you do not want model-training crawlers, remove `GPTBot`, `Google-Extended`, `ClaudeBot`, and `CCBot` from the allow list and disallow them.
- **Verify:** robots.txt contains `Sitemap: https://runexe.tech/sitemap.xml` and does not allow `/admin`.

### 37. Unique titles and meta descriptions

- **Status:** PARTIAL
- **Severity:** P2
- **Where:** `lib/seo/site.ts` `pageMetadata`; `app/blog/[slug]/page.tsx` 17–22; `lib/password/length-landings.ts` 9–16; `lib/pdf-studio/landing-meta.ts`.
- **Evidence:** Tool and landing helpers build distinct titles (password lengths, PDF verbs, image target sizes). Blog uses `seoTitle` or `title | RunExe Blog`, and `metaDescription` or excerpt. This audit did not diff all 136 built pages for duplicate title strings. Password and PDF landings share a tool UI with a different H1, which is a thin-content risk (check 38).
- **Fix:** Add a build step that fails on duplicate `<title>` or empty descriptions.
- **Verify:** A title inventory has no duplicates and no description shorter than a stated minimum.

### 38. Canonical, Open Graph, duplicates, structured data

- **Status:** PARTIAL
- **Severity:** P2
- **Where:** `lib/seo/site.ts` 251–268; `app/page.tsx` JSON-LD; `app/blog/[slug]/page.tsx` 41–63; `app/tools/page.tsx` 21–38.
- **Evidence:** `pageMetadata` sets canonical, Open Graph, and Twitter title/description. Home, tools, and articles emit JSON-LD. Rich Results was not run. `www` vs apex is duplicate content until the redirect exists. SEO landings for password length and PDF verbs are query-variant pages with real headings and FAQs in source, not empty doorways, but they reuse one app. That is acceptable only if the copy stays specific. Google site-verification tokens are public in `app/layout.tsx` 48 (these are verification tokens, not API secrets).
- **Impact:** Sharing cards exist in code. Duplicate host and unvalidated JSON-LD remain.
- **Fix:** 301 www to apex. Validate a sample of JSON-LD. Keep landing copy unique per slug.
- **Verify:** View source on a password landing and a PDF landing shows a self-referencing canonical and a unique description. `www` does not return 200.

### 39. Privacy policy and data-handling claims

- **Status:** FAIL
- **Severity:** P1
- **Where:** No `app/privacy` route. Live `https://runexe.tech/privacy` returned 404. Footer has no privacy link (`components/site/SiteFooter.tsx` 3–10). Invoice copy in `app/tools/invoice/page.tsx` 64 says the server renders the PDF and does not store invoices. `components/blog/NewsletterForm.tsx` 26–28 says "Subscribed!" while `onSubmit` only resets the form.
- **Evidence:** The product processes invoice personal data, temporary email content, and speed-test IPs, and it sets an admin cookie. There is no policy page. The newsletter success message is false.
- **Impact:** Users are not told what is processed, for how long, or who the processors are (Vercel, Testmail, RapidAPI if GST is on, Gemini, Cloudflare). The newsletter claim is deceptive.
- **Fix:** Publish a policy that matches the code. Remove the fake subscribe state until a real list exists.
- **Verify:** `/privacy` returns 200, is linked in the footer, and describes invoice, temp mail, speed test, admin cookies, and AI drafts. Newsletter does not claim success.

### 40. Cookies, analytics, consent

- **Status:** PARTIAL
- **Severity:** P2
- **Where:** `lib/blog/admin-auth.ts` 59–66. Repo search found no gtag, GTM, Plausible, PostHog, Sentry, or Vercel Analytics imports.
- **Evidence:** The only cookie set by application code is the admin session cookie, which is strictly necessary for that tool. No analytics cookie was found in source. Theme preference may use `localStorage` via the theme script; that is not a cookie. Jurisdiction: the site publishes Indian phone numbers and also serves a global audience, so India's DPDP Act and GDPR can both matter. A consent banner is not required for a strictly necessary admin cookie, and it is not a substitute for a privacy notice.
- **Impact:** Analytics consent looks unnecessary today. Shipping a tracker later without a banner would be a regression. The missing privacy notice is check 39.
- **Fix:** Keep analytics out until the policy and, if needed, a banner exist. Document the admin cookie.
- **Verify:** Browser devtools on a public page show no non-essential cookies. Admin cookie is HttpOnly and only appears after login.

### 41. Terms of service and tool disclaimers

- **Status:** FAIL
- **Severity:** P2
- **Where:** No terms route. Live `/terms` returned 404. Disclaimers that do exist: JWT page `app/tools/jwt-decoder/page.tsx` 36 and 44–45 and `components/tools/JwtDecoderApp.tsx` 225; PDF signature copy in `lib/pdf-studio/tool-content.ts` 35–36 and 168; whiteout warning in `components/tools/PdfStudio/Workspace/Workspace.tsx` 84–86; invoice storage sentence in `app/tools/invoice/page.tsx` 64. The Next temp-mail page does not repeat the legacy "lawful use only" text found in `legacy/tools/tempmail.html`.
- **Evidence:** There is no terms page and no liability language for generated invoices, AI articles, or temp mail.
- **Impact:** Weak position if a generated invoice, a decoded token, or a disposable inbox is misused. Users are not given a single set of tool rules.
- **Fix:** Add terms plus short on-page notes: invoices are not legal or tax advice, temp mail is for testing, JWT decode is not verification, whiteout is not redaction, speed-test numbers are approximate.
- **Verify:** `/terms` is linked from the footer and from temp mail, invoice, JWT, and PDF studio.

### 42. Smoke tests

- **Status:** PARTIAL
- **Severity:** P2
- **Where:** Route list from `npm run build`. Live GET `/` and `/tools` returned 200. Live `/admin` ended on the login page. Contact is a `mailto:` link in `lib/home/home-body.html` 694, not a form. No checkout route exists.
- **Evidence:** Unit tests cover blog validation, password RNG (one flaky assertion), text counts, QR payloads, and PDF helpers. They do not open the 13 tools in a browser. Invoice PDF, temp mail, speed test, and admin login were not exercised end to end, on purpose, so production data and the live Testmail key were not touched.
- **Impact:** A broken client script can ship while unit tests stay green. Build output shows the routes exist.
- **Fix:** Add the checklist in `TEST_CHECKLIST.md` to CI as far as it can run offline, and run the rest against a staging project.
- **Verify:** Each tool completes one happy path on staging. Checkout remains N/A.

### 43. Production build, TypeScript, lint, tests

- **Status:** PARTIAL
- **Severity:** P1
- **Where:** `next.config.ts` 4–8.
- **Evidence:** `tsc --noEmit` exit 0. `npm run build` exit 0 and **skipped lint**. `npm run lint` exit 1. Password suite exit 1 on one assertion. Other test scripts passed. Because lint is ignored during build, Vercel can deploy a tree that fails lint.
- **Impact:** Type safety of nocheck files is already weak (check 21). The deploy gate does not include lint or tests.
- **Fix:** Set `ignoreDuringBuilds` to false after lint is clean. Run tests in CI.
- **Verify:** A lint error fails `next build`. CI is red on the current password test until it is made deterministic.

### 44. Usability checks

- **Status:** PARTIAL
- **Severity:** P2
- **Where:** `components/blog/NewsletterForm.tsx` 10–28; contact mailto; tool privacy lines on password, word counter, image compressor, and PDF studio.
- **Evidence:** No moderated usability session. Code review shows the newsletter confirms a subscription that does not happen. Contact depends on the visitor's mail client. Browser-tool privacy lines match the architecture for those tools.
- **Impact:** Users can believe they joined a mailing list.
- **Fix:** Remove the false confirmation. Run the manual passes in `TEST_CHECKLIST.md`.
- **Verify:** A person who is not the author can finish invoice, temp mail, and one PDF action without help.

### 45. HTTPS and redirects

- **Status:** PARTIAL
- **Severity:** P1
- **Where:** Live responses; `next.config.ts` 30–34 (only `.html` to clean URLs).
- **Evidence:** `https://runexe.tech/` returned 200 with HSTS `max-age=63072000`. `https://www.runexe.tech/` also returned 200 and did not redirect to the apex. HTTP-to-HTTPS was not separately requested. `.html` redirects exist in Next config. `https://runexe.tech/legacy/index.html` returned 404.
- **Impact:** Two public origins. HSTS on the responses that were seen is good. Host canonicalization is missing.
- **Fix:** In Vercel, redirect `www` and any preview host that should not be indexed to `https://runexe.tech`. Keep HSTS.
- **Verify:** `www` returns 301 to the apex. HTTP returns 301 or 308 to HTTPS.

### 46. Domain, DNS, canonical host

- **Status:** PARTIAL
- **Severity:** P1
- **Where:** `lib/seo/site.ts` 3 (`SITE_URL = "https://runexe.tech"`). DNS zone was not queried.
- **Evidence:** Both apex and `www` answered as `server: Vercel` with the same HSTS. Canonicals in code use the apex. Nameservers, A/AAAA, and CAA were not looked up.
- **Impact:** Duplicate host. A wrong canonical in a future page would point at the wrong origin. DNS misconfiguration was not proven.
- **Fix:** One canonical host. Document the DNS records in the runbook without pasting secrets.
- **Verify:** `dig` shows the intended records. Only one host returns 200 for `/`.

### 47. Production environment names and API URLs

- **Status:** PARTIAL
- **Severity:** P1
- **Where:** `.env.example`; `lib/blog/ai/config.ts`; `lib/invoice/gst-config.ts` 72–74; `app/api/tempmail/route.ts` 28; `app/api/invoice/pdf/route.ts` 33–34; `lib/invoice/lookup.ts` 98.
- **Evidence:** Names the app reads: `BLOG_ADMIN_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_RESEARCH_MODEL`, `GEMINI_WRITER_MODEL`, `GEMINI_EDITOR_MODEL`, `CF_ACCOUNT_ID`, `CF_API_TOKEN`, `CF_IMAGE_MODEL`, `CF_IMAGE_STEPS`, `AI_DAILY_POST_LIMIT`, `AI_RESEARCH_QUERY_BUDGET`, `AI_MAX_GENERATION_COST_USD`, `AI_GENERATION_COOLDOWN_SECONDS`, `AI_DUPLICATE_THRESHOLD`, `BLOG_CONTRIBUTOR_MODE`, `BLOG_DATA_DIR`, `GST_LOOKUP_ENABLED`, `GST_RAPIDAPI_KEY`, `GST_RAPIDAPI_HOST`, `BING_SITE_VERIFICATION`, `CHROME_PATH`, `PUPPETEER_EXECUTABLE_PATH`, `GEOIP_DOWNLOAD_URL`, `VERCEL`, `VERCEL_REGION`. URLs in code: `https://api.testmail.app/api/json`, Cloudflare API, Gemini via the AI client, `https://ifsc.razorpay.com/`, Chromium tarball on GitHub, EU VAT lookup in `lib/invoice/lookup.ts`. The Vercel dashboard was not opened, so it is unknown which of these are set in production. Built-in fallbacks mean unset AI and admin secrets still "work."
- **Impact:** Production may be running on the leaked built-ins. That cannot be confirmed from here and must be assumed until rotation is done.
- **Fix:** Set the env vars, remove fallbacks, and rotate. Do not put the admin password in env; change it in the database and stop seeding the known one.
- **Verify:** A deploy with empty AI env fails the AI route with a config error and does not call Gemini.

### 48. Database and media backups

- **Status:** FAIL
- **Severity:** P1
- **Where:** `lib/blog/remote-db.ts` 71–123; `lib/blog/db.ts` 184–227 and 334–345; `lib/blog/media.ts` 36–46.
- **Evidence:** Serverless mode pulls a single KV key `blog.db` and pushes the whole file back with no generation number or ETag. TTL is 2 seconds (`SERVERLESS_DB_TTL_MS`). A failed push only logs a warning. Two instances can read the same snapshot and the later push overwrites the earlier one. On Vercel, new covers are data URLs inside that blob, not files in `data/blog-media`. The git copy of `data/blog.db` is a source snapshot, not a backup system, and it currently contains the default admin hash. No restore runbook exists.
- **Impact:** A lost race drops posts. A failed KV push loses the write on the next cold start. There is no point-in-time restore.
- **Fix:** Use a real database (Turso, Postgres, or KV with a compare-and-swap version). Put images in object storage. Take scheduled backups and test a restore. Remove the live database from git.
- **Verify:** Two overlapping writes both survive. A restore drill recovers yesterday's posts and covers.

### 49. Error monitoring and redaction

- **Status:** FAIL
- **Severity:** P2
- **Where:** `app/api/admin/login/route.ts` 38–46; `lib/blog/ai/provider.ts` 41–46 and 99–101; no Sentry (or similar) dependency.
- **Evidence:** Login returns `err.message` to the client on 503, which can include filesystem paths. AI logs call `redactSecrets` for Bearer tokens, `AIza`, and `AQ.` prefixes. Cloudflare token prefixes are not in that replacer. Other routes `console.error` the raw exception. No error-tracking SDK is installed, so production exceptions only exist in host logs if someone reads them.
- **Impact:** You will not see failures unless you tail logs. Some log lines and the login 503 body can leak internals. The redactor does not cover every secret shape.
- **Fix:** Add an error tracker with a scrubber. Return a generic login failure. Extend redaction to Cloudflare tokens and the Testmail key shape. Never log request bodies for invoice, temp mail, or AI topics.
- **Verify:** A thrown error appears in the tracker with secrets replaced. The login 503 body is a fixed sentence.

### 50. Analytics and uptime

- **Status:** FAIL
- **Severity:** P2
- **Where:** No analytics or uptime package in `package.json` or source.
- **Evidence:** Nothing in-repo pings the site or records traffic. An external monitor could exist and was not visible from the repo or from the passive homepage read.
- **Impact:** A down PDF route or a broken deploy can go unnoticed. There is also no RUM for checks 24–26.
- **Fix:** Add an uptime check on `/`, `/tools/invoice`, and `/api/speed-test/ping` (cheap). Add privacy-safe analytics only after check 39.
- **Verify:** A stopped deployment alerts a human. The status page or monitor history shows the check.

### 51. Post-deploy smoke tests

- **Status:** PARTIAL
- **Severity:** P2
- **Where:** No GitHub Action workflow was found in the files reviewed. `vercel.json` only sets the PDF function to 60 seconds and 1024 MB.
- **Evidence:** This audit's live checks were read-only: home 200, tools 200, robots 200, sitemap 200, admin redirected to login, legacy 404, privacy 404, terms 404. Invoice PDF, login, temp mail, and speed test were not run against production.
- **Impact:** A bad deploy is not automatically rejected.
- **Fix:** After rotation, run `TEST_CHECKLIST.md` on a staging URL in CI, then a short production smoke that does not use real inboxes or the admin password in the script.
- **Verify:** CI fails the deploy when `/` or `/robots.txt` is not 200, and a human signs the staging tool checklist.

---

## RunExe-specific findings

These repeat the checks above only where the project has a special risk. Severity is the same as the linked check unless noted.

| Topic | Status | Severity | Evidence |
| --- | --- | --- | --- |
| Testmail credentials | FAIL | P0 | Hardcoded in `lib/tempmail/testmail-config.ts`. File has no `import "server-only"`. Only the API route imports it today. Legacy PHP copy is tracked and non-empty. |
| Admin seed, hash, session secret | FAIL | P0 | scrypt via `lib/blog/password.ts` is a real hash, but the password is known and matches `data/blog.db`. Session secret falls back to a committed string. |
| Admin authz in every route | FAIL | P0 | Middleware only. See checks 3–4. |
| SQLite to Cloudflare KV | FAIL | P1 | Last-write-wins, 2s cache, warn-and-continue on push failure. Full database file, including drafts and the admin hash, is the KV value. |
| Cover storage and media traversal | PARTIAL | P1 | Filename regex is sound. Vercel covers are data URLs inside the DB, not durable files. `data/blog-media` is bundled for old files. |
| Invoice preview and PDF | FAIL | P1 | Text is escaped. Image `src` is not, and the file branch skips the data-URL check. Puppeteer loads the HTML and can fetch remote URLs. No rate limit. `vercel.json` gives the function 60s and 1 GB. Error HTML in the PDF route interpolates `errors` without encoding (`app/api/invoice/pdf/route.ts` 58–61). Invoices are not written to a database. |
| Temp mail isolation and abuse | FAIL | P1 | Any tag, CORS `*`, in-memory limits, raw provider payload returned, HTML rendered unsafely. No expiry in this app; lifetime is whatever Testmail does. |
| Speed test cost | FAIL | P1 | Download capped at 25 MB per request (`app/api/speed-test/download/route.ts` 6–12) but the client opens parallel streams for 8 seconds (`lib/speed-test/engine.ts` 8–13). Upload has no cap. No rate limit. |
| AI blog | PARTIAL | P1 | Admin-only by middleware, not by the handler. Drafts are not auto-published. Quotas are per process. React text rendering avoids HTML injection. Accuracy still depends on the model and the human editor. |
| Browser-only tools | PASS | P3 | JSON, Base64, JWT, UUID, hash, image compressor, QR, password, word counter, and PDF Studio do not post file contents to an app API. Repo has no analytics beacon that would exfiltrate them. Speed test, invoice, and temp mail are server tools and are labeled that way in `lib/seo/site.ts`. PDF export can `fetch` an image `src` inside the user's browser (`lib/pdf-studio/engines/export.ts` 62), which is still the user's machine. |
| PDF Studio limits and redaction | PARTIAL | P2 | 80 MB and 500 pages, `%PDF` check, encrypted files rejected by a heuristic. Whiteout is labeled as not secure redaction in the workspace. Memory use of a hostile 80 MB PDF in pdf.js was not load-tested. |
| Password RNG | PASS | P3 | `lib/password/rng.ts` uses `crypto.getRandomValues` and rejection sampling. It throws if Web Crypto is missing. The failing unit test does not show `Math.random` in the generator. |
| JWT decoder copy | PASS | P3 | The page and the component both say the signature is not verified. |
| SEO landing pages | PARTIAL | P2 | Landings have their own titles, descriptions, and paths in the sitemap. They are not empty, but they are close variants. `www` is a separate duplicate. |
| Legacy folder | PASS | P3 | `legacy/` is tracked for reference. It is not under `public/` and `https://runexe.tech/legacy/index.html` returned 404. Do not add a static file server that maps the repo root. |

## Readiness by area

| Area | Result |
| --- | --- |
| Security | Not ready. P0 secrets and admin authentication. |
| Data durability | Not ready. KV overwrite and no restore test. |
| Public marketing and tools build | The app builds and the homepage is up. |
| SEO plumbing | Robots and sitemap exist. Host canonicalization and a full title crawl do not. |
| Legal | Not ready. No privacy policy or terms. False newsletter confirmation. |
| Quality gate | Typecheck and build pass. Lint fails and is skipped on build. One test fails. |
| Performance and accessibility | Not measured. Do not claim the Core Web Vitals targets. |

Stop here. No fixes were applied.
