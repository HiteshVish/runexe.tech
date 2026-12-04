# Phase 1 security fix report

Date: 2026-12-03  
Scope: critical secret and admin-auth fixes only (fix-plan steps 1–8).  
This work was not deployed. Git history was not rewritten. No provider dashboard was changed.

## Issues fixed

- Gemini, Cloudflare, and Testmail credentials are no longer compiled into the application. Base64 `unpack(...)` values and the PHP fallbacks are gone. Those features read server environment variables only.
- The blog admin is no longer created with a known password. The old seed command cannot recreate that account.
- `BLOG_ADMIN_SECRET` no longer falls back to a committed string. Sessions are signed only when the configured value is at least 32 characters. Changing that value makes existing cookies fail verification.
- The admin row in the local SQLite file `data/blog.db` that still accepted the old password was disabled, and its password hash was replaced with a random scrypt hash. The old password no longer verifies. Blog posts were left in place.
- Every private admin API checks the session itself. Middleware remains a first gate and is not the only check.
- Unauthenticated admin API calls return HTTP 401. A signed-in account that is disabled, or whose role is neither `admin` nor `editor`, returns HTTP 403.
- State-changing admin requests, including login and logout, require a same-origin `Origin` header.
- Failed logins are limited to 8 attempts per IP in a 15-minute window. On Vercel the counter is also stored in Cloudflare KV when those credentials exist, so the limit is shared across instances.

## Files modified

Application and config:

- `lib/blog/ai/config.ts`
- `lib/tempmail/testmail-config.ts`
- `tools/tempmail-config.php`
- `legacy/tools/tempmail-config.php`
- `lib/blog/admin-defaults.ts`
- `lib/blog/admin-users.ts`
- `lib/blog/admin-auth.ts`
- `lib/blog/admin-session.ts`
- `lib/blog/db.ts`
- `lib/blog/media.ts`
- `lib/blog/remote-db.ts`
- `middleware.ts`
- `app/api/admin/login/route.ts`
- `app/api/admin/logout/route.ts`
- `app/api/admin/posts/route.ts`
- `app/api/admin/posts/[slug]/route.ts`
- `app/api/admin/posts/[slug]/publish/route.ts`
- `app/api/admin/posts/[slug]/cover/route.ts`
- `app/api/admin/generate/route.ts`
- `app/api/tempmail/route.ts`
- `app/admin/page.tsx`
- `app/admin/posts/new/page.tsx`
- `app/admin/posts/[slug]/edit/page.tsx`
- `app/admin/posts/[slug]/preview/page.tsx`
- `scripts/seed-admin-user.ts`
- `scripts/seed-blog.ts`
- `lib/blog/__tests__/password.test.ts`
- `.env.example`
- `.gitignore`
- `README.md`
- `package.json`
- `data/blog.db` (admin row locked; post content kept)

Added:

- `lib/blog/admin-policy.ts`
- `lib/blog/admin-guard.ts`
- `lib/blog/admin-page-guard.ts`
- `lib/blog/login-rate-limit.ts`
- `lib/blog/__tests__/admin-security.test.ts`
- `scripts/create-admin-user.ts`
- `docs/audit/PHASE_1_SECURITY_FIX_REPORT.md`

`lib/blog/ai/config.secrets.ts` and `.env.local` were not modified and were not committed. Both are gitignored.

## Before and after

| Behavior | Before | After |
| --- | --- | --- |
| Gemini and Cloudflare credentials | Built into `lib/blog/ai/config.ts`, including base64 values that overrode env | Env only. Missing key: AI routes return 503 and do not call the provider. |
| Testmail credentials | Hardcoded in the TypeScript config and in both PHP configs | Env only. Missing key or namespace: `POST /api/tempmail` returns 503 after the existing in-memory limit. |
| First admin | Inserted automatically. The password was the same as the account email `runexe.tech@gmail.com`. | No automatic known account. `scripts/seed-admin-user.ts` exits 1. |
| Existing database | `data/blog.db` accepted that password. | That row is `disabled`. Its hash is a random scrypt hash. The old password does not verify. |
| Session secret | A committed fallback was used when `BLOG_ADMIN_SECRET` was missing or shorter than 16 characters. | Value is used only when it is at least 32 characters. Otherwise login and private APIs return 503, and admin pages redirect to `/admin/login`. |
| Cookie | `blog_admin_session`, HMAC-SHA256, 7 days, HttpOnly, SameSite=Lax, Secure in production | Same flags. A new secret invalidates old cookies because the HMAC key changed. |
| Admin APIs | Session checked only in middleware | `requireAdmin()` runs inside every private handler before database or AI work. |
| Missing or bad cookie | Middleware redirect | Admin pages still redirect to `/admin/login`. Admin APIs return 401. |
| Disabled account or unknown role with a valid cookie | Not distinguished | HTTP 403. |
| Login errors | Could surface internal messages | Client sees `Invalid credentials` or a generic 503. |
| Repeated failures | Unlimited | 8 failures per IP per 15 minutes, then 429 with `Retry-After`. The 9th attempt is rejected even with the right password. A success clears the bucket. |
| Cross-site admin POST | Not checked in the handler | Missing or foreign `Origin` returns 403. Same-origin browser requests from the existing UI keep working. |

Passwords are still hashed with scrypt (`scrypt$salt$hash`).

## Environment variables required

Set these on the host before the next deploy. `.env.example` contains empty placeholders only.

| Variable | Required when | Notes |
| --- | --- | --- |
| `BLOG_ADMIN_SECRET` | Always, for `/admin` | Random, at least 32 characters. `openssl rand -base64 48`. Rotating it signs everyone out. |
| `BLOG_ADMIN_EMAIL` | First admin on a database with no enabled admin | Used once at startup, and by `scripts/create-admin-user.ts`. |
| `BLOG_ADMIN_PASSWORD` | Same bootstrap | 12–128 characters. Must not be the account email and must not be the removed bootstrap password. Remove it from the host after the first successful login. |
| `GEMINI_API_KEY` | AI blog generation | No built-in key remains. |
| `CF_ACCOUNT_ID`, `CF_API_TOKEN` | Cover images | No built-in values remain. |
| `TESTMAIL_APIKEY`, `TESTMAIL_NAMESPACE` | Temporary email | Both must be set or the API returns 503. |
| `GEMINI_MODEL` and the optional AI limit variables | Unchanged | Defaults stay in `.env.example`. |
| `BLOG_DATA_DIR` | Optional | Overrides the SQLite directory. |

`.gitignore` ignores `.env`, `.env.*`, and `lib/blog/ai/config.secrets.ts`, and keeps `.env.example` tracked (`!.env.example`). Confirmed with `git check-ignore`.

Server-only modules (`import "server-only"`) hold the AI config, Testmail config, password checks, session signing, and the admin gate. The production build completed, which fails if a client component imports those modules.

## Credentials requiring manual rotation

Do this at the providers after this code is the code you will deploy. History was not rewritten, so old commits still contain the previous values. Rotation is what makes those commits useless. No secret values are written here.

1. Gemini API key previously embedded in `lib/blog/ai/config.ts`. Revoke it and create a new one.
2. Cloudflare API token embedded in that same file. Revoke it. The Cloudflare account id in that file was exposed beside the token; review tokens on that account.
3. Testmail API key and namespace embedded in `lib/tempmail/testmail-config.ts`.
4. The separate Testmail API key and namespace embedded in `tools/tempmail-config.php` and `legacy/tools/tempmail-config.php`.
5. The blog admin password. It matched the default admin email. Choose a new password. Do not reuse the email as the password.
6. `BLOG_ADMIN_SECRET`. Generate a new value of at least 32 characters. Do not reuse the old committed fallback.
7. Any copies of the above sitting in the gitignored local files `.env.local` and `lib/blog/ai/config.secrets.ts`. Those files were not printed and were not committed.

## Database migration and admin reset

Local SQLite, already applied on this machine:

- Opening the database runs `lockInsecureAdminAccounts`.
- The account `runexe.tech@gmail.com` is disabled. A check after the change reported `disabled: true`, `oldPasswordStillWorks: false`, and `enabledAdmins: 0`.
- Posts were not deleted. The production build still prerendered the existing blog slugs.

Create the replacement admin locally (this does not print the password):

```bash
BLOG_ADMIN_EMAIL='you@example.com' BLOG_ADMIN_PASSWORD='a-long-unique-password' \
  npx tsx --conditions=react-server scripts/create-admin-user.ts
```

Add `--reset` to replace the password of an existing email and turn that account back on. The command writes the local `data/blog.db` only. It does not call Cloudflare.

Cloudflare KV was not read or written from this machine. Production still has the previous `blog.db` object until the next deploy. On the first serverless start after deploy the app will:

1. Pull the KV object.
2. Disable any admin whose password is still the account email or the removed bootstrap password, and replace that hash.
3. If `BLOG_ADMIN_EMAIL` and `BLOG_ADMIN_PASSWORD` are set and no enabled admin remains, create or re-enable that account.
4. Write the updated database back to KV.

Set those two variables in Vercel before that deploy, sign in, then delete `BLOG_ADMIN_PASSWORD` from the project environment. Later starts leave an already-enabled admin alone.

`scripts/seed-admin-user.ts` is retired and exits 1.

## Test results

Passed in this phase:

- `npx tsc --noEmit` — exit 0.
- `npm run build` — exit 0 (Next.js 15.5.29). Lint is still skipped during build because `eslint.ignoreDuringBuilds` was already true. Admin routes and `/api/admin/*` are dynamic. Blog pages still prerender. The build loaded `.env.local` and did not print secret values. It did not push to Cloudflare KV (`VERCEL` is not set locally).
- `npm run test:blog` — 30 passed, 0 failed. Includes the new admin security test.
- `npm run test:qr` — 10 passed.
- `npm run test:text` — 4 passed.
- `npm run test:pdf-studio` — 12 passed.
- `npm run test:password` — 5 passed. The audit had seen a flaky failure of "includes each enabled category". It passed this run. A future one-draw failure of that assertion is the pre-existing flake, not a Phase 1 regression.

Admin security test (`lib/blog/__tests__/admin-security.test.ts`) covered:

| Case | Result |
| --- | --- |
| Valid editor login | 200. `Set-Cookie` is HttpOnly and SameSite=Lax. `secure` is true when `NODE_ENV=production`. |
| Password equal to the removed bootstrap email | 401 |
| Wrong password | 401 |
| Missing session on `GET /api/admin/posts` | 401 |
| Modified session cookie | 401 |
| Expired session (`maxAge` in the past) | 401, and `verifySessionToken` returns null |
| Disabled account with a still-valid cookie | 403 |
| Login from `Origin: https://evil.example` | 403 |
| `BLOG_ADMIN_SECRET` removed | 503 |
| 8 failures then a 9th attempt after a fresh database read | 401 eight times, then 429 |
| Shared login bucket reaching the limit | unit test passed |

`npm run lint` (`next lint`) — exit 1. This is pre-existing. Findings are in files this phase did not change (`components/site/*`, invoice and temp-mail `@ts-nocheck` / `no-var`, pdf-studio, qr, and `lib/blog/ai/orchestrator.ts`). ESLint on the Phase 1 files reported no remaining problems after an unused import was removed. `next lint` also prints its existing deprecation notice.

No new test failure was left open.

## Production deployment instructions

Do not deploy until the new provider keys exist and the host environment is filled in. This session did not deploy.

1. Revoke the credentials listed above and create replacements. Do this once this source tree is what you intend to ship. Shipping an older build would put the old keys back in the bundle.
2. In the Vercel project, set `BLOG_ADMIN_SECRET` (32+ random characters), `GEMINI_API_KEY`, `CF_ACCOUNT_ID`, `CF_API_TOKEN`, `TESTMAIL_APIKEY`, and `TESTMAIL_NAMESPACE`.
3. Set `BLOG_ADMIN_EMAIL` and `BLOG_ADMIN_PASSWORD` for the one-time bootstrap. Use a new password that is not the email.
4. Deploy this tree through the normal release path.
5. Open `/admin/login` and sign in with that new account. Confirm a private API without a cookie returns 401, and confirm the blog still renders.
6. Remove `BLOG_ADMIN_PASSWORD` from Vercel. Leave `BLOG_ADMIN_EMAIL` only if you still want the bootstrap available when every admin is disabled.
7. Confirm the old Gemini, Cloudflare, and Testmail credentials are rejected by those providers.

Local admin creation with `scripts/create-admin-user.ts` updates `data/blog.db` in the repo. Production ignores that file when KV already has `blog.db`, then applies the lock and the env bootstrap above. The env bootstrap is the path that replaces the production admin.

## Rollback

- Revert the application commit if this release must be undone.
- Keep the updated `data/blog.db` and the KV object written by the new code if the goal is to keep the old password dead. Restoring the previous database file makes that password valid again under the old code.
- The previous seeder only inserted an admin when the table was empty. It will not reset the disabled row. It will insert the known password if the table is emptied.
- Rolling the source back also restores the hardcoded provider keys inside the deployment. Treat a rollback as unsafe until those keys are rotated again. Prefer leaving AI and temp mail returning 503 over putting the keys back in the repo.
- Sessions signed with the new secret stop working if the secret changes or the old fallback returns. That is expected.

## Remaining security risks

Phase 2 was not started. These are still open:

- Temporary email still sends `Access-Control-Allow-Origin: *`, still uses a short mailbox tag, and still returns raw HTML to the browser.
- Invoice PDF rendering still has the HTML and request-fetch issues described in the audit (logo/signature handling, unescaped error HTML, Puppeteer `setContent`).
- The speed-test upload body is still uncapped.
- The homepage still has HSTS only. CSP, `X-Content-Type-Options`, frame denial, and a referrer policy were not added.
- `www.runexe.tech` and `https://runexe.tech` both answered 200 in the audit. No redirect was added.
- `npm audit` findings from the audit were not upgraded. Do not run `npm audit fix --force`.
- Blog storage is still one SQLite blob in KV. Two admin writes can still overwrite each other. Login counters stored only in that blob have the same last-write-wins window. KV sharing for login limits runs only when the Cloudflare env vars are present.
- CSRF protection is an Origin/Host check, not a separate token. The existing admin UI already sends `Origin`. A non-browser client that omits `Origin` cannot perform state-changing admin calls.
- `data/blog.db` is still tracked so the published posts ship with the app. The insecure admin hash in the current file was replaced. Older commits can still contain the previous hash and the provider keys.
- Privacy and terms pages are still missing. The newsletter success state is unchanged.
- Lint is not a build gate.

Stopped here. Phase 2 was not started and nothing was deployed.
