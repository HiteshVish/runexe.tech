# Phase 7 — Technical SEO

Date: 2026-12-04. Node.js 24.23.0 through `nvm use`. The machine default stays Node.js 18.20.8. Nothing was deployed. No Vercel, DNS, or Google Search Console setting was changed. `data/blog.db` was not written (208,896 bytes, mtime 2026-12-03 18:38). The crawl used a copy under `/tmp`.

This work does not claim rankings, search volumes, or a Search Console result. Those were not measured.

## Before and after

| Issue | Before | After |
|---|---|---|
| `www.runexe.tech` | Served the same site as the apex (audit check 46) | A request that still arrives on `www` gets one 301 to `https://runexe.tech`, path and query kept |
| HTTP on the public host | Left to the host | If `x-forwarded-proto` is `http` on `runexe.tech` or `www`, one 301 to `https://runexe.tech` |
| Unknown password lengths and image sizes | Could render the parent tool at a different URL | `/tools/generate-password/99` and `/tools/compress-image-to/10kb` return 404 |
| `16abc` treated as length 16 | `parseInt` accepted it | Only the exact slugs 8, 12, 16, 20, 24, and 32 are valid |
| Landing-page structured data | Several landings used the parent tool URL as the application URL | Each landing's `WebApplication` URL is its own canonical path |
| Breadcrumbs | Present on some PDF and blog pages | Added on the tools index, projects, privacy, terms, the 13 tools, and the tool landings |
| PDF HTML heading | The editor is client-only, so the first HTML response had no `h1` | The first response includes one `h1` and the page lead. The editor still loads in the browser |
| Temporary mail description | Called the inbox a privacy tool | Describes a disposable address for testing. Messages are not stored by RunExe |
| Homepage insight cards | Two cards said "Read article" and linked to `#contact`. One named a GridWorks cloud-bill result that is not a published post | Three cards link to published posts, using those posts' titles and excerpts |
| Service copy | Custom software and AI cards did not say websites or business-process automation | Those phrases are in the visible cards and in the matching Service structured data |
| Share images | Most routes already had a generated 1200×630 card. Privacy, terms, password lengths, and image-size pages did not | Those routes now have the same generated card. Metadata does not replace the existing cards with the logo |
| Organization `telephone` | An array | A string, plus one contact point per published phone number |

## Public URLs checked

The local production server's sitemap listed **62** URLs, all on `https://runexe.tech`, with no duplicates and no `/admin` or `/api/` entries.

Each of the 62 returned HTTP 200 and had:

- one unique title
- one unique meta description
- a canonical equal to the sitemap URL
- one `h1`
- an Open Graph title, description, and image
- a Twitter card of `summary_large_image`
- an `og:image` on the generated `/opengraph-image` route
- no `noindex`

Internal links and same-site images on those pages returned 200. No broken internal link was found in that crawl.

Also checked, and not included in the sitemap:

| URL | Result |
|---|---|
| `/tools/invoice/?x=1` | 308 to `/tools/invoice?x=1` |
| `www` + `/tools/invoice?currency=INR` | 301 to `https://runexe.tech/tools/invoice?currency=INR` |
| HTTP on the apex + `/privacy?from=footer` | 301 to `https://runexe.tech/privacy?from=footer` |
| HTTPS on the apex | 200, no redirect |
| `/admin` | 307 to `/admin/login?from=%2Fadmin`, `X-Robots-Tag: noindex, nofollow` |
| `/api/admin/posts` | 503, `X-Robots-Tag: noindex, nofollow` |
| A known draft, `/blog/managing-tech-debt-in-growing-businesses` | 404 |
| An unknown address | 404, with `noindex` in the page metadata |
| `/privacy/opengraph-image` | 200, `image/png` |

`robots.txt` allows `/`, disallows `/api/` and `/admin` for `*` and the named crawlers, and points at `https://runexe.tech/sitemap.xml`.

Published posts in the local database: 14. Drafts: 3. The sitemap is built from published posts only. Drafts are not given a public URL.

## Metadata coverage

`pageMetadata` still sets an absolute title, description, canonical, Open Graph text, and Twitter text. Share images stay on the route's `opengraph-image` file (1200×630). Privacy, terms, each password length, and each image-size page now have one.

Blog posts use the published title or `seoTitle`, the excerpt or `metaDescription`, and the canonical `/blog/{slug}`. Open Graph type is `article`. The article image in JSON-LD is the cover when it is a normal URL. Data-URL covers are omitted.

## Structured data

Checked on all 62 sitemap pages. JSON parsed. No `aggregateRating`, review, or rating was present. Breadcrumb positions were 1…n. FAQ answers had text. Free-tool offers are price `0` USD, which matches the free tools. `WebApplication.url` matched the page that contained it.

Types in use: Organization, WebSite, WebPage, FAQPage, BreadcrumbList, WebApplication, Blog, BlogPosting, CollectionPage, ItemList, Service (inside the organization catalog), HowTo on PDF pages, CreativeWork on projects. Authors are the organization when the byline is the RunExe editorial team. A personal name would be a Person, without an invented profile.

This does not promise a rich result in Google.

## Tool intent

These are the queries the pages are written for. Volumes were not looked up.

| Tool | Intent the page answers |
|---|---|
| Invoice Generator | Free GST, VAT, or no-tax invoice and PDF |
| Temporary Mail | Disposable address for a sign-up test |
| JSON Formatter | Format, minify, and validate JSON locally |
| Base64 | Encode and decode text or a file, including URL-safe Base64 |
| JWT Decoder | Read header, payload, and expiry. The page says the signature is not checked |
| UUID Generator | Random v4 UUIDs, including a batch |
| Hash Generator | SHA-256 and SHA-512 of text or a file |
| Image Compressor | Compress or resize in the browser, plus the 20 KB–1 MB size pages |
| QR Code Generator | URL, UPI, WiFi, and WhatsApp QR codes |
| Password Generator | A password or passphrase in the browser, plus the length pages |
| Word Counter | Words, characters, and reading time |
| PDF Studio | Edit in the browser, plus merge, split, sign, and the other verb pages |
| Speed Test | Download, upload, and ping against this site |

Related tools are still listed under every guide, with the same category first. Browser-only tools still run in the browser.

## Blog

Published articles have a canonical, a date, the editorial-team author, a cover, `BlogPosting` data, and related articles. Category and search filters on `/blog` do not create extra URLs.

The homepage insight row now links to three published posts instead of the contact anchor. The GridWorks sentence is gone.

A line-by-line fact check of every AI-written article was not done. Two published posts share the Amazon cover file. That is a content issue, not a sitemap duplicate.

## Lead pages

The homepage still has one `h1`, the five service cards, project links that open the live sites, and mailto and tel contact links. The visible service text now names websites and business-process automation. The projects page still links to "Start a project" and the tools. No new testimonials or result numbers were added. The existing homepage FAQ still states a $25k–$150k range; that sentence was already on the page and was not re-verified.

## Domain configuration to apply by hand

Do this in the Vercel project and DNS. It was not applied from this phase.

1. Keep `https://runexe.tech` as the primary domain.
2. Add `www.runexe.tech` to the same project and set it to redirect to the apex with a permanent redirect. The app also redirects if a `www` request reaches Next, so the two settings agree. They do not loop: the second request is already `https://runexe.tech`.
3. Leave Vercel's HTTP-to-HTTPS redirect on. The app redirects only when `x-forwarded-proto` is `http`.
4. DNS: the apex should point at Vercel the way the dashboard shows (A or ALIAS). `www` should be the CNAME Vercel shows. Do not point `www` at a different host.
5. After the DNS change, request `http://www.runexe.tech/tools/invoice?currency=INR` and expect one hop to `https://runexe.tech/tools/invoice?currency=INR`.

## Google Search Console

Do this in the existing account. No account was created here. The site already publishes two Google verification tokens in `app/layout.tsx`.

1. Add a URL-prefix property for `https://runexe.tech`, or a domain property if you want every host. For the domain property, add the TXT record Search Console shows. Do not add a second website property for `www` after `www` redirects.
2. Confirm the existing meta token verifies the URL-prefix property. If it does not, the token in the layout and the token in Search Console do not match. Replace the layout token only after you can see the new one.
3. Submit `https://runexe.tech/sitemap.xml`.
4. Use URL inspection on `/`, `/tools/invoice`, `/privacy`, and one new blog post after it is published.
5. Watch the Pages report for "Crawled – currently not indexed", soft 404s, and any indexed `/admin` URL. Admin and API responses send `noindex`.
6. Use the Performance report for queries and pages. Do not treat a crawl of this repo as that report.
7. Use the Core Web Vitals report, or the CrUX data Search Console shows, after the property has traffic. This phase did not record lab scores.
8. Optional: set `BING_SITE_VERIFICATION` for Bing. It is already read by the layout when present.

## Tests

| Check | Result |
|---|---|
| `npm audit` | 0 vulnerabilities |
| `npm run lint` | 0 errors, 10 existing warnings |
| `npx tsc --noEmit` | exit 0 |
| `npm run build` | Next.js 15.5.29, exit 0 |
| Blog | 43 passed |
| QR | 10 passed |
| Password | 6 passed |
| Text | 4 passed |
| PDF Studio | 12 passed |
| Canonical host | 4 passed |
| Invoice, rate limit, temp mail, speed-test security | 17 passed |

The browser showed the homepage service text, the three real article cards, a working article with related posts, and the Merge PDF page with one `h1` and the file picker. The local server was stopped.

## Still required before calling the SEO setup finished

- Confirm the live `www` and HTTP redirects after the Vercel and DNS settings above. This environment did not change production DNS.
- Verify the site in Search Console and submit the sitemap.
- Review the AI-written posts for factual accuracy before treating them as finished editorial.
- The blog can still lose an overlapping write until the separate blog D1 snapshot is created. That database was not created.
- The homepage FAQ price range and the project descriptions were not newly audited as legal claims.

Phase 8 was not started.
