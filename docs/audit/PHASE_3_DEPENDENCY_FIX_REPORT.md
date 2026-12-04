# Phase 3 dependency fix report

Date: 2026-12-03  
Scope: dependency vulnerabilities, lockfile integrity, Vercel payload limits, and D1 rate-limit behavior.  
Phase 1 secret removal and Phase 2 API controls are still in place.  
Nothing was deployed. `npm audit fix --force` was not used. No paid service was added.

Runtime used for every check: Node 18.20.8, npm 10.8.2.

## Vulnerabilities before

`npm audit` reported 15 findings: 1 critical, 12 high, 2 moderate, 0 low.

| Package | Severity | Where | Installed | Why it was flagged | Audit's suggested change |
| --- | --- | --- | --- | --- | --- |
| cross-spawn | critical | transitive, via eslint | 7.0.6 | Windows batch injection, 7.0.0–7.0.6 | non-major |
| sharp | high | direct | 0.34.5 | libvips, libheif, and librsvg flaws, `<=0.35.5-rc.1` | sharp@0.35.6 |
| puppeteer-core | high | direct | 24.43.1 | pulls `@puppeteer/browsers` and chromium-bidi, range through 25.12.0 | puppeteer-core@22.4.1 |
| @puppeteer/browsers | high | transitive | 2.13.2 | extract-zip and the proxy stack | same downgrade |
| basic-ftp | high | transitive | 5.3.1 | ReDoS, prototype pollution, CR/LF crash, `<=6.2.3` | non-major once the parent allows it |
| chromium-bidi | high | transitive | 14.0.0 | nested zod | same downgrade |
| extract-zip | high | transitive | 2.0.1 | symlink path traversal, range `*` | same downgrade |
| get-uri | high | transitive | 6.0.5 | via basic-ftp | via the proxy stack |
| minimatch | high | transitive, dev | 11.0.3 under typescript-eslint | quadratic matching, 7.4.0–11.0.7 | non-major |
| pac-proxy-agent | high | transitive | 7.2.0 | via get-uri | via the proxy stack |
| proxy-agent | high | transitive | 6.5.0 | via pac-proxy-agent | via the proxy stack |
| zod | high | transitive | 3.25.76 under chromium-bidi | memory exhaustion, range `<4.6.6` | same downgrade |
| next | moderate | direct | 15.5.29 | via postcss 8.4.31 | next@9.3.3 |
| postcss | moderate | transitive | 8.4.31 | XSS in unescaped CSS and source-map reads | via next |
| sanitize-html | moderate | direct | 2.13.1 | `javascript:` in some URI attributes, SVG SMIL bypass, `</textarea/>` bypass, `<=2.17.7` | non-major |

The app's own `zod` was already 4.6.7 and was not the vulnerable copy. React 19.2.3, React DOM 19.2.3, sql.js 1.17.0, pdf-lib 1.17.1, and pdfjs-dist 4.8.69 had no audit findings. sql.js 1.17.0 is the current release.

The two "major" suggestions from npm are downgrades: Next 15.5.29 to 9.3.3, and puppeteer-core 24.43.1 to 22.4.1. Both were rejected. The Next downgrade leaves the current major. The puppeteer downgrade is still inside the advisory range and would replace the browser launcher this app uses with Chromium 133.

## Packages updated

These are lockfile overrides. No direct dependency moved to a new major.

| Package | From | To | Role |
| --- | --- | --- | --- |
| cross-spawn | 7.0.6 | 7.1.2 | eslint only. Clears the critical finding. Engines allow Node 8+. |
| postcss | 8.4.31 | 8.5.34 | Clears the Next/postcss finding without leaving Next 15. Engines allow Node 14+. |
| basic-ftp | 5.3.1 | 6.2.6 | Clears basic-ftp and the get-uri / pac-proxy-agent / proxy-agent chain. `puppeteer-core` and `@puppeteer/browsers` still load. |
| minimatch | 11.0.3 | 11.0.10 | Only the copy under `@typescript-eslint/typescript-estree`. The eslint 3.1.5 copy is outside the advisory range and was left alone. |

`package.json` and `package-lock.json` match. `npm ci` on a clean `node_modules` installed 482 packages and reported the same 7 remaining findings.

## Vulnerabilities after

`npm audit`: 0 critical, 6 high, 1 moderate, 0 low. Total 7.

| Package | Severity | Status |
| --- | --- | --- |
| puppeteer-core 24.43.1 | high, direct | unresolved |
| @puppeteer/browsers 2.13.2 | high, transitive | unresolved |
| extract-zip 2.0.1 | high, transitive | unresolved |
| chromium-bidi 14.0.0 | high, transitive | unresolved |
| zod 3.25.76 nested under chromium-bidi | high, transitive | unresolved |
| sharp 0.34.5 | high, direct | unresolved |
| sanitize-html 2.13.1 | moderate, direct | unresolved |

### Why those seven remain

**Puppeteer, Chromium, extract-zip, and nested zod.** The only change `npm audit` offers is puppeteer-core 22.4.1. That is a downgrade, it is still inside the published range `19.8.4–25.12.0`, and it would drop the launcher that talks to `@sparticuz/chromium-min` 133. extract-zip 2.0.1 is the current release and the advisory covers every version, so an override cannot patch it. It runs when a browser archive is extracted, not when an invoice PDF is rendered from a local or serverless Chrome binary. chromium-bidi 14 depends on zod 3. The app already depends on zod 4.6.7. Forcing zod 4 into chromium-bidi would break that package's schemas. Puppeteer 25 and 26 leave the 24 line, expect a newer Chrome than the pinned Chromium 133 package, and were not installed.

**sharp.** The patched release is 0.35.6. There is no 0.34 release after 0.34.5. sharp 0.35.6 refuses to load on this machine: it requires Node `>=20.9.0`, and `require("sharp")` throws under 18.20.8. Installing it would break invoice image sealing, blog covers, and the production build on the current runtime. Invoice uploads are still limited to PNG and JPEG, checked by magic bytes, resized, and re-encoded before they reach the PDF.

**sanitize-html.** The patched 2.18.x line requires Node `>=22.12.0`. On Node 18, `require("sanitize-html")` from 2.18.2 throws `ERR_REQUIRE_ESM` because htmlparser2 12 is ESM-only. The temp-mail allowlist does not include `action`, `formaction`, `data`, `poster`, `background`, `textarea`, or `svg`, which are the attributes and tags named in the advisory. The server sanitizer and the page's second DOMParser pass are unchanged.

Next stayed at 15.5.29, the latest 15.5 release. Next 16.5.0 was not installed. React stayed at 19.2.3. pdfjs-dist 6 and `@sparticuz/chromium-min` 158 were not installed.

## Package legitimacy and unused dependencies

Every resolved tarball in the lockfile uses `https://registry.npmjs.org`. Lockfile version is 3. The root package has no `preinstall` or `postinstall` script. Install scripts remain only on canvas, esbuild, fsevents, and sharp, which are the packages that already had them.

`npm ls --all` completed with exit 0. The unmet entries are optional platform bindings (other operating systems and React Native), not missing required packages.

Direct dependencies were checked against imports. Every direct dependency is imported except `@pdf-lib/fontkit`. That package is named in `docs/pdf-studio-plan.md` for custom font embedding and was not removed. No dependency was deleted.

## Vercel payload limits

Vercel's default request and buffered-response limit is 4.5 MB. A 20 MB request body needs the paid large-body beta, Fluid Compute, and a 4 GB function. That path was not enabled. `vercel.json` still gives the invoice PDF route 60 seconds and 1024 MB.

The Phase 2 invoice cap was 6 MB, which is above 4.5 MB, so Vercel would reject the request before the route ran. The cap is now 4,400,000 bytes. That is under 4.5 MiB (4,718,592) and still holds two 2 MB images (4,194,304) plus about 200 KB of form fields. A declared `Content-Length` over the cap still returns 413. Each image remains capped at 2 MB before sharp re-encodes it.

The PDF response is now a one-chunk `ReadableStream` with the same `Content-Type`, `Content-Disposition`, and `Cache-Control: no-store` headers. Streamed responses are outside the 4.5 MB buffered-response limit. The bytes are unchanged.

The speed-test download was already a `ReadableStream` of 64 KB slices, with no `Content-Length`, clamped at 15,000,000 bytes, and closed after 12 seconds. A live request for 1024 bytes returned 200, `application/octet-stream`, `cache-control: no-store`, and no `Content-Length`. Upload reading still stops at 2.5 MB, which is under 4.5 MB.

## D1 rate limiting

Production still uses one SQLite UPSERT through the Cloudflare D1 REST API. Local development still uses the in-memory counter. If `VERCEL` or Lambda is set and D1 is not configured, or the D1 call throws, the limiter returns `configured: false` and callers respond 503. There is no memory fallback on that path. No request was sent to Cloudflare.

Checks added:

- Twenty parallel in-memory consumes on one key produce counts 1 through 20. None are dropped.
- Ten sequential UPSERTs in sql.js stay at 10. The next consume after the window ends starts at 1.
- Rows older than 2 hours are deleted when the D1 schema is ensured. Every live window in this app is at most 1 hour (temp-mail generate). A stale row is removed and a fresh row is kept. An expired in-memory window peeks as empty and the next consume starts at 1.
- Production with no `CF_D1_DATABASE_ID` refuses the request.
- Production with a database id, account id, and token set, and `fetch` stubbed to throw, refuses the request. The stub does not open a network connection.

The table is still `(bucket, window_start, count)`. Retention uses a fixed 2 hour bound instead of a new column, because Phase 2 has not been deployed and the longest current window is 1 hour.

## Test results

| Check | Result |
| --- | --- |
| `npm audit` | 7 remaining, as listed above |
| `npm ls --all` | exit 0 |
| `npm ci` | exit 0, 482 packages |
| `npx tsc --noEmit` | exit 0 |
| `npm run lint` | exit 1, same pre-existing set: `@ts-nocheck`, `no-var`, `no-explicit-any`, `<a>` instead of `Link`, `<img>`. No finding in the files changed in this phase. Lint was not mass-edited. `next build` still skips lint. |
| `npm run build` | exit 0, Next.js 15.5.29 |
| `npm run test:blog` | 30 passed, including admin login, bad password, bootstrap password, bad cookies, missing secret, and the 429 after repeated failures |
| `npm run test:qr` | 10 passed |
| `npm run test:text` | 4 passed |
| `npm run test:pdf-studio` | 12 passed |
| `npm run test:password` | 5 passed on the second run. The first run failed one random "every category is present" draw. That assertion was already flaky and does not depend on the packages changed here. |
| Rate limit, invoice safety, temp mail, speed test | 17 passed |

A local `next start` returned HTTP 200 for all 13 tool pages (invoice, temp mail, JSON formatter, Base64, JWT decoder, UUID, hash, image compressor, QR code, password, word counter, PDF editor, speed test), for `/blog`, `/admin/login`, `/api/speed-test/ping`, and `/api/invoice/geo`. `GET /api/admin/posts` and `POST /api/tempmail` returned 503. That is the fail-closed response when the admin session secret or the temp-mail inbox secret is missing or shorter than 32 characters in that process. The blog test suite covers a real login when those values are set. The server was stopped after the checks.

## Deployment requirements

Do not deploy from this phase.

Before a production deploy, the host still needs the Phase 1 and Phase 2 settings: `BLOG_ADMIN_SECRET` of at least 32 characters, a one-time `BLOG_ADMIN_EMAIL` and `BLOG_ADMIN_PASSWORD`, `TEMPMAIL_INBOX_SECRET` of at least 32 characters, the Testmail and Gemini values, and `CF_ACCOUNT_ID` plus `CF_API_TOKEN`. Create the D1 database out of band and set `CF_D1_DATABASE_ID`. The app creates `rate_buckets` on first use. Without that id, public APIs and admin login on Vercel return 503.

Do not set a 4 GB function size and do not set `VERCEL_SUPPORT_LARGE_REQUEST_BODY`. The invoice cap and the streamed PDF and speed-test download are the compatible limits.

Clearing sharp and sanitize-html needs a runtime of Node 22.12 or newer first. This checkout is Node 18.20.8, and both patched releases fail to load there. After that runtime move, install sharp 0.35.6 and sanitize-html 2.18.2 and rerun `npm ci`, the typecheck, the build, and the invoice and temp-mail tests. Do not take the npm downgrade of Next or puppeteer-core.

Credentials named in the earlier audits still need rotation on their providers. This phase did not print or change them.
