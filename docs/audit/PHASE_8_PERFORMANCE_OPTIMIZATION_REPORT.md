# Phase 8 — Performance optimization

Local production measurements on 4 December 2026. Node 24.23.0. The server was `next start` on port 3468, using a copy of the blog database at `/tmp/runexe-phase7-http`. The live `data/blog.db` was not written. After this phase it is still 208,896 bytes, last modified 2026-12-03 18:38:18 +0530.

Lighthouse  ran the performance category only, mobile with its default simulated throttling and desktop with `--preset=desktop`. The same script, Chrome flags (`--headless=new --no-sandbox --disable-dev-shm-usage`), and port were used before and after. Scores below are the Lighthouse performance score, 0–100. Times are milliseconds.

There is no CrUX or other field dataset for this local run. Interaction to Next Paint was sampled in a separate Chrome session and is labeled as a lab sample. Total Blocking Time is not used as a substitute for INP.

## Before and after Lighthouse

### Mobile

| Page | Score | LCP | CLS | FCP | Speed Index | TBT | JS bytes | Requests |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Home | 75 → 89 | 3865 → 2906 | 0 → 0 | 1226 → 1059 | 4832 → 3975 | 384 → 229 | 190092 → 188639 | 27 → 28 |
| Projects | 99 → 97 | 1817 → 2046 | 0 → 0 | 913 → 1676 | 2024 → 1839 | 115 → 126 | 197064 → 186580 | 30 → 29 |
| Tools | 99 → 98 | 909 → 907 | 0 → 0 | 909 → 907 | 1647 → 1375 | 100 → 151 | 198299 → 187814 | 27 → 26 |
| Invoice | 97 → 96 | 1066 → 1066 | 0 → 0 | 1066 → 1066 | 1667 → 1594 | 202 → 225 | 209268 → 157093 | 27 → 27 |
| Temporary email | 100 → 100 | 910 → 907 | 0 → 0 | 910 → 907 | 1084 → 1033 | 54 → 45 | 198573 → 146398 | 25 → 23 |
| JSON formatter | 100 → 100 | 911 → 907 | 0 → 0 | 911 → 907 | 1156 → 907 | 38 → 34 | 191594 → 139419 | 26 → 24 |
| Base64 | 100 → 100 | 913 → 907 | 0 → 0 | 913 → 907 | 1074 → 907 | 88 → 35 | 192891 → 140716 | 26 → 24 |
| JWT decoder | 100 → 99 | 910 → 1394 | 0 → 0 | 910 → 1394 | 1151 → 1394 | 75 → 72 | 193051 → 140876 | 26 → 24 |
| UUID generator | 92 → 94 | 3243 → 3034 | 0 → 0 | 1496 → 909 | 1496 → 1009 | 38 → 51 | 191928 → 139753 | 26 → 24 |
| Hash generator | 100 → 100 | 908 → 906 | 0 → 0 | 908 → 906 | 1101 → 906 | 41 → 33 | 192366 → 140191 | 26 → 24 |
| Image compressor | 99 → 100 | 918 → 910 | 0 → 0 | 918 → 910 | 1220 → 910 | 115 → 34 | 267231 → 179254 | 49 → 45 |
| QR code | 100 → 100 | 909 → 907 | 0 → 0 | 909 → 907 | 1127 → 907 | 50 → 68 | 208472 → 156297 | 28 → 26 |
| Password generator | 100 → 100 | 910 → 908 | 0 → 0 | 910 → 908 | 1242 → 908 | 19 → 28 | 200270 → 148095 | 27 → 25 |
| Word counter | 99 → 100 | 941 → 908 | 0 → 0 | 941 → 908 | 1315 → 908 | 131 → 31 | 194363 → 142188 | 27 → 25 |
| PDF Studio | 81 → 93 | 4977 → 3122 | 0.008 → 0.008 | 911 → 910 | 1371 → 1361 | 120 → 83 | 386947 → 197123 | 42 → 40 |
| Speed test | 63 → 60 | 1549 → 909 | 0.010 → 0.009 | 1549 → 909 | 6776 → 89912 | 45590 → 44901 | 199134 → 146959 | 132 → 150 |
| Blog | 70 → 94 | 4069 → 2489 | 0 → 0 | 1065 → 1062 | 2873 → 1978 | 659 → 209 | 199649 → 196505 | 35 → 35 |
| Article | 86 → 96 | 4071 → 2412 | 0 → 0 | 917 → 909 | 1616 → 1280 | 124 → 142 | 199649 → 196505 | 29 → 29 |
| Admin login | 99 → 99 | 1567 → 1645 | 0 → 0 | 1567 → 1645 | 1567 → 1645 | 74 → 31 | 198089 → 135894 | 26 → 22 |

### Desktop

| Page | Score | LCP | CLS | FCP | Speed Index | TBT | JS bytes | Requests |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Home | 97 → 98 | 313 → 289 | 0.006 → 0.005 | 313 → 289 | 1659 → 1487 | 91 → 12 | 190092 → 188639 | 27 → 28 |
| Projects | 100 → 100 | 402 → 250 | 0.009 → 0.009 | 402 → 250 | 640 → 586 | 0 → 1 | 197064 → 186580 | 30 → 29 |
| Tools | 100 → 100 | 249 → 253 | 0 → 0 | 249 → 253 | 549 → 614 | 0 → 20 | 206780 → 196295 | 32 → 31 |
| Invoice | 100 → 100 | 288 → 288 | 0.037 → 0.037 | 288 → 288 | 464 → 501 | 0 → 0 | 209268 → 157093 | 27 → 27 |
| Temporary email | 100 → 100 | 247 → 362 | 0 → 0 | 247 → 362 | 347 → 398 | 0 → 0 | 198573 → 146398 | 25 → 23 |
| JSON formatter | 100 → 100 | 247 → 247 | 0 → 0 | 247 → 247 | 359 → 322 | 0 → 0 | 191594 → 139419 | 26 → 24 |
| Base64 | 100 → 100 | 249 → 366 | 0 → 0 | 249 → 366 | 322 → 366 | 0 → 0 | 192891 → 140716 | 26 → 24 |
| JWT decoder | 100 → 100 | 249 → 247 | 0 → 0 | 249 → 247 | 337 → 327 | 0 → 0 | 193051 → 140876 | 26 → 24 |
| UUID generator | 100 → 100 | 712 → 675 | 0 → 0 | 248 → 365 | 354 → 369 | 0 → 0 | 191928 → 139753 | 26 → 24 |
| Hash generator | 100 → 100 | 253 → 246 | 0.007 → 0.007 | 253 → 246 | 355 → 378 | 0 → 0 | 192366 → 140191 | 26 → 24 |
| Image compressor | 100 → 100 | 421 → 251 | 0 → 0 | 421 → 251 | 424 → 332 | 0 → 0 | 267231 → 179254 | 49 → 45 |
| QR code | 100 → 100 | 405 → 258 | 0.001 → 0.001 | 405 → 258 | 420 → 435 | 0 → 0 | 208472 → 156297 | 28 → 26 |
| Password generator | 100 → 100 | 264 → 255 | 0.001 → 0.001 | 264 → 255 | 571 → 443 | 10 → 0 | 200760 → 148585 | 34 → 32 |
| Word counter | 100 → 100 | 409 → 403 | 0 → 0 | 409 → 403 | 424 → 403 | 0 → 0 | 194363 → 142188 | 27 → 25 |
| PDF Studio | 98 → 100 | 1014 → 689 | 0.044 → 0.044 | 367 → 252 | 531 → 428 | 0 → 0 | 386947 → 197123 | 44 → 42 |
| Speed test | 68 → 60 | 265 → 266 | 0.005 → 0.002 | 265 → 266 | 1461 → 32636 | 7606 → 7219 | 199134 → 146959 | 835 → 1131 |
| Blog | 99 → 100 | 1038 → 589 | 0 → 0 | 294 → 317 | 653 → 810 | 10 → 44 | 199649 → 196505 | 35 → 35 |
| Article | 99 → 100 | 1031 → 579 | 0 → 0 | 406 → 255 | 497 → 449 | 0 → 0 | 199649 → 196505 | 32 → 29 |
| Admin login | 100 → 100 | 437 → 261 | 0 → 0 | 437 → 261 | 437 → 298 | 0 → 0 | 198089 → 135894 | 26 → 22 |

JS bytes are the sum of script `transferSize` during that Lighthouse run. Password desktop request counts differ slightly from the mobile run because Chrome requested a different set of small assets. That difference was already present before this phase.

## Core Web Vitals and the targets

Targets were mobile performance 90+, desktop 95+, LCP 2.5s or less, INP 200ms or less, and CLS 0.1 or less. These were targets, not guarantees.

CLS is under 0.1 on every measured page. The highest values are PDF Studio desktop at 0.044 and the invoice page desktop at 0.037, both unchanged by this phase.

Desktop performance is 98–100 on every page except the speed test. Desktop LCP is under 2.5s on every page, including the speed test (266ms).

Mobile pages at or above 90, with LCP at or under 2.5s: projects, tools, invoice, temporary email, JSON, Base64, JWT, hash, image compressor, QR, password, word counter, blog (LCP 2489ms), article (LCP 2412ms), and admin login.

Mobile pages that miss a target:

- **Home, score 89, LCP 2906ms.** The LCP element is still `div#preloader > img.pl-mark`. After the change the image is a 24KB WebP with `fetchpriority=high`, and Lighthouse reports the resource itself loaded in 18ms with a 36ms discovery delay. The remaining time is element render delay. The mark fades and wipes in from opacity 0 over 0.7s, and simulated mobile CPU stretches that animation. Removing or shortening the wipe would change the intro. It was left in place. Desktop home is 98 with LCP 289ms.
- **PDF Studio, score 93, LCP 3122ms.** This is a large improvement from 81 and 4977ms. The LCP element is the lead paragraph. The heavy editor (pdf.js, pdf-lib, Konva) is no longer in the first download. The simulated LCP is still above 2.5s; the audit's own render-delay subpart for that element is 331ms. Desktop is 100 with LCP 689ms.
- **UUID generator, score 94, LCP 3034ms.** The late LCP element is the generated UUID list, which is what the tool draws on load. Generation was not delayed to move that text outside the measurement window. Desktop LCP is 675ms and the score is 100. First contentful paint on mobile improved from 1496ms to 909ms.
- **Speed test, mobile 60 and desktop 60.** The page starts a download and upload about 360ms after it opens. That work is the product. This phase did not shorten the caps, delay the start, or move the transfer outside Lighthouse's window. The score moved from 63/68 to 60/60 because the trace captured a different amount of test traffic (mobile 132 → 150 requests, desktop 835 → 1131). Script transfer on that page still fell from 199KB to 147KB. A quiet-page score would describe a different product.

### INP

No field INP is available. A local headless Chrome session recorded Event Timing entries:

| Sample | Worst event duration |
| --- | ---: |
| Homepage theme toggle, desktop, no CPU throttle | 80ms |
| Homepage theme toggle, mobile viewport, no CPU throttle | 64ms |
| JSON Format click, desktop, no CPU throttle | 40ms |
| Word counter typing, mobile viewport, no CPU throttle | 48ms |
| Word counter typing plus theme toggle, mobile viewport, 4× CPU | 96ms |

A desktop click on the Projects link navigated before an event entry was recorded, so that interaction has no duration. These are lab samples on localhost, not field INP. Every recorded sample is under 200ms. They do not prove the field metric.

## JavaScript

GSAP is imported from the homepage effect after the first paint, instead of being part of the module that renders the HTML. Lenis and the site canvas start from a dynamic import as well, and the homepage no longer loads the Lenis stylesheet a second time. The site chrome still starts smooth scrolling and the background; they begin on the next turn rather than inside `useLayoutEffect`.

Route script transfer fell on every page. The shared client runtime is still about 104KB. The largest route changes in the production build:

| Route | First-load JS after this phase | Lighthouse script transfer before → after |
| --- | ---: | --- |
| Home | 112KB | 190KB → 189KB |
| PDF editor | 108KB | 387KB → 197KB |
| Image compressor | 114KB | 267KB → 179KB |
| Invoice | 126KB | 209KB → 157KB |
| Word counter | 111KB | 194KB → 142KB |
| JSON formatter | 108KB | 192KB → 139KB |
| Admin login | 109KB | 198KB → 136KB |

PDF Studio loads pdf.js, pdf-lib, and the Konva workspace when a document is opened. The landing page keeps the heading, the lead, and the file picker. Image ZIP creation loads JSZip on the download click. Browser-only tools still do their work in the page. Nothing in this phase uploads a tool file.

The homepage script total barely changed because GSAP still downloads during the intro, which is required for the wordmark and hero sequence. It is no longer on the critical parse of the first HTML.

## Images

Preloader and navigation logos were resized and encoded as WebP. The PNG originals remain for anything that still references them, including the generated social card, which still reads `logo-trimmed-dark.png`.

| File | Before | After |
| --- | ---: | ---: |
| `logo-rx.png` 610×319 | 85,171 | `logo-rx.webp` 480×251, 24,270 |
| `logo-rx-dark.png` | 84,792 | `logo-rx-dark.webp` 480×251, 25,030 |
| `logo-word.png` 374×160 | 25,150 | `logo-word.webp` 280×120, 8,132 |
| `logo-word-dark.png` | 27,361 | `logo-word-dark.webp` 280×120, 9,260 |
| `logo-trimmed.png` 680×160 | 56,436 | `logo-trimmed.webp` 360×85, 11,312 |
| `logo-trimmed-dark.png` | 59,958 | `logo-trimmed-dark.webp` 360×85, 12,272 |

The preloader marks use the displayed aspect (226×118) and the wordmarks use 121×52. Navigation and footer logos use 178×42, which matches the 42px CSS height. Both theme logos stay in the DOM and the existing light/dark CSS still shows one of them. They were not converted to `next/image`, because that component's wrapper keeps a box for the hidden logo.

Blog covers in `public/assets` now go through `next/image` at quality 80, with `sizes` for the featured card, the article hero, and the smaller cards. The featured image and the article hero use `priority`. Covers served from `/media/blog` or a data URL stay as a normal image, because the optimizer cannot read those sources and the database paths were not changed. The image config serves WebP rather than AVIF so the first encode stays cheap. A warmed 750px-wide WebP of the Amazon cover was 76,436 bytes, against the 338KB JPEG source. At 1200px wide it was 157,188 bytes. Cropping is still `object-fit: cover`.

Project images were already small WebP files and were left as they are.

ESLint still warns on the theme logos, the image-compressor blob previews, the PDF page thumbnails, and the pre-paint theme script. Those images are either a swapped pair or object URLs created in the browser. `next/image` does not apply to them. The theme script stays `beforeInteractive` so the first paint does not flash the wrong theme.

## Animation

There is no Three.js in this site. The motion stack is GSAP, Lenis, and a 2D canvas.

The preloader, hero timeline, particle field, and custom cursor are unchanged in appearance. Reduced motion still skips Lenis, draws the background once, and removes the preloader immediately. While the tab is hidden, the Lenis frame loop and the background frame loop stop, and they start again when the tab is visible. Listeners are still removed through the existing abort controller, and Lenis is still destroyed on cleanup.

On a normal headless Chrome load the preloader was gone 2.0 seconds after `DOMContentLoaded`, overflow was restored, and the hero heading read "We build software that executes." The in-IDE browser tab did not advance animation frames, so the preloader stayed on top there and a click could not pass through it. That session is not the measurement used above.

## Caching and APIs

Public static pages respond with `Cache-Control: s-maxage=31536000`. The sitemap is `public, max-age=0, must-revalidate`. Publishing still calls the existing `revalidatePath` for the blog layout and `sitemap.xml`.

`/admin`, `/api/admin`, `/api/tempmail`, and `/api/invoice` now send `Cache-Control: private, no-store`. Invoice routes already set `no-store` on their own responses. A request to `/api/tempmail` without an inbox cookie returned 503 with `private, no-store`. Rate limits, the admin session cookie, and the blog revision check were not changed.

Local time to first byte in the Lighthouse traces was about 7–9ms, so caching headers do not move these lab scores. They matter once a shared cache sits in front of the site.

## Tools

| Tool | What this phase did |
| --- | --- |
| PDF Studio | pdf-lib, pdf.js, and the Konva workspace load when a file is opened. Landing JS transfer fell from 387KB to 197KB. Memory cleanup in the engines was already in place and was not weakened. |
| Image compressor | JSZip loads when the visitor downloads a ZIP. Processing still uses the existing browser canvas path. |
| Invoice | Live preview stays debounced at 450ms. PIN lookup stays 600ms and VAT lookup stays 700ms. Tax math was not changed. |
| Speed test | Caps and auto-start were left as they are so the measurement stays the measurement. |
| Word counter | Counts already wait 50ms once the text passes 100,000 characters. Shorter text still updates immediately. |
| JSON formatter | Parse and stringify run when Format, Minify, or Validate is clicked, not on each keystroke. |
| Password and UUID | Still use `crypto.getRandomValues`. No shortcut was added. |
| Other six tools | They already scored 99–100 on mobile. Their script transfer fell because Lenis is no longer in the first chunk. Behavior was not changed. |

## Files changed in this phase

- `app/page.tsx` — preload the two preloader marks
- `app/blog/page.tsx` — featured cover through the image component
- `components/blog/CoverImage.tsx` — new cover component
- `components/blog/ArticleView.tsx`
- `components/blog/PostCard.tsx`
- `components/home/HomePage.tsx` — load GSAP after paint; drop the second Lenis stylesheet
- `lib/home/home-body.ts` and `lib/home/home-body.html` — WebP preloader marks with dimensions
- `components/site/SiteChrome.tsx` — deferred chrome startup, WebP logos
- `components/site/SiteFooter.tsx` — WebP logos
- `lib/site/site-chrome.ts` — pause frame loops while the tab is hidden
- `lib/pdf-studio/store.ts` — load pdf.js and pdf-lib from the actions that open a file
- `components/tools/PdfStudio/PdfStudioApp.tsx` — load the workspace after a document is open
- `components/tools/ImageCompressor/ResultCard.tsx` — load JSZip on ZIP download
- `next.config.ts` — WebP image output; `private, no-store` on admin, temp mail, and invoice
- `public/assets/logo-rx.webp`, `logo-rx-dark.webp`, `logo-word.webp`, `logo-word-dark.webp`, `logo-trimmed.webp`, `logo-trimmed-dark.webp`

## Automated checks

| Check | Result |
| --- | --- |
| `npm audit` | 0 vulnerabilities |
| `npm run lint` | 0 errors, 9 warnings (theme script, 4 logo images, 4 compressor previews, 1 PDF thumbnail). Previously 10 warnings. Blog covers no longer warn. |
| `npx tsc --noEmit` | passed |
| `npm run build` | Next.js 15.5.29, passed, 140 static pages |
| QR tests | 10 passed |
| Password tests | 5 passed and 1 failed on the first two runs. Eight further runs were 6 passed and 2 failed. The failing assertion requires one of `!@#$` even though the generator only guarantees one character from the longer symbol set. The generator was not changed in this phase. |
| Text tests | 4 passed |
| PDF Studio tests | 12 passed |
| Blog tests | 43 passed |
| Canonical host | 4 passed |
| Invoice safety, rate limit, temp mail, speed-test limits | 17 passed |
| Sitemap | 62 unique URLs, all HTTP 200 on the local server |

Headless Chrome confirmed the homepage intro completes, the Amazon article renders its cover (decoded 1100×614), and PDF Studio shows its heading and file input. The in-IDE screenshot call timed out, and that tab did not advance the intro, so those two checks are the ones that were not visually captured there.

## Remaining issues

- Mobile homepage performance is 89 and LCP is 2.9s because the preloader mark is invisible at the start of its wipe. Getting under 2.5s means changing that intro.
- Mobile PDF Studio LCP stays above 2.5s in the simulated score even though the editor libraries are deferred. Desktop is 100.
- Mobile UUID LCP stays above 2.5s because the generated list is the largest text and it appears after hydration.
- The speed test score is the test running. It will stay low in lab runs that include the transfer.
- A few mobile scores moved by one or two points while script bytes fell (projects 99→97, tools 99→98, invoice 97→96, JWT 100→99). They remain above 90. Treat the one-point moves as run noise.
- Theme logos, compressor previews, and PDF thumbnails remain `<img>` on purpose.
- Duplicate CSS was not stripped. Lighthouse reported no unused-CSS savings on the homepage, and the render-blocking stylesheets are the route CSS Next emits. Fonts already use `font-display: swap`. IBM Plex Mono is not preloaded. Sora and Inter stay preloaded because they are the UI type.

## Production verification

Nothing was deployed. Before treating the lab numbers as production numbers, check the deployed site:

- Run the same Lighthouse set against `https://runexe.tech` after deploy. Local TTFB was about 9ms, so production latency will move LCP.
- Confirm the homepage intro finishes on a phone and that reduced-motion still skips it.
- Confirm a published cover still updates after `revalidatePath`, and that admin, invoice, and temp-mail responses stay `private, no-store`.
- Field LCP, INP, and CLS come from Search Console or CrUX after the deploy has traffic. This report does not contain those figures.

Phase 8 stops here. Phase 9 was not started.
