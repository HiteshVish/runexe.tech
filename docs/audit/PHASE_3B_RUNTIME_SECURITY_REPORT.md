# Phase 3B runtime security report

Date: 2026-12-04  
Scope: Node.js 24 for this project, and the seven dependency findings left by Phase 3.  
Phase 1, Phase 2, and Phase 3 controls are still in place.  
Nothing was deployed. Production data was not modified. `npm audit fix --force` was not used.

## Runtime

| | Before | After |
| --- | --- | --- |
| This project | Node 18.20.8, npm 10.8.2 | Node 24.23.0 LTS, npm 11.21.3 |
| Other projects | Node 18.20.8 default | Unchanged. `nvm alias default` is still `v18.20.8` |

Node 24.23.0 was installed with nvm. `.nvmrc` contains `24`, so `nvm use` inside this directory selects 24.23.0 and a new shell elsewhere stays on 18.

`package.json` sets `"engines": { "node": "24.x" }`. Vercel documents Node.js 24.x as a supported build and function runtime, and `engines.node` overrides the dashboard setting. The range is `24.x` rather than `>=22` or `>=24`, because Vercel maps an open range to the newest major it offers (currently 26.x). `vercel.json` is unchanged: the invoice PDF function stays at 1024 MB and 60 seconds.

## Vulnerabilities

Phase 3 ended at 7 findings: 0 critical, 6 high, 1 moderate.

`npm audit` after this phase: **0 critical, 0 high, 0 moderate, 0 low.**

| Package | Before | After | Result |
| --- | --- | --- | --- |
| sharp | 0.34.5, high | 0.35.6 | Loads on Node 24. libvips 8.18.8. Invoice PNG re-encode and cover resize passed. |
| sanitize-html | 2.13.1, moderate | 2.18.2 | Loads on Node 24. A `javascript:` image, link, form action, SVG SMIL payload, and script were reduced to `<p>Hello</p><img /><a>x</a>go`. |
| puppeteer-core | 24.43.1, high | 25.19.0, pinned | Outside the advisory range that ended at 25.12.0. |
| @puppeteer/browsers | 2.13.2, high | 3.3.0 | No longer depends on extract-zip. |
| extract-zip | 2.0.1, high | not installed | Removed with the old browser downloader. |
| chromium-bidi | 14.0.0, high, via zod 3 | 157.0.8090-0 | Outside the advisory range that ended at 157.0.8081-0. |
| nested zod | 3.25.76, high | 4.6.7, deduped with the app dependency | Above the patched line 4.6.6. |

Puppeteer 26.0.0 also exists. It was not installed. 25.19.0 is the newest 25 release, it is past the advisory, and it is the release that matches Chromium 158. Puppeteer 22.4.1 was not installed. That downgrade is still inside the vulnerable range.

## Chromium

Puppeteer 25.19.0 is built for Chrome for Testing `158.0.8127.88`. `@sparticuz/chromium-min` is pinned to `158.0.0`. The v158 GitHub release no longer publishes `chromium-v158.0.0-pack.tar`. The assets are `chromium-v158.0.0-pack.x64.tar` and `chromium-v158.0.0-pack.arm64.tar`. The invoice route selects the archive from `process.arch`. Vercel functions are x64, so they request the x64 pack. The binary is still downloaded on first use and is not bundled into the function.

On this machine the downloaded x64 pack launched as `HeadlessChrome/158.0.8127.0`. An invoice with a PNG logo and a PNG signature returned HTTP 200, `application/pdf`, 32,978 bytes, starting with `%PDF-`. The local desktop fallback still removes `--no-sandbox`, `--disable-setuid-sandbox`, `--disable-web-security`, `--allow-running-insecure-content`, and the shell headless flag. The serverless binary keeps the argument list that package requires, including `--no-sandbox`, and launches with `headless: "shell"`.

## Dependencies that stayed

Next.js remains 15.5.29. That is the newest 15.5 release and the patched build for the November 2026 advisories, including the Edge `x-middleware-set-cookie` issue fixed after 15.5.28. Next.js 16.5.0 was not installed.

React and React DOM remain 19.2.3. That release is the patched line for the December 2025 React Server Components issues. React 19.3.1 has no advisory that applies to 19.2.3. `react-konva` stays on 19.2.2.

The Phase 3 overrides remain, and each one accepts Node 24:

| Override | Why it stays |
| --- | --- |
| cross-spawn 7.1.2 | Keeps eslint off the vulnerable 7.0.6 release. Engines allow Node 8+. |
| postcss 8.5.34 | Next 15.5.29 still depends on postcss 8.4.31. The override is what clears that finding. Engines allow Node 14+. |
| minimatch 11.0.10 | Only the copy under `@typescript-eslint/typescript-estree`. Engines are Node 20 or 22+, which includes 24. |
| basic-ftp 6.2.6 | No package in the tree depends on it after the Puppeteer upgrade. The pin remains so a later dependency cannot resolve the vulnerable 5.x or 6.2.3 line. |

`@types/node` moved from the Node 22 types to `^24.0.0`. `@types/sanitize-html` moved to 2.16.2, the current type release. sharp 0.35.6 ships its own types, and `tsc` still passes with `@types/sharp` installed.

`npm ci` installed 450 packages from the lockfile and reported 0 vulnerabilities. `npm ls --all` exited 0 with no unmet required dependencies. Every tarball still comes from `registry.npmjs.org`. npm 11 prints that the canvas and esbuild install scripts are not in its new approval list. Both packages still loaded after `npm ci`.

## Functional tests

| Check | Result |
| --- | --- |
| `npm ci` | exit 0, 0 vulnerabilities |
| `npm audit` | 0 |
| `npm ls --all` | exit 0 |
| `npx tsc --noEmit` | exit 0 |
| `npm run build` | exit 0, Next.js 15.5.29 |
| `npm run lint` | exit 1, the same pre-existing `@ts-nocheck`, `no-var`, and `any` findings. Lint was not rewritten. |
| `npm run test:blog` | 30 passed, including admin login, rejected bootstrap password, bad cookies, missing secret, and the login rate limit |
| `npm run test:qr` | 10 passed |
| `npm run test:text` | 4 passed |
| `npm run test:pdf-studio` | 12 passed |
| `npm run test:password` | 5 passed |
| Rate limit, invoice safety, temp mail, speed test | 17 passed |
| Invoice PDF with logo and signature | HTTP 200 PDF from Chromium 158 |
| Temp-mail HTML sanitizer | hostile markup removed |
| Image processing | sharp 0.35.6 produced a 1376×774 WebP cover |
| AI generation | `callGemini` and `generateCover` ran against a stubbed `fetch`. No request left the process. |
| Database sync | With `VERCEL=1` and fake credentials, a stubbed KV store accepted a test buffer and returned the same bytes. Cloudflare was not called. |
| 13 tool pages, `/blog`, `/admin/login`, speed-test ping, invoice geo | HTTP 200 on a local Node 24 production server |

`GET /api/admin/posts` and `POST /api/tempmail` returned 503 on that server. That is the existing fail-closed response when the admin session secret or the temp-mail inbox secret is missing or shorter than 32 characters. The blog suite covers a real login when a test secret is set. The server was stopped after the checks.

## Vercel requirements

- Deploy with Node.js 24.x. `package.json` already requests it. If the dashboard is set to another major, the `engines` field wins for the next deployment.
- Do not raise the invoice function above 1024 MB and do not enable the paid large-body request beta. The 4,400,000 byte upload cap and the streamed PDF response from Phase 3 still apply.
- The function must be able to download `chromium-v158.0.0-pack.x64.tar` from the Sparticuz GitHub release on a cold start. That is the same pattern as the previous v133 pack, with the architecture suffix added.
- Create the D1 database and set `CF_D1_DATABASE_ID` before production traffic. Without it, rate-limited APIs return 503.
- The Phase 1 and Phase 2 secrets are still required: `BLOG_ADMIN_SECRET` and `TEMPMAIL_INBOX_SECRET` of at least 32 characters, the one-time admin email and password, and the Testmail, Gemini, and Cloudflare values. Remove `BLOG_ADMIN_PASSWORD` after the first login.

## Remaining blockers

There is no remaining critical or high dependency vulnerability in `npm audit`.

What is still open is outside this phase:

- `npm run lint` still fails on the existing ported-code lint debt.
- Provider credentials named in the earlier audits still need rotation on those providers.
- Production D1 and the admin and temp-mail secrets have to be set before a deploy. This phase did not deploy.
