# Monitoring setup

Nothing in this guide was turned on at a vendor. No account was created and no paid plan was selected. Logs go to the process stdout, which on Vercel is the project's log drain.

## What is already in the app

### Process health

`GET /api/health` returns `200` and `{ "status": "ok" }` with `Cache-Control: no-store`. It does not open SQLite, D1, KV, R2, Gemini, or Testmail. A green check means the Next.js process answered. It does not mean the blog database or the rate-limit database is reachable.

`/api/health` is not in the sitemap.

### Dependency checks, separate from the uptime URL

Run these by hand or on a slower schedule. Do not add them to the every-minute health URL.

| Dependency | How to check | Healthy result |
| --- | --- | --- |
| Blog D1 | Save a staging draft, then reload it. | The post is still there after a new serverless instance. The log does not say the write was refused. |
| Rate-limit D1 | Two failed admin logins from one address. | The counter advances. A missing database returns 503, not a successful login. |
| KV read | Public `/blog` on staging before the D1 cutover. | Published posts render. After cutover, KV is not the write path. |
| R2 | Only after a bucket is approved. Upload one cover. | `/media/blog/<file>` still serves it. |
| Gemini | Admin "Generate" on staging with a real key. | A draft appears, or a clear configuration error. No silent KV write. |
| Testmail | Generate an address and send one message to it. | The inbox lists that message and no other tag. |
| Invoice PDF | Download the sample invoice. | A PDF file, HTTP 200, `application/pdf`. |

### Errors

Server exceptions that Next.js reports through `instrumentation.ts` are written as one JSON line: scope, request id, error name, a redacted message cut at 160 characters, and the path with the query string removed.

The browser posts to `/api/client-error` on `window.error` and `unhandledrejection`. The body is a short name and the pathname. The route allows 20 requests a minute per address. It stores nothing.

The same redaction strips bearer tokens, `x-goog-api-key`, Google-style `AIza` keys, Cloudflare-style `AQ.` tokens, assignments that look like passwords or secrets, and JWT-shaped strings.

These are never logged: invoice field contents, generated passwords, raw JWTs, uploaded files, email bodies, and credentials.

Admin, invoice, and tempmail responses are `Cache-Control: private, no-store`. The middleware adds `x-request-id` (the incoming id when it is 8–80 safe characters, otherwise a UUID).

### What Vercel already provides

Vercel function logs and the project's runtime log view are the error sink. They are included with the hosting plan the site already uses. This phase did not enable Vercel Monitoring alerts, Web Analytics, or Speed Insights.

Vercel Web Analytics, if turned on later, is a first-party script. The current public price is usage-based with a free allowance on hobby and a larger allowance on Pro. It sets a cookie and counts page views. It does not need the tool inputs. Do not enable it until the privacy policy names it and the cookie control matches.

Other free-tier options that were not enabled:

| Option | Cost to start | Privacy note |
| --- | --- | --- |
| Vercel logs only | Already included | Stays inside the host. No extra cookie. |
| A free HTTP check (UptimeRobot, Better Stack free tier, or similar) | Free tier, limited monitors | The checker sees only `/api/health`. Do not point it at admin or tool APIs. |
| Sentry free developer quota | Free until the event cap | Would need a DSN and a code change. Not added. |
| Cloudflare Web Analytics | Free, no cookie | Would need a token and a script. Not added. |

## Uptime check, when the owner wants it

1. Deploy first. The URL must be the production or staging origin you intend to watch.
2. Create the monitor by hand. Method GET, URL `https://runexe.tech/api/health`, interval 5 minutes, expected status 200, expected body containing `"ok"`.
3. Alert one email address. A 2-failure threshold avoids paging on a single cold start.
4. Do not send cookies or an `Authorization` header.
5. Do not monitor `/api/admin`, `/api/tempmail`, `/api/invoice`, or `/api/speed-test`.

A failed health check means the process did not answer. It does not tell you which dependency failed. Use the table above after an alert.

## Analytics, not enabled

Recommended events, if the owner later approves one vendor:

- Page view, path only.
- Tool opened, tool id only (`invoice`, `tempmail`, and the other slugs).
- Contact click, the fact of a click on `mailto:info@runexe.tech`.

Do not send invoice fields, passwords, JWTs, file names, file bytes, email addresses typed into tools, or message bodies.

Before the snippet is added:

1. Name the vendor, the purpose, and the cookie in `/privacy`.
2. Keep the cookie control on `/privacy#cookies` honest. Do not load the script before the choice the policy describes.
3. Confirm the script is not on `/admin`.

Until that approval, leave the policy as it is.
