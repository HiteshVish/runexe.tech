# Fix plan

Date: 2026-12-03  
Status: proposal only. No application code was changed. Do not start this work until you approve it.

Order is by risk. Do the P0 block in one change, then deploy, then rotate. Rotating before the fallback code is removed will not stick, because the next deploy still contains the old keys and the old password seed.

## P0 — stop using leaked secrets

Do these in one pull request, then rotate at the providers, then deploy.

1. **Remove built-in secrets from `lib/blog/ai/config.ts`.**  
   `resolveGeminiApiKey`, `resolveCfAccountId`, and `resolveCfApiToken` must return only environment variables. If any are empty, AI routes return 503 and must not call the network. Delete the `unpack` helper.

2. **Move Testmail credentials to environment variables.**  
   Delete the literals in `lib/tempmail/testmail-config.ts`. Add `import "server-only"`. Read `TESTMAIL_APIKEY` and `TESTMAIL_NAMESPACE` from env. Replace `legacy/tools/tempmail-config.php` with a placeholder or delete the real values from the tree. Add both names to `.env.example` with empty values.

3. **Stop seeding a known admin password.**  
   Remove `DEFAULT_ADMIN_PASSWORD` and the email-as-password pair from `lib/blog/admin-defaults.ts`. `ensureAdminUsersSeeded` must not insert a world-known password. Bootstrap the first admin with a one-off local script that prompts for a password, or require `BLOG_ADMIN_EMAIL` plus a password hash you generate offline. Do not commit the new password.

4. **Replace the session secret fallback.**  
   `resolveAdminSessionSecret` must return the env value only when it is at least 32 random characters, and must refuse to sign sessions otherwise. There must be no committed default.

5. **Re-hash the admin in `data/blog.db` after you choose a new password, or stop committing the database.**  
   The current file accepts the default password. Prefer: remove `data/blog.db` from git, keep a seed of published posts as JSON if you need content in the repo, and let production state live only in the real database. If you must ship a database, it must not verify the old password.

6. **Check the session inside every admin handler and admin data loader.**  
   Add one helper, for example `requireAdmin(request)`, and call it from:
   - `app/api/admin/posts/route.ts`
   - `app/api/admin/posts/[slug]/route.ts`
   - `app/api/admin/posts/[slug]/publish/route.ts`
   - `app/api/admin/posts/[slug]/cover/route.ts`
   - `app/api/admin/generate/route.ts`  
   Also call it from admin server pages that read drafts, so a middleware skip is not enough. Keep the middleware.

7. **Rotate, after the code above is what you will deploy.**  
   Gemini API key, Cloudflare API token, Testmail API key, admin password, `BLOG_ADMIN_SECRET`. Revoke the old provider keys so a cloned repo cannot keep spending them. Git history will still contain the old strings. Rotation is what makes that history useless. A history rewrite is optional and dangerous on a shared `main`; do it only if you accept rewriting every clone.

8. **Confirm production env in Vercel** contains the new values and does not rely on the deleted fallbacks. This audit could not see the dashboard.

**Done when:** a clean environment without those env vars cannot log in, cannot call Gemini, and cannot call Testmail. The old password fails against the database you deploy. The old provider keys return 401 from the vendors.

## P1 — abuse and data loss

9. **Temp mail.**  
   Remove `Access-Control-Allow-Origin: *`. Generate a 128-bit tag. Set an HttpOnly cookie with an HMAC of that tag and reject `inbox` unless the cookie matches. Sanitize HTML mail (sandbox iframe with no `allow-scripts`, or a sanitizer). Do not return the provider `raw` object. Rate-limit with a shared store. Take the client IP from Vercel's trusted header, not the first `X-Forwarded-For` hop. Add the lawful-use sentence back onto the Next.js temp-mail page.

10. **Invoice PDF.**  
    Re-encode logo and signature to PNG or JPEG and only emit a `data:image/png;base64` or `data:image/jpeg;base64` URL you built yourself. Ignore the raw `logo_data` string when a file is present. Escape the 422 error HTML. In Puppeteer, abort every request that is not `data:` (request interception). Add a body size limit and a shared rate limit. Do not add `--no-sandbox` on the server path.

11. **Speed test.**  
    Cap the upload body (for example 20 MB) and stop reading past the cap. Rate-limit download and upload by IP. Keep `Cache-Control: no-store`.

12. **Login.**  
    Cap password length before scrypt. Rate-limit failures. Return a fixed error string from the 503 path.

13. **Blog storage.**  
    Replace the single KV blob with a store that has compare-and-swap or use a hosted SQL database. Put new covers in object storage, not data URLs inside the database. Write a restore drill. Until then, do not expect two simultaneous admin edits to both survive.

14. **AI quotas.**  
    Store the daily counter and cost estimate in the same durable store as the posts, not in a module-level `Map`.

15. **Privacy policy and terms.**  
    Add `/privacy` and `/terms`, link them in the footer, and describe invoice processing, temp mail, speed-test IP, the admin cookie, and the AI processors. Delete the newsletter "Subscribed!" state until a real subscription exists.

16. **Security headers.**  
    Add nosniff, frame denial, referrer policy, and a CSP you have tested against the home page, invoice preview, and admin. Keep the HSTS header Vercel already sends.

17. **Canonical host.**  
    301 `www.runexe.tech` to `https://runexe.tech`. Both hosts returned 200 during the audit.

## P2 — quality gate and dependencies

18. **Dependencies.**  
    Upgrade `sharp` to a patched 0.35 release after checking the changelog. Upgrade `puppeteer-core` forward if a fixed release exists. Do not downgrade Next or Puppeteer to the versions `npm audit` printed as "fix available." Re-run `npm audit`.

19. **CI.**  
    Run `npm ci`, `npx tsc --noEmit`, `npm run lint`, the existing `test:*` scripts, and `npm run build`. Turn off `eslint.ignoreDuringBuilds` once lint is clean. Make the password category test deterministic (generate until the categories appear, or assert over many draws with a fixed bound) so a single unlucky draw does not fail CI.

20. **Types.**  
    Remove `@ts-nocheck` from the temp-mail and invoice clients while you are already editing them for XSS. Replace `any` on invoice post data.

21. **Monitoring.**  
    Add error reporting with a scrubber that includes Cloudflare and Testmail token shapes. Add an uptime check. Do not add marketing analytics before the privacy policy.

22. **Images and README.**  
    Use `next/image` for static logos when you touch those components. Remove the Three.js claim from `README.md`.

## Explicitly out of this plan until you ask

- Rewriting GSAP or the home page for LCP. Measure first (checks 24–26 were not verified).
- Splitting SEO landing pages. They are not empty; fix the `www` duplicate first.
- Deleting `legacy/` from git. It is not served (`/legacy/index.html` is 404). Remove the secrets inside it in step 2, and move the archive later if you want a smaller repo.
- `npm audit fix --force`.

## Suggested PR split

| PR | Contents | Ship when |
| --- | --- | --- |
| 1 | Steps 1–8 | Immediately after approval. This is the only PR that must go out before anything else. |
| 2 | Steps 9–14 | Same week. These are the public abuse bugs. |
| 3 | Steps 15–17 | Same week. Legal and host canonicalization. |
| 4 | Steps 18–22 | After the site is safe to leave running. |

## Rollback

PR 1 will log every existing admin out, because the session secret changes. That is intended. Keep the new secret in the host before the deploy so login works for you. If AI or temp mail misconfiguration takes the tools down, leave them returning 503 rather than restoring the hardcoded keys.
