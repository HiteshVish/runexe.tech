# Final 51-point audit

Date: 4 December 2026. Node 24.23.0. This rescores the checks in `PRODUCTION_READINESS_AUDIT.md` against the current tree and the tests run in Phase 10.

A check is PASS only when the control was verified in this workspace. A missing production database, an unset Vercel variable, or a deploy that has not happened is not a production PASS. Those items stay PARTIAL or NOT VERIFIED, with the production step named in the last column.

## Score

The original audit excluded four NOT VERIFIED checks (24 LCP, 25 INP, 26 CLS, 28 contrast). Of the other 47, 3 were PASS, 28 PARTIAL, and 16 FAIL. Weighted score: (3 + 14) / 47 = 36%. Strict score: 3/47 = 6%.

This rescore verifies 49 of 51 checks. Still NOT VERIFIED: field INP (25) and post-deploy smoke (51).

| | Original | Current |
| --- | ---: | ---: |
| PASS | 3 | 30 |
| PARTIAL | 28 | 19 |
| FAIL | 16 | 0 |
| NOT VERIFIED | 4 | 2 |
| Applicable verified | 47 | 49 |
| Strict (PASS / applicable) | 6% | 61% |
| Weighted (PASS = 1, PARTIAL = 0.5) | 36% | 81% |

Weighted arithmetic: (30 + 9.5) / 49 = 39.5 / 49 = 80.6%, reported as 81%. A partial is not a pass. 81% is the local implementation score. It is not approval to deploy.

## Checks

| # | Check | Original | Current | Evidence and what changed | Remaining | Production verification |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Hardcoded secrets | FAIL | PASS | Default admin password and bundled provider keys are gone. Session and inbox secrets come from the environment and must be at least 32 characters. | Old values may still be in git history. | Rotate every credential that was ever committed. Confirm the old keys fail at the provider. |
| 2 | Env, `NEXT_PUBLIC`, gitignore, rotation | FAIL | PARTIAL | No `NEXT_PUBLIC_` variables. `.env.example` lists the variables. `.gitignore` ignores `.env*`, `data/backups/`, and Playwright output. | Rotation is not done. `data/blog.db` is still in the tree. | Set Vercel env from the environment guide. Rotate leaked keys. Do not treat the git database as production. |
| 3 | Auth on private pages and APIs | FAIL | PASS | Middleware and `requireAdmin` gate `/admin` and `/api/admin`. Missing secret returns 503. Playwright logged in and was sent back to login after logout. | The production secret is not set by this phase. | Confirm `BLOG_ADMIN_SECRET` is set on Vercel before the first admin request. |
| 4 | Server-side authorization | FAIL | PASS | Admin mutations call `requireAdmin`. The e2e draft was created only after login. | Same as 3. | Repeat a logged-out POST to an admin API on staging and expect 401. |
| 5 | IDOR | FAIL | PASS | Inbox reads require the HMAC cookie for that tag. A request without the cookie returned 404. Tempmail tags are 128-bit. | None in the local tests. | Confirm staging inbox cookies are `Secure` on HTTPS. |
| 6 | SQL injection | PASS | PASS | Blog and invoice queries stay parameterized. The new form parser only assigns bracketed field names. | None found. | No extra production step. |
| 7 | XSS | FAIL | PASS | Email HTML sanitizer test removes scripts and `javascript:` URLs. Invoice errors are escaped. The client error page does not print `error.message`. | Rich blog HTML still needs the existing sanitizer on save. | Spot-check one published article source on staging. |
| 8 | Validation and limits | FAIL | PASS | Invoice, speed-test, tempmail, and admin login limits are covered by unit tests. Production rate limits fail closed. | None in local tests. | Confirm a burst of login attempts returns 429, not a new session. |
| 9 | File type, size, names | PARTIAL | PASS | Image bytes must match a supported type and a safe name. PDF magic-byte checks reject empty and encrypted files. Invoice re-encodes PNG uploads. | R2 is optional and not created. | After R2 is approved, upload one cover and confirm the public URL is unchanged. |
| 10 | CORS | FAIL | PASS | The tempmail route test asserts no wildcard CORS. | None found. | Confirm staging responses have no `Access-Control-Allow-Origin: *`. |
| 11 | Cookies and session expiry | PARTIAL | PASS | Admin and inbox cookies are HttpOnly, `SameSite=Lax`, and `Secure` when `NODE_ENV` is production. Logout clears the cookie. Playwright reached `/admin/login` after logout and again after opening `/admin`. | Local `next start` is HTTP, so the browser test did not exercise the Secure flag on a public host. | On staging HTTPS, confirm both cookies are `Secure` and an expired session is rejected. |
| 12 | Distributed rate limit | FAIL | PARTIAL | Production uses a separate D1 database. Missing D1 returns unavailable and the caller responds 503. Memory is local only. Concurrent increment test passed. | `CF_D1_DATABASE_ID` is not created. | Create the rate-limit D1 database, set the id, and confirm two parallel logins share one counter. |
| 13 | Security headers and CSRF | PARTIAL | PARTIAL | `/` now sends `nosniff`, `strict-origin-when-cross-origin`, `SAMEORIGIN`, and a camera/microphone/geolocation lock. Admin mutations check the origin. Request id is set. | No Content-Security-Policy. A strict policy would break the theme script and GSAP. HSTS was not re-measured. | Recheck HSTS on the live host. Add CSP only with a tested allowlist. |
| 14 | Dependency authenticity | PARTIAL | PARTIAL | `npm ci` installed 455 packages from the lockfile. Overrides remain for the previously vulnerable packages. | `canvas` and `esbuild` install scripts are still outside npm's allow list. Both packages are present and the build ran. | Approve those two install scripts in the deploy environment if the host blocks them. |
| 15 | `npm audit` | FAIL | PASS | `npm audit` after `npm ci`: 0 info, low, moderate, high, and critical. | Re-run on the day of deploy. | `npm audit` on the commit that is deployed. |
| 16 | Lockfile and install | PARTIAL | PASS | `npm ci` completed and the following build and tests passed. | None. | Use `npm ci` in CI, not `npm install`. |
| 17 | Unused code | PARTIAL | PARTIAL | Phase 5 removed dead paths that were in the way of the security work. | `legacy/` is still in the repo and is not a route. | Leave it until a separate cleanup. Do not deploy it as a public directory. |
| 18 | Duplicated logic | PARTIAL | PARTIAL | Server helpers are shared. | `legacy/tools` still mirrors older tool files. | No deploy blocker. |
| 19 | Nesting | PARTIAL | PARTIAL | New guards return early. | `invoice-app.ts` and `tempmail-app.ts` are still long browser scripts. | No deploy blocker. |
| 20 | Names | PARTIAL | PARTIAL | New modules use plain names (`serverlessWriteStore`, `e2eMocksEnabled`). | Older short names in the browser scripts remain. | No deploy blocker. |
| 21 | TypeScript `any` | FAIL | PASS | No `: any` or `as any` in `*.ts` / `*.tsx`. `tsc --noEmit` exited 0. | None found. | No extra step. |
| 22 | AI generation safety | PARTIAL | PASS | Daily cap, cooldown, duplicate check, and research gates are unit-tested. The e2e draft is labeled as a mock and does not call Gemini. `RUNEXE_E2E` is ignored when `VERCEL` is set. | Generation stays off until `GEMINI_API_KEY` is set. | Generate one staging draft with a real key only after the owner approves the spend. |
| 23 | Image optimization | PARTIAL | PARTIAL | Phase 8 WebP logos remain. Build still warns on 9 `<img>` uses (logos, compressor previews, PDF thumbs). | Those warnings are intentional. | No change required for deploy. |
| 24 | LCP ≤ 2.5s | NOT VERIFIED | PARTIAL | Phase 10 mobile Lighthouse, simulated: home 3009ms, PDF editor 3157ms, blog 2428ms, invoice 1058ms, JSON 908ms, speed test 914ms. Phase 8 also had UUID mobile LCP at 3034ms. | Home, PDF, and UUID miss 2.5s on simulated mobile. Desktop in Phase 8 was under 2.5s. | Field LCP from CrUX after deploy. Do not treat this lab sample as field data. |
| 25 | INP ≤ 200ms | NOT VERIFIED | NOT VERIFIED | Phase 8 lab event timings were 40–96ms on a few interactions. This phase did not repeat that sample and has no field INP. | Field INP does not exist yet. | Collect field INP after real traffic. Excluded from the score. |
| 26 | CLS ≤ 0.1 | NOT VERIFIED | PASS | Phase 10 mobile CLS: home 0.001, blog 0, invoice 0.083, JSON 0, PDF 0.008, speed test 0.008. Phase 8's highest desktop value was PDF Studio at 0.044. | Field CLS is not collected. | Confirm field CLS after deploy. This PASS is the lab result. |
| 27 | Caching, bundle, compression, animation | PARTIAL | PARTIAL | Private admin, tempmail, and invoice responses are `private, no-store`. Shared first-load JS is 104kB. Speed test still runs its own transfer and scores 60. | Home mobile LCP is still the preloader. It was not shortened. | Do not cache `/api/health` or admin responses at the CDN. |
| 28 | Color contrast | NOT VERIFIED | PASS | Phase 9 light Lighthouse accessibility was 100 on 22 pages. Phase 10 dark axe was clean on home, invoice, PDF, blog, and privacy. Signed-in admin axe was clean in light and, after the nav fill fix, in dark. | Automated only. | A person should still look at the dark admin nav on a real display. |
| 29 | Keyboard, focus, dialogs | PARTIAL | PASS | Skip link focuses `main`. Mobile menu opens, Escape closes it, and focus returns to the button. Admin delete uses the browser confirm. | Screen reader focus order was not tested. | Tab through staging admin once with a keyboard. |
| 30 | Form labels and errors | PARTIAL | PASS | Tool inputs used in Playwright have accessible names. Invoice sample shows "Up to date" before download. Invalid JSON gets the error class. | Not every PDF field was tabbed. | No deploy blocker. |
| 31 | Alt text | PARTIAL | PASS | Phase 9 cleared the empty-logo link-name failure. Decorative compressor and PDF thumbs are the remaining `<img>` warnings, not missing names on links. | None found in the axe samples. | No deploy blocker. |
| 32 | Headings and landmarks | PARTIAL | PASS | Sampled Lighthouse accessibility scores are 100, which includes the landmark and heading audits those pages failed before Phase 9. | Not every article was re-scanned this phase. | No deploy blocker. |
| 33 | Automated accessibility and screen readers | PARTIAL | PARTIAL | Axe and Lighthouse accessibility were run. | No screen reader was used. This is not a WCAG conformance claim. | VoiceOver or NVDA pass on home, invoice, and admin. |
| 34 | Indexable public / private noindex | PASS | PASS | Sitemap has no `/admin` or `/api` URL. `/admin` redirects with `noindex`. `/api/*` sends `X-Robots-Tag: noindex`. | None. | View source on staging `/admin/login`. |
| 35 | Sitemap and canonicals | PARTIAL | PASS | 62 sitemap URLs, all `https://runexe.tech`, all HTTP 200 on the local server. 61 canonicals matched the loc exactly. | Home loc is `https://runexe.tech/` and the canonical is `https://runexe.tech` (no trailing slash). Same page. | Submit the sitemap after deploy. |
| 36 | robots.txt | PASS | PASS | Unchanged from the original pass: `/` allowed, `/api/` and `/admin` disallowed, sitemap declared. | None. | Fetch production `/robots.txt` after deploy. |
| 37 | Titles and descriptions | PARTIAL | PASS | Phase 7 unique titles remain. Sampled pages rendered an `h1`. | Not every title was re-read this phase. | No deploy blocker. |
| 38 | Open Graph and structured data | PARTIAL | PASS | Phase 7 OG images and JSON-LD remain. That phase found no `aggregateRating`. | None re-opened. | Rich results test after deploy. |
| 39 | Privacy policy | FAIL | PASS | Phase 6 policy matches the tools. Analytics was not turned on, so the policy was not rewritten. | Update the policy before any analytics snippet is added. | Read `/privacy` on production after deploy. |
| 40 | Cookies, analytics, consent | PARTIAL | PASS | No analytics script is loaded. Tool inputs are not sent to an analytics vendor. Cookie preferences remain the Phase 6 control. | Analytics is an owner decision. See the monitoring guide. | If analytics is approved later, update the policy and the consent control first. |
| 41 | Terms | FAIL | PASS | Phase 6 terms remain. | None. | Read `/terms` on production. |
| 42 | Smoke tests | PARTIAL | PASS | 19 Playwright tests passed after `npm ci` and the final build. Unit suites listed in the Phase 10 report passed. | They use an isolated database and mocked Gemini and Testmail. | Staging smoke is a deploy step, not this score. |
| 43 | Build, TypeScript, lint, tests | PARTIAL | PASS | `npm ci`, `tsc --noEmit`, `next build`, and lint completed. Lint is 0 errors and 10 existing warnings. | Warnings are the theme script and `<img>` uses. | CI should run the same commands on the deploy commit. |
| 44 | Usability | PARTIAL | PARTIAL | Keyboard, both themes, and a 390px menu were exercised in headless Chrome. | No real phone or tablet. Contact is a `mailto:` link, not a hosted form. | Click through home, invoice, and contact on one phone. |
| 45 | HTTPS and redirects | PARTIAL | PARTIAL | Canonical-host unit tests still fold `www` and `http` into one hop to `https://runexe.tech`. | Live HSTS and the certificate were not requested this phase. | `curl -I https://runexe.tech` and `https://www.runexe.tech` after deploy. |
| 46 | Domain and DNS | PARTIAL | PARTIAL | App canonical host is `runexe.tech`. | DNS was not queried. | Confirm the A/CNAME records and the Vercel domain attachment. |
| 47 | Production env names | PARTIAL | PARTIAL | The environment guide lists every variable the code reads, with no values. | None of the production values were entered. | Set them in Vercel before promoting staging. |
| 48 | Database and media backups | FAIL | PARTIAL | Backup, restore, checksum, and concurrent-write tests passed on temporary copies. The live `data/blog.db` was not written (208,896 bytes, mtime 2026-12-03 18:38:18 +0530). | No production backup was taken. D1 and R2 were not created. | Take the backup in the deployment guide before any migration. |
| 49 | Error monitoring | FAIL | PARTIAL | `instrumentation.ts` logs redacted server errors. `/api/client-error` accepts a name and a path. Secrets, query strings, and message bodies are stripped. | No vendor project was created. | Use Vercel logs first. See the monitoring guide. |
| 50 | Analytics and uptime | FAIL | PARTIAL | `GET /api/health` returns `{ "status": "ok" }` with `Cache-Control: no-store` and does not touch the database. | No uptime account and no analytics snippet. | Point a free checker at `/api/health` after deploy, if the owner wants it. |
| 51 | Post-deploy smoke | PARTIAL | NOT VERIFIED | Nothing was deployed. | The whole production smoke list. | Run the deployment guide's smoke list. Excluded from the score. |
