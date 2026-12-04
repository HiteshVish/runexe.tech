# Phase 5 — Code Quality and Refactoring

Date: 2026-12-04. Node.js 24.23.0 through `nvm use`. The machine default stays Node.js 18.20.8 (`nvm alias default` was not changed). Nothing was deployed. No Cloudflare database or bucket was created. `data/blog.db` was not written (208,896 bytes, mtime 2026-12-03 18:38). Public URLs, API contracts, and the visual design were left as they are.

## Lint

`npm run lint` (`next lint`) before the fixes, Node 24.23.0:

| | Count |
|---|---|
| Errors | 243 |
| Warnings | 38 |
| Exit code | 1 |

Errors by rule:

| Rule | Count |
|---|---|
| `no-var` | 218 |
| `@typescript-eslint/no-explicit-any` | 9 |
| `@next/next/no-html-link-for-pages` | 5 |
| `prefer-const` | 5 |
| `@typescript-eslint/ban-ts-comment` (`@ts-nocheck`) | 5 |
| `@typescript-eslint/no-this-alias` | 1 |

Almost all `no-var` errors were in `lib/invoice-ui/invoice-app.ts`. The five `@ts-nocheck` files were `lib/invoice-ui/invoice-app.ts`, `lib/tempmail/tempmail-app.ts`, `lib/home/runexe-home.ts`, `lib/site/site-chrome.ts`, and `lib/image/compress.worker.ts`.

After the fixes:

| | Count |
|---|---|
| Errors | 0 |
| Warnings | 10 |
| Exit code | 0 |

`next.config.ts` now has `eslint.ignoreDuringBuilds: false`. `npm run build` runs lint and still succeeds. The remaining warnings do not fail the build. No ESLint rule was turned off to get there.

Remaining warnings, left because changing them would change the design or the first paint:

- `@next/next/no-img-element` (9). Logos, the image-compressor preview, and PDF page thumbnails stay as `<img>`. `next/image` would change layout, caching, and how local blob previews load.
- `@next/next/no-before-interactive-script-outside-document` in `components/ThemeScript.tsx` (1). The theme script stays before paint so the page does not flash the wrong theme. This app uses the App Router, which has no `pages/_document.js`.

`next lint` also prints that the command is deprecated and will be removed in Next.js 16. The script was not migrated in this phase.

## TypeScript

`npx tsc --noEmit` exits 0. Strict checking is unchanged. No new `@ts-ignore` or `@ts-nocheck` was added. All five existing `@ts-nocheck` directives were removed.

What changed:

- Invoice UI. A `Field` interface covers the inputs, selects, and buttons the script actually touches. `$` and `$$` still return the live query result, so a missing node stays null and existing `if (el)` checks still skip it. The form, row template, and preview frame are checked once; if they are missing, init returns instead of throwing later. PDF error JSON is filtered to issue objects with a string message. Timers use `window.setTimeout` so they stay numbers.
- Home and site chrome. Animation collections, canvas contexts, GSAP tween vars, and event targets are typed. A missing preloader or background canvas returns the cleanup function instead of throwing on the first property read.
- Temp mail. Inbox messages, API payloads, and the rate-limit error are typed. Required page nodes go through one helper.
- Invoice server types. Form posts and the invoice builder use `unknown` records with a type guard, not `any`. IFSC, PIN, and VAT JSON is narrowed before fields are read. GST path lookup returns `unknown`. The GeoIP reader is `Reader<CountryResponse>` from `mmdb-lib`.
- Removed unused imports: `InvoiceItem`, `TaxLine`, and `TaxSummary` in the renderer, `CHARSET` in the password test, and `EngineProgress` in the speed-test engine.

## Cleanup

Removed only after a usage search:

- `isIndia()` in the invoice UI. Nothing in the TypeScript app called it. India GST and export behavior still comes from the mode radios. The copies under `tools/` and `legacy/` were not edited.
- `addTicker` and the ticker list in the home script. Nothing registered a ticker. GSAP ticker lag smoothing and the rest of the teardown stay.
- `isBlank()` in the QR payload builder. Nothing called it. Blank checks in that file are inline.
- Unused `fileInfo` in the invoice form parser. The loop still reads each uploaded file by key.

`var` in the invoice and temp-mail scripts is now `const` or `let`. The invoice download handler no longer aliases `this`. Empty `catch (e)` blocks that ignored the error are `catch` blocks. Intentional `console.error` and the backup/admin CLI logs were kept. There is no `console.log` in the application UI.

Internal links that ESLint flagged (`/#hero` and `/#contact` in the header and footer) now use `next/link`. Class names, `data-magnetic`, labels, and the mobile menu click handler are the same. Other anchors were already accepted by the rule.

The image compressor revokes object URLs from the same array the effect closes over, including URLs created after mount. The paste listener is registered after `addFiles` and lists `addFiles` as a dependency.

Not removed, on purpose: `@pdf-lib/fontkit` (named in the PDF studio plan), `legacy/`, the PHP copies under `tools/`, and `lib/invoice/__tests__/invoice-build.test.ts` (Jest-style, not part of an npm script).

## Business logic review

No tax, PDF, password, compression, or AI formula was changed. The review did not find a calculation that produces a wrong result on valid input.

- Invoice tax. Line taxable amount is rounded to paise. CGST and SGST use one rounded half of the rate, and SGST is that same amount, so the two halves cannot drift by one paisa. IGST is `Math.round(base * rate) / 100`. Export under LUT stays at 0%. A missing description, a zero-only row, more than 100 rows, and a non-object row are already rejected or skipped. Empty and remote image URLs stay rejected by the existing image checks.
- Password generation. Length is clamped, at least one character class is required, ambiguous characters can be removed, and “no repeated characters” fails with a message when the pool is shorter than the length instead of looping. The password tests passed, including the category check that has flaked once in earlier phases.
- PDF compression. Lossless is a pdf-lib rewrite. The other presets rasterize pages to JPEG. Invalid or empty PDF bytes are rejected by the existing validator tests (12 tests passed).
- Image compression. Browser-only. The hook fix above is the only change. Previews are object URLs, not uploads.
- AI blog generation. Prompt building, research gates, duplicate titles, and source URL checks are covered by the blog suite. No live Gemini or Cloudflare call was made.

## Database concurrency

Production still stores the blog as one Cloudflare KV object. `uploadDatabase` re-reads that object, calls `pushMatchesBase`, then PUT. Those are separate requests. An in-memory lock on one Vercel instance does not include the others.

`lib/blog/__tests__/storage.test.ts` now has `KV revision check is not atomic across two writers`. Two isolated readers both observe revision 4. Both pass `pushMatchesBase`. Both PUT. The later body (`writer-b`) is what remains, and the revision counter moves twice (4 to 6). A writer that re-reads after the first PUT is rejected. So the check works only when the second read happens after the first write. Overlapping reads still lose one update.

The optional D1 snapshot path is different. `writeSnapshot` is one `UPDATE ... WHERE id = 1 AND revision = ?`. The existing test `two writers that share a snapshot revision cannot both commit` still passes: the second writer gets `conflict` and the first body stays. That path is not used in production because `CF_BLOG_D1_DATABASE_ID` is unset. It must stay a different database from `CF_D1_DATABASE_ID` (the rate-limit database). This phase did not create that database and did not migrate production.

Remaining production data-loss risk: two Vercel instances can both read the same KV revision and both write. The later PUT wins and the earlier edit is gone. The safe coordination mechanism is the blog D1 snapshot that is already implemented. Turn it on only after that database exists and `CF_BLOG_D1_DATABASE_ID` points at it. Do not put blog bytes in the rate-limit D1 database.

## Tests

| Command | Result |
|---|---|
| `npm ci` (Node 24.23.0) | 451 packages, 0 vulnerabilities |
| `npm audit` | 0 vulnerabilities |
| `npm run lint` | 0 errors, 10 warnings, exit 0 |
| `npx tsc --noEmit` | exit 0 |
| `npm run build` | Next.js 15.5.29, lint ran, 136 pages, exit 0 |
| `npm run test:blog` | 43 passed (42 previous plus the KV race test) |
| `npm run test:qr` | 10 passed |
| `npm run test:password` | 5 passed |
| `npm run test:text` | 4 passed |
| `npm run test:pdf-studio` | 12 passed |
| Security suites (`rate-limit`, `invoice-safety`, `inbox-security`, `limits`) | 17 passed |

`npx next start -p 3465` with `BLOG_DATA_DIR=/tmp/runexe-phase5-http` returned HTTP 200 for all 13 tools, `/blog`, one published post, `/admin/login`, and `/api/speed-test/ping`. The server was stopped. The live blog file was still 208,896 bytes with the same mtime.

npm 11 still warns that `canvas` and `esbuild` install scripts are outside the new allow-list. Both packages were installed. `Unknown env config devdir` is the sandbox npm warning and is not an application error.

## Files changed in this phase

- `components/site/SiteChrome.tsx`, `components/site/SiteFooter.tsx`
- `components/tools/ImageCompressor/ImageCompressorApp.tsx`
- `lib/home/runexe-home.ts`, `lib/site/site-chrome.ts`, `lib/tempmail/tempmail-app.ts`
- `lib/invoice-ui/invoice-app.ts`, `lib/image/compress.worker.ts`
- `lib/invoice/form-data.ts`, `lib/invoice/geo.ts`, `lib/invoice/gst-lookup.ts`, `lib/invoice/lookup.ts`, `lib/invoice/invoice-build.ts`, `lib/invoice/render-invoice.ts`
- `lib/password/generate.ts`, `lib/password/__tests__/generate.test.ts`
- `lib/pdf-studio/operations/compress.ts`, `lib/pdf-studio/store.ts`
- `lib/qr/payloads.ts`, `lib/speed-test/engine.ts`
- `lib/blog/ai/orchestrator.ts` (`prefer-const` only)
- `lib/blog/__tests__/storage.test.ts` (KV race test; this file is still untracked from Phase 4)
- `next.config.ts` (`ignoreDuringBuilds` is now false)

Earlier phase files that were already modified remain in the working tree. They were not reverted.

## Remaining risks

- KV blog sync can still drop one of two overlapping writes until the separate blog D1 snapshot is created and selected. That migration was not done.
- Ten ESLint warnings remain, listed above. They are design constraints, not hidden errors.
- Git history from before Phase 1 still contains old secrets. Rotation was the fix; history was not rewritten.
- `lib/invoice/__tests__/invoice-build.test.ts` is not executed by the npm scripts.
- A page that is missing a required temp-mail, home, or site-chrome element now stops that script instead of throwing a few lines later. A complete page behaves as before.
