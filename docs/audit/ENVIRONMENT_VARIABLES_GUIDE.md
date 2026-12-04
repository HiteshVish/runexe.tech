# Environment variables

Generated from the code on 4 December 2026. Names only. No values from `.env.local` or the host are included.

Local development reads `.env.local` when it exists. Production values belong in the Vercel project. `RUNEXE_E2E` and the literals in `playwright.config.ts` are for the browser tests. Do not copy them to Vercel.

`NEXT_PUBLIC_` is unused. Nothing in this list is bundled into the client unless the code explicitly reads it on the server.

## Admin

| Name | Required | Purpose | Where to get it | If it is missing |
| --- | --- | --- | --- | --- |
| `BLOG_ADMIN_SECRET` | Required on any host that serves `/admin` | HMAC key for the admin session cookie. At least 32 characters. Rotating it signs everyone out. | `openssl rand -base64 48` | Login and admin APIs return 503. No default secret is used. |
| `BLOG_ADMIN_EMAIL` | Optional | One-time bootstrap when the database has zero enabled admins. | The owner's chosen address | No account is created. An existing enabled admin is left as-is. |
| `BLOG_ADMIN_PASSWORD` | Optional, with the email | Bootstrap password. At least 12 characters, and it must not be the removed default. | A password manager | Bootstrap does nothing. Remove it from the host after the first login. |
| `BLOG_DATA_DIR` | Optional | Directory for `blog.db` and cover files. | A local path | `./data` locally. On Vercel the copy is ephemeral and is not the production store. |

## Cloudflare

| Name | Required | Purpose | Where to get it | If it is missing |
| --- | --- | --- | --- | --- |
| `CF_ACCOUNT_ID` | Required for D1 and R2 | Cloudflare account id for databases and cover storage. | Cloudflare dashboard, Workers overview | D1 and R2 stay off. Cover drawing uses the Workers AI variables below. |
| `CF_API_TOKEN` | Required with the account id | API token with D1 edit on both databases, and R2 edit if a bucket is used. | Cloudflare API tokens | Database and bucket writes stay off. |
| `CLOUDFLARE_ACCOUNT_ID` | Required to draw a cover | Account id in the Workers AI URL. Server only. | Same account id as `CF_ACCOUNT_ID` when one token should not do both jobs | Cover generation returns "Image generation is not configured." |
| `CLOUDFLARE_API_TOKEN` | Required with that account id | Bearer token for `POST /ai/run/@cf/black-forest-labs/flux-1-schnell`. Server only. No cookie header. | Cloudflare API token with Workers AI permission | The same configuration error. A provider failure returns "Image generation is temporarily unavailable." |
| `CF_D1_DATABASE_ID` | Required on Vercel | Rate-limit database only. The app creates `rate_buckets`. | Create a D1 database and copy its id | Admin login, temp mail, invoices, and the speed test return 503 on Vercel. Local dev uses memory. |
| `CF_BLOG_D1_DATABASE_ID` | Required on Vercel before any blog save | Compare-and-swap snapshot of the blog database. Must be a different id from `CF_D1_DATABASE_ID`. | Create a second D1 database after the backup in the deployment guide | Blog saves throw and are not written to KV. Public reads can still use an existing KV snapshot. |
| `CF_R2_BUCKET` | Optional | Cover-image bucket. URLs stay `/media/blog/...`. | Create a bucket only after approval | Covers stay on the local or deployment disk. Drafts are still not public. |
| `CF_IMAGE_MODEL` | Unused by the cover generator | The model is fixed in code to `@cf/black-forest-labs/flux-1-schnell`. | — | Ignored. |
| `CF_IMAGE_STEPS` | Unused by the cover generator | The request always sends 8 steps, the model maximum. | — | Ignored. |

## Gemini and generation limits

| Name | Required | Purpose | Where to get it | If it is missing |
| --- | --- | --- | --- | --- |
| `GEMINI_API_KEY` | Required only to generate posts | Gemini API key. Server only. | Google AI Studio | Generate returns a configuration error. The public site is unaffected. |
| `GEMINI_MODEL` | Optional | Fallback model. | A Gemini model id | `gemini-flash-lite-latest` |
| `GEMINI_RESEARCH_MODEL` | Optional | Research role. | A Gemini model id | Falls back to the writer model, then `GEMINI_MODEL`. |
| `GEMINI_WRITER_MODEL` | Optional | Draft role. | A Gemini model id | Falls back to `GEMINI_MODEL`. |
| `GEMINI_EDITOR_MODEL` | Optional | Edit role. | A Gemini model id | Falls back to the writer model, then `GEMINI_MODEL`. |
| `AI_DAILY_POST_LIMIT` | Optional | Max generated posts per day. | Integer | `3` |
| `AI_RESEARCH_QUERY_BUDGET` | Optional | Research query cap for one run. | Integer | `8` |
| `AI_MAX_GENERATION_COST_USD` | Optional | Soft cost stop. | Number | `2` |
| `AI_GENERATION_COOLDOWN_SECONDS` | Optional | Minimum gap between generations. | Integer | `30` |
| `AI_DUPLICATE_THRESHOLD` | Optional | Title-overlap cutoff. | Number from 0 to 1 | `0.55` |
| `BLOG_CONTRIBUTOR_MODE` | Optional | Reserved. Public generation is not implemented. | Keep `false` | Treated as off. |

## Temporary email

| Name | Required | Purpose | Where to get it | If it is missing |
| --- | --- | --- | --- | --- |
| `TESTMAIL_APIKEY` | Required for the live tool | Testmail.app API key. | testmail.app | The tool returns 503. The e2e mock does not use this key. |
| `TESTMAIL_NAMESPACE` | Required with the key | Inbox namespace. | testmail.app | Same 503. |
| `TEMPMAIL_INBOX_SECRET` | Required with the tool | HMAC key for the inbox cookie. At least 32 characters. | `openssl rand -base64 48` | The tool returns 503. |

## Invoice lookup

| Name | Required | Purpose | Where to get it | If it is missing |
| --- | --- | --- | --- | --- |
| `GST_LOOKUP_ENABLED` | Optional | Must be `true` to call the GST provider. | Set it only when a key exists | GSTIN lookup stays off. Invoices still preview and download. |
| `GST_RAPIDAPI_KEY` | Optional | RapidAPI key for GST lookup. | RapidAPI | Lookup stays off even if the flag is true. |
| `GST_RAPIDAPI_HOST` | Optional | RapidAPI host header. | The provider's host | The request cannot be addressed. Lookup stays off. |
| `CHROME_PATH` | Optional | Chromium binary for PDF rendering. | A local Chrome path, or Vercel's bundled Chromium | The route also checks `PUPPETEER_EXECUTABLE_PATH`, then the serverless Chromium package. |
| `PUPPETEER_EXECUTABLE_PATH` | Optional | Same binary, alternate name. | Host path | Same fallback as `CHROME_PATH`. |

## Other

| Name | Required | Purpose | Where to get it | If it is missing |
| --- | --- | --- | --- | --- |
| `BING_SITE_VERIFICATION` | Optional | Bing meta verification. | Bing Webmaster | The meta tag is omitted. |
| `GEOIP_DOWNLOAD_URL` | Optional | Used only by `scripts/update-geoip.ts`. | A MaxMind or mirror URL the owner trusts | The script keeps its built-in default URL. It does not run during a request. |
| `NODE_ENV` | Set by the host | `production` marks session and inbox cookies `Secure`. | Vercel sets it | Cookies are not marked `Secure`. Fine for local HTTP. Wrong for a public host. |
| `VERCEL` | Set by Vercel | Selects the serverless data path. Also disables `RUNEXE_E2E`. | Vercel | Local mode: SQLite file, memory rate limits, no Cloudflare write. |
| `AWS_LAMBDA_FUNCTION_NAME` | Set by Lambda-style hosts | Same serverless switch as `VERCEL`. | The host | Treated as a local process. |
| `VERCEL_REGION` | Set by Vercel | Label in the speed-test info response. | Vercel | Falls through to `FLY_REGION`, then the string `runexe.tech`. |
| `FLY_REGION` | Unused on Vercel | Alternate region label. | Only if the process is on Fly | The label is `runexe.tech`. |
| `RUNEXE_E2E` | Never in production | Turns on the Testmail and Gemini stand-ins. Ignored when `VERCEL` is set. | Leave unset | Real providers are used when their keys exist. |

## Values that must differ

- `CF_BLOG_D1_DATABASE_ID` and `CF_D1_DATABASE_ID` must not be equal. If they are, blog D1 is treated as not configured and saves are refused.
- `BLOG_ADMIN_SECRET` and `TEMPMAIL_INBOX_SECRET` must be different random strings.
- Do not put `BLOG_ADMIN_PASSWORD` in the client or in a `NEXT_PUBLIC_` name.
