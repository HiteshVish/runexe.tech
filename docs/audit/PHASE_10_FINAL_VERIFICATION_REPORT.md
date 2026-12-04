# Phase 10 — Final verification

Date: 4 December 2026. Node.js 24.23.0 for the install, build, tests, and browser runs. The machine default was not changed. Nothing was deployed. No Cloudflare database, R2 bucket, uptime account, or analytics property was created. The live `data/blog.db` was not written: 208,896 bytes, last modified 2026-12-03 18:38:18 +0530.

This is the end of the requested program. Wait for the owner before any production step in `PRODUCTION_DEPLOYMENT_GUIDE.md`.

## Score

Original audit, 3 December 2026: 3 PASS, 28 PARTIAL, 16 FAIL, 4 NOT VERIFIED. Weighted (3 + 14) / 47 = 36%. Not production-ready.

Current local rescore, in `FINAL_51_POINT_AUDIT.md`: 30 PASS, 19 PARTIAL, 0 FAIL, 2 NOT VERIFIED (field INP, and post-deploy smoke). Weighted (30 + 9.5) / 49 = 81%. Strict 30/49 = 61%.

81% is the verified local implementation. It is not a statement that production is configured. D1, R2, Vercel env, DNS, and Search Console were not exercised against the live accounts.

## Completed local fixes

From Phases 1–9, still in place: env-only secrets, no default admin password, HttpOnly session cookies, server-side admin checks, temp-mail tag and cookie isolation, invoice image sanitization, speed-test caps, D1 rate limits with no memory fallback on Vercel, blog revision checks, Node 24, sitemap and canonical host, privacy and terms, and the Phase 8 and 9 performance and accessibility work.

This phase added or corrected:

- Production blog saves go to the D1 snapshot or they throw. They are not written to Cloudflare KV. A missing id, a shared id with the rate-limit database, or missing Cloudflare credentials refuses the write. KV is still a read source only when blog D1 is not configured. The app no longer creates a KV namespace.
- `GET /api/health` returns `{ "status": "ok" }` and does not query a database.
- Server and client errors log as JSON with a request id. Query strings, tokens, JWTs, and secret assignments are redacted. The global error page does not print the exception text.
- Baseline headers on every route: `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`. No Content-Security-Policy was added.
- Invoice form parsing now keeps `items[0][price]` and the other bracketed item fields. The sample preview total is HK$34,010.00, and the PDF download returns `application/pdf`.
- Opening the rotate, sign, organize, add-text, or remove-pages PDF tools no longer loops `setTool` until the error page. The tool is left unchanged when it is already selected.
- Temporary-mail refresh no longer throws because the spinner is an SVG. The mocked inbox shows the fixture message, and a request without the cookie is 404.
- Admin status pills and the dark active admin link meet the contrast check that axe reported. The dark solid fill stays `#8B1A1A` with white text.
- Playwright covers the 13 tools, home, projects, the mailto contact, blog search and an article, admin login through delete and logout, mocked AI generation, privacy, terms, both homepage themes, a 390px menu, keyboard skip, and a 404.
- `scripts/seed-blog-snapshot.ts` inserts the first D1 snapshot from a file you name. It does not create the database, does not replace an existing row, and refuses `public/` and the live `data/blog.db` unless `--confirm-file` is passed. It was not run against Cloudflare.

## Verification that was run

| Command | Result |
| --- | --- |
| `npm ci` | 455 packages, 0 vulnerabilities |
| `npm audit` | 0 info, low, moderate, high, critical |
| `npm ls --all` | 1,050 lines. 90 unmet entries, all optional platform packages. 0 unmet required. |
| `npm run lint` | 0 errors, 10 existing warnings (theme script, 9 `<img>`) |
| `npx tsc --noEmit` | Exit 0, including after the seed script |
| `npm run build` | Exit 0. Next.js 15.5.29. Shared first-load JS 104 kB. |
| `npm run test:qr` | 10 passed |
| `npm run test:password` | 9 passed |
| `npm run test:text` | 4 passed |
| `npm run test:pdf-studio` | 12 passed |
| `npm run test:log` | 3 passed |
| `npm run test:blog` | 44 passed, including the D1-or-refuse write test and the concurrent snapshot test |
| Invoice, rate limit, canonical host, speed limits, temp mail | 22 passed |
| `npm run test:e2e` after the clean-install build | 19 passed |
| Sitemap | 62 URLs, all `https://runexe.tech`, all HTTP 200 on the local server. No admin or API URL. |
| `GET /api/health` | 200, `{ "status": "ok" }`, `Cache-Control: no-store` |
| Dark axe | Home, invoice, PDF editor, blog, and privacy: no serious or critical violations. Signed-in admin light and dark: none after the nav fix. |

Playwright labels the temp-mail and AI tests as mocks. The invoice PDF and the speed-test ping are real local requests. Download and upload in the speed test are intercepted in the browser. Gemini and Testmail were not called. The e2e database was `/tmp/runexe-phase10-e2e`.

`invoice-build.test.ts` is still the older Jest-style file and is not part of an npm script. The invoice safety file, which is the node test, passed.

## Lighthouse sample

Mobile, simulated throttling, headless Chrome, this phase's build. One run each. Accessibility was 100 on all six. These are lab numbers, not field Core Web Vitals.

| Page | Performance | LCP | CLS |
| --- | ---: | ---: | ---: |
| Home | 91 | 3009 ms | 0.001 |
| Invoice | 99 | 1058 ms | 0.083 |
| PDF editor | 92 | 3157 ms | 0.008 |
| Blog | 82 | 2428 ms | 0 |
| JSON formatter | 100 | 908 ms | 0 |
| Speed test | 60 | 914 ms | 0.008 |

Phase 8's full mobile matrix is still the last pass across all 13 tools. This sample matches it on the speed test (60) and on home and PDF LCP staying above 2.5s. Blog's performance score was 94 in Phase 8 with a similar LCP (2489 ms). One later run at 82 is not enough to call a regression. CLS stayed under 0.1.

Phase 8 lab interaction samples were under 200 ms. They were not repeated, and there is no field INP. That check stays NOT VERIFIED.

No screen reader was used. The in-IDE browser was not used. This is not a WCAG conformance claim.

## Remaining code issues

- No Content-Security-Policy. The theme boot script and GSAP would need a tested allowlist first.
- `legacy/` is still in the repo. It is not a public route.
- Lint still warns on the theme script and nine `<img>` elements.
- The homepage sitemap loc has a trailing slash and the canonical does not. Both are the same page.
- `canvas` and `esbuild` install scripts are outside npm's allow list. The install completed and the build ran.
- Simulated mobile LCP is still over 2.5s on the home preloader, the PDF editor, and the UUID tool (UUID from Phase 8). The preloader and the speed test were not shortened.
- Blog performance on one mobile run was lower than Phase 8 with almost the same LCP. Not treated as a defect.

## Required manual configuration

- Rotate every credential that has been in git history. Put the new values only in Vercel.
- Create two D1 databases. Rate limits and the blog snapshot must be different ids.
- Export KV key `blog.db` from namespace `runexe-blog-db`, check the counts, then run `scripts/seed-blog-snapshot.ts` before the blog id is set on production.
- Set the variables in `ENVIRONMENT_VARIABLES_GUIDE.md`. Do not set `RUNEXE_E2E`.
- Set the Vercel runtime to Node 24.
- Deploy to a protected preview, run the staging list, then promote.
- Confirm DNS, the certificate, and HSTS. Submit the sitemap in Search Console.
- Decide separately whether to add an uptime check. The health URL is ready. Analytics stays off.

## Production deployment blockers

1. Production Cloudflare resources do not exist yet. The blog snapshot still has to be seeded with `scripts/seed-blog-snapshot.ts` before blog writes succeed. An empty snapshot now returns HTTP 503 and does not publish the bundled database. See `PRE_DEPLOYMENT_HARDENING_REPORT.md`.
2. Vercel does not yet have the new secrets, the D1 ids, or a confirmed Node 24 runtime for this release.
3. Historically committed credentials are not rotated by this phase.
4. No staging deploy and no production smoke have been run.
5. Field Core Web Vitals and a screen-reader pass are still open. They block a conformance claim, not the upload of the code, but they should be named in the release notes.

## Optional later

- Content-Security-Policy was added in the pre-deployment hardening pass. The exceptions are recorded in `PRE_DEPLOYMENT_HARDENING_REPORT.md`.
- R2 for covers, after a bucket is approved.
- Privacy-friendly analytics, only after the privacy page and the cookie control are updated.
- An external error sink if Vercel logs are not enough.
- Removing `legacy/` in its own change.
- A second Lighthouse pass on the blog if the 82 score shows up again.

## Where the other documents are

- `FINAL_51_POINT_AUDIT.md` — every original check, rescored.
- `ENVIRONMENT_VARIABLES_GUIDE.md` — names, purpose, and the result when a variable is missing.
- `MONITORING_SETUP_GUIDE.md` — health, logs, uptime, and analytics. Nothing was enabled.
- `PRODUCTION_DEPLOYMENT_GUIDE.md` — the manual order of operations.
- `ROLLBACK_AND_RECOVERY_GUIDE.md` — previous deployment first, then the database only if a write has to be undone.
