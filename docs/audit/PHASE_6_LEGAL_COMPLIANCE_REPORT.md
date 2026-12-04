# Phase 6 — Legal Compliance and User Privacy

Date: 2026-12-04. Node.js 24.23.0 through `nvm use`. The machine default stays Node.js 18.20.8. Nothing was deployed. No Cloudflare resource was created. `data/blog.db` was not written (208,896 bytes, mtime 2026-12-03 18:38).

This page is not a legal opinion. The public privacy and terms pages say the same thing.

## What was implemented

- `/privacy` and `/terms`, using the existing header, footer, type, and colour variables. Each page has its own title, description, and canonical URL.
- Footer links: Privacy Policy, Terms of Service, and Cookie preferences (`/privacy#cookies`).
- Both URLs are in `app/sitemap.ts`. `robots.ts` already allows public pages and blocks `/api/` and `/admin`.
- Cookie preferences that clear the theme choice and the invoice local-storage keys. No marketing consent banner was added, because the site does not load a non-essential tracker.
- The blog newsletter no longer says “Subscribed”. It states that a mailing list is not set up and that no address is saved. The email field was removed so a visitor cannot submit an address that goes nowhere.
- Tool copy was updated only where the old text was incomplete: invoice privacy and tax limits, temporary mail retention and Testmail.app, speed-test caps and ipapi.co, and the password generator’s use of `crypto.getRandomValues`.

## Privacy disclosures (verified against the code)

Contact details used on the pages are the ones already published: `info@runexe.tech`, +91 95540 22084, and +91 93268 09409. No company registration number, GSTIN, or postal address was invented. The sample GSTIN inside the invoice tool was not copied onto the legal pages.

| Area | What the code does |
|---|---|
| Ordinary visits | No account. Requests carry IP, user agent, and URL. No public contact form. |
| Browser-only tools | JSON, Base64, JWT, UUID, hash, image compressor, QR, password, word counter, and PDF Studio do not upload their inputs. |
| Invoice | Preview and PDF are rendered on the server and are not written to a database. Optional lookups call Razorpay IFSC, `api.postalpincode.in`, EU VIES, and a GST provider only when that provider is configured. “Remember on this device” uses `runexe-invoice-profile` and `runexe-invoice-last-number`. Tax totals are arithmetic, not advice. |
| Temporary mail | Testmail.app holds the mail. RunExe does not store messages. The on-screen timer starts at 10 minutes. The `tempmail_inbox` cookie lasts 2 hours, HttpOnly, SameSite=Lax, path `/api/tempmail`, Secure in production. Testmail’s own retention is not defined in this repo and is not claimed. |
| Speed test | Download cap 15 MB, upload read cap 2.5 MB. The IP is shown back to the visitor and sent to ipapi.co for an ISP name. City and country come from hosting headers. Results are not stored as a history. |
| Rate limits | Production stores a SHA-256 of the limit name and IP in Cloudflare D1 when that database is configured. Rows are eligible for deletion after about two hours. Missing D1 fails closed. |
| Admin | `blog_admin_session` is set only after login: HttpOnly, SameSite=Lax, Secure in production, 7 days. |
| Analytics | None. No Tag Manager, advertising pixel, or similar script. Fonts are bundled with the site. Search-engine verification meta tags are not analytics. |
| Editorial AI | Admin blog drafts can use Google Gemini, and covers can use Cloudflare Workers AI. That path is not used by the public tools. |
| Crawlers | `robots.ts` allows search and AI crawlers on public pages. |

## Cookie audit

| Storage | Class | When it is set |
|---|---|---|
| `blog_admin_session` | Essential, admin only | Successful admin login |
| `tempmail_inbox` | Essential to the inbox the visitor just created | Generate address |
| `runexe-theme` (local storage) | Preference, set by the visitor | Theme toggle |
| `runexe-invoice-profile`, `runexe-invoice-last-number` | Preference, opt-in or after a download | Invoice tool |
| Admin `sessionStorage` draft handoff | Admin editing only | AI or editor handoff |

No non-essential cookie or tracker was found. EU and UK consent rules for non-essential cookies therefore do not require a banner on this site. The privacy page says that, and it gives buttons to drop the theme and invoice values. HttpOnly cookies cannot be cleared from that page; the text says so.

A banner was not added. Adding one would imply tracking that does not exist.

## Newsletter

Before: the form prevented the browser submit, cleared the field, and showed “Subscribed!” without saving anything.

After: there is no input and no success state. The blog section says a mailing list is not set up. No email provider was added. Duplicate checks, server validation, and unsubscribe were not built because there is no store. Those belong with a future backend the owner approves. A paid email service was not introduced.

## Tool disclosures

The tools directory already labels each tool “Runs in your browser” or “Server-assisted”. The three server tools are invoice, temporary mail, and the speed test. Guides that were already accurate (JWT signature is not verified, PDF whiteout and certificate limits, QR and image privacy) were left in place. Invoice, temporary mail, speed test, and password copy now match the behaviour above.

## Tests

| Check | Result |
|---|---|
| `npm audit` | 0 vulnerabilities |
| `npm run lint` | 0 errors, 10 existing warnings (images and the theme script) |
| `npx tsc --noEmit` | exit 0 |
| `npm run build` | Next.js 15.5.29, `/privacy` and `/terms` included, exit 0 |
| Blog, QR, password, text, PDF studio, security suites | 43, 10, 5, 4, 12, and 17 passed |

Local `next start` on port 3466, with the blog database pointed at `/tmp`:

- `/privacy` and `/terms` returned 200, with canonical `https://runexe.tech/privacy` and `https://runexe.tech/terms`.
- The sitemap lists both URLs.
- Footer links are present. On a 390px-wide viewport the legal links fit without horizontal overflow.
- “Use system theme” and “Clear saved invoice details” updated the status text and removed the seeded local-storage keys.
- The blog newsletter status says subscriptions are unavailable. The word “Subscribed” is not on the page.
- All 13 tools, `/blog`, one published post, and `/admin/login` returned HTTP 200.

The server was stopped.

## Legal review still required

The terms page marks these as **Review needed**. They are not decided in code:

- The legal owner of the brand and the site (person, partnership, or company), beyond the published name RunExe Technology.
- Governing law, venue, any liability cap, and any indemnity.
- Whether a minimum age should be required.
- Whether any uptime or support promise should be made. None is made now.
- A lawyer should review both pages before they are described as final. The pages say they are not a certificate of compliance.

## Remaining production blockers

These are unchanged by this phase and still block a claim of a finished production privacy program:

- The blog still uses Cloudflare KV for whole-file sync. Overlapping writes can drop one update until the separate blog D1 snapshot is created and selected. That database was not created.
- Host log retention at Vercel and Cloudflare is outside this application and is not stated as a number.
- Testmail.app and ipapi.co keep data under their own policies. This site cannot delete those copies from the privacy buttons.
- There is no mailing-list backend, so newsletter signup stays unavailable.
- Git history from before Phase 1 still contains old secrets. History was not rewritten.

Phase 7 was not started.
