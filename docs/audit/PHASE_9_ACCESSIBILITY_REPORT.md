# Phase 9 — Accessibility and usability

Local measurements on 4 December 2026. Node 24.23.0 for the build, tests, and browser runs. The server was `next start` on port 3468, using a copy of the blog database at `/tmp/runexe-phase7-http`. The live `data/blog.db` was not written. After this phase it is still 208,896 bytes, last modified 2026-12-03 18:38:18 +0530.

Lighthouse accessibility used the desktop preset and Chrome flags `--headless=new --no-sandbox --disable-dev-shm-usage`. Headless Chrome loads the light theme unless `localStorage` `runexe-theme` is set to `dark` before navigation, so the Lighthouse scores below are the light theme. Dark theme was measured separately with axe-core 4.10.3 (`wcag2a`, `wcag2aa`, `wcag21aa`, `wcag22aa`) after `networkidle0` and a 700ms settle, and the homepage was measured again 3.5s after load so the intro fade had finished.

These are automated checks. They are not a WCAG 2.2 AA conformance claim. No screen reader was used. The in-IDE browser was not used for this phase. Keyboard, contrast, and reduced-motion checks were run in headless Chrome.

`/admin` redirects to `/admin/login?from=%2Fadmin` when there is no session. The signed-in dashboard was not measured. No credentials were read or printed.

## Accessibility scores before and after

Desktop Lighthouse accessibility, 0–100. The after column is the final light build. Every after page had an empty failing-audit list.

| Page | Before | After | Failing audits before |
| --- | ---: | ---: | --- |
| Home | 94 | 100 | color-contrast, landmark-one-main |
| Projects | 95 | 100 | color-contrast, landmark-one-main |
| Tools | 95 | 100 | color-contrast, landmark-one-main |
| Invoice | 88 | 100 | aria-required-children, color-contrast, label-content-name-mismatch, label, landmark-one-main |
| Temporary email | 94 | 100 | color-contrast, landmark-one-main |
| JSON formatter | 95 | 100 | color-contrast, landmark-one-main |
| Base64 | 95 | 100 | color-contrast, landmark-one-main |
| JWT decoder | 95 | 100 | color-contrast, landmark-one-main |
| UUID generator | 95 | 100 | color-contrast, landmark-one-main |
| Hash generator | 95 | 100 | color-contrast, landmark-one-main |
| Image compressor | 95 | 100 | color-contrast, landmark-one-main |
| QR code | 95 | 100 | color-contrast, landmark-one-main |
| Password generator | 91 | 100 | color-contrast, landmark-one-main, target-size |
| Word counter | 87 | 100 | aria-required-children, color-contrast, dlitem, landmark-one-main |
| PDF Studio | 95 | 100 | color-contrast, landmark-one-main |
| Speed test | 95 | 100 | color-contrast, landmark-one-main |
| Blog | 95 | 100 | color-contrast, landmark-one-main |
| Article | 94 | 100 | color-contrast, label-content-name-mismatch, landmark-one-main |
| Privacy | 94 | 100 | color-contrast, landmark-one-main |
| Terms | 94 | 100 | color-contrast, landmark-one-main |
| Admin login | 98 | 100 | landmark-one-main |
| Admin (redirects to login) | 98 | 100 | landmark-one-main |

Two dark-only CSS rules were added after that 22-page light run: selected controls and the homepage project button use `#8B1A1A` with white text when `html[data-theme="dark"]`. Those selectors do not apply in the light theme, which already used `#8B1A1A` for the same fills. The light run was not repeated after that edit.

### Dark theme, axe-core

Before the dark-theme edits, a settled axe pass reported serious `color-contrast` on white text over `#D45C5C` (axe ratio 3.82) for the invoice download button, password copy button, PDF “Select PDF files”, the selected speed-test mode, blog primary buttons and the pressed category tab, and the admin sign-in button. The article table of contents and citation markers were `#D45C5C` on `#1e1e1e` (axe ratio 4.35). Every public page also failed `link-name` on `a.nav-logo` because the dark logo was `alt=""` and `aria-hidden` while the light logo was `display: none`. Invoice failed `scrollable-region-focusable` on `#previewScroll`. PDF Studio failed `nested-interactive` because the drop zone was `role="button"` and contained the “Select PDF files” button.

After the edits, the same 21-page axe pass (homepage, projects, tools, all 13 tools, blog, article, privacy, terms, admin login) reported no serious or critical violations and no moderate violations, except the homepage when it was scanned at 700ms. At that moment the hero button was still fading in and axe reported contrast 1.07. The same homepage, scanned at 3.5s with the button at opacity 1, background `rgb(139, 26, 26)` and color `rgb(255, 255, 255)`, had no serious or critical violations.

## Contrast

Ratios below are the WCAG relative-luminance formula. Normal text needs 4.5:1. Large text and non-text UI need 3:1.

Secondary text used `--ink-40` at alpha 0.4, about `#9d9d9d` on `#FAFAFA`, ratio 2.60. Both themes now use a darker secondary and a still-darker tertiary so the hierarchy stays intact:

| Token | Approximate color | Surface | Ratio |
| --- | --- | --- | ---: |
| Light `--ink-60` at 0.74 | `#4e4e4e` | `#FAFAFA` | 7.97 |
| Light `--ink-40` at 0.62 | `#6a6a6a` | `#FAFAFA` | 5.18 |
| Dark `--ink-60` at 0.78 | `#c2c1be` | `#161616` | 10.05 |
| Dark `--ink-40` at 0.62 | `#9f9e9c` | `#161616` | 6.76 |

The homepage code panel stays `#161616` in both themes. Comments and bar labels there use `#a3a3a3` (7.17 on `#161616`). The light preview bar sits on `#FAFAFA`, where `#a3a3a3` is 2.42, so that bar uses `--ink-60`.

Light brand red `#8B1A1A` is 8.90 on `#FAFAFA` and 9.29 under white. Dark accent text moved from `#D45C5C` (4.35 on `#1e1e1e`) to `#E06A6A` (5.11 on `#1e1e1e`, 5.55 on `#161616`, 6.04 on `#0B0B0B`). White on `#E06A6A` is 3.26, so solid dark-theme buttons, pressed segments, QR chips, and the homepage project button keep the fill at `#8B1A1A`.

Success green `#2f9e44` is 3.30 on `#FAFAFA`. Light success text is `#0f7a34` (5.45 on white, 5.22 on `#FAFAFA`). Dark speed-test success stays `#51cf66` (9.18 on `#141414`). PDF muted text in light is black at alpha 0.68, about `#5c5c5c` on `#FAFAFA` (6.41). Dark muted text is the light ink at alpha 0.78.

Focus rings are a 2px solid `--crimson` outline with a 2px offset. Light crimson on `#FAFAFA` is 8.90. Dark `#E06A6A` on `#0B0B0B` is 6.04. Both clear the 3:1 UI-component threshold. Axe `color-contrast` covers placeholders, links, buttons, and error text that are in the accessibility tree. None of those failed on the settled light Lighthouse run or the settled dark axe run.

The palette is the same crimson, ink, and paper. Dark accent text is one step lighter, and dark solid fills stay the original crimson so white labels remain readable.

## Keyboard navigation

Headless Chrome on the final server:

- The first Tab on the homepage lands on “Skip to content”, removes `#preloader`, and leaves that link focused.
- Enter on the skip link moves focus to `main#content`. The outline is the solid focus ring. The skip handler calls `focus({ preventScroll: true })` because the site chrome intercepts hash clicks and would otherwise only scroll.
- With `prefers-reduced-motion: reduce`, the preloader is absent after load and `#hero` opacity is 1.
- At a 390×844 viewport, activating the menu button sets `aria-expanded="true"` and moves focus to the first menu link. Escape sets `aria-expanded="false"` and returns focus to the button named “Open menu”.
- Invoice logo and signature controls take their names from the visible text (“Upload logo Click or drop an image”, “Upload signature / chop …”). The quantity field’s accessible name is “Quantity”. The preview status node is `role="status"`.

Public pages that are not the admin shell wrap their content in `main#content` with `tabindex="-1"`. Admin login and the admin shell each have their own `main#content`. The skip link is the first focusable control and is visually off-screen until focused.

Dialogs in this site are the mobile menu and tool panels that already toggle `aria-expanded`. The menu is the one that traps focus while open and restores it on Escape. No separate modal library was added.

## Tool changes

- Invoice. Line inputs have accessible names (description, HSN or SAC, quantity, unit, price, discount, tax). Validation messages get ids and the highlighted fields use `aria-invalid` and `aria-describedby`. The issue list is not given a list role it does not implement. Preview and download status use `role="status"`. Totals use `aria-live="polite"`. The preview scroller is focusable and named “Invoice preview”.
- Temporary email. The address field and copy button are named. Unread rows expose “Unread” in the accessible name and as text. The inbox status is a visually hidden `role="status"` that announces a manual refresh, a new sender, or the resulting count. The message list itself is not a live region, so opening a message does not re-announce the whole inbox.
- JSON formatter and Base64. Mode controls are real buttons in a named group. Encode and decode are pressed states, not color alone.
- JWT decoder. The decoded header and payload stay text in the page.
- UUID, hash, and password. Generate and copy controls are named buttons. The password display keeps a text name. Generation still uses `crypto.getRandomValues`.
- Image compressor. Format and fit choices are pressed buttons. Progress and errors stay in text.
- QR generator. Type and style choices are pressed buttons. Download controls are buttons with visible labels.
- Word counter. Counts are a `ul` of label and value, updated on a 500ms `aria-live` summary. The file control sits in a visible “Upload .txt” label.
- PDF Studio. The drop zone is no longer a button wrapped around “Select PDF files”. Drag and drop still works. The workspace toolbar and property fields have accessible names. A short note says annotations are drawn with a pointer and edited from the properties panel. The signature pad’s name says to upload an image when drawing is not possible. The drawing surface itself remains pointer-driven.
- Speed test. Phase changes and the final download, upload, and latency are announced once in a `role="status"` region. The gauge does not announce every megabit tick. Metric cards already include the numeric value and a text state (ACTIVE, STABLE, or IDLE).

Share buttons on articles use “in, share on LinkedIn” and “X, share on X”. The copy control uses its visible “Copy Link” / “Copied!” text.

## Reduced motion

There is no Three.js in this project. Lenis is created only when `prefers-reduced-motion` is not set, and it still pauses while the document is hidden. Homepage GSAP calls `revealPage()` immediately under reduced motion, which removes the preloader and shows the hero. Tab, or activating the skip link, does the same for everyone else so the preloader cannot sit on top of the keyboard or the accessibility tree for the whole intro. Global CSS under `prefers-reduced-motion` shortens animation and transition durations and sets `scroll-behavior: auto`. Users who have not requested reduced motion still get the existing intro, Lenis scrolling, and the rest of the motion.

## Password test

The Phase 8 failure asserted `/[!@#$]/`. The generator’s symbol set is `!@#$%^&*()-_=+[]{};:,.<>?`. It places one character from each enabled pool, then fills and shuffles with `crypto.getRandomValues`. A password can be valid and still contain none of `!@#$`.

`generate.ts` was not weakened. `randomIndex` now uses 32-bit rejection sampling so an index into the 1,296-word passphrase list cannot hang on a one-byte sample. The test now checks every non-empty subset of upper, lower, digits, and symbols at lengths 8, 12, 16, 20, 24, 32, 64, and 128. Each result must stay inside the enabled pools and must include at least one character from each enabled pool. It also checks the ambiguous-character filter (`O`, `0`, `l`, `1`, `I`, `|`), a custom symbol set of `★☆`, no-repeat uniqueness, the too-small no-repeat error, rejected length slugs (`16abc`, `08`, and length 7), an empty charset, and a 5-word passphrase plus `randomIndex(1296)`.

The suite is 9 tests. It was run 20 times in a row. All 20 runs passed.

## Performance

Same Lighthouse performance flags and port as Phase 8. Compared with the Phase 8 after numbers. The speed test was left out of this sample because it auto-starts a transfer and that runtime was not changed. Total blocking time is lab TBT, not field INP.

### Mobile

| Page | Phase 8 | Phase 9 | LCP | CLS | TBT | JS bytes |
| --- | ---: | ---: | --- | ---: | --- | --- |
| Home | 89 | 88 | 2906 → 2970 | 0 → 0 | 229 → 231 | 188639 → 189001 |
| Tools | 98 | 99 | 907 → 907 | 0 → 0 | 151 → 109 | 187814 → 187983 |
| Invoice | 96 | 93 | 1066 → 1059 | 0 → 0 | 225 → 301 | 157093 → 157456 |
| PDF Studio | 93 | 90 | 3122 → 3133 | 0.008 → 0 | 83 → 173 | 197123 → 197252 |
| Blog | 94 | 92 | 2489 → 2564 | 0 → 0 | 209 → 245 | 196505 → 196671 |
| Article | 96 | 97 | 2412 → 2411 | 0 → 0 | 142 → 73 | 196505 → 196671 |

### Desktop

| Page | Phase 8 | Phase 9 | LCP | CLS | TBT |
| --- | ---: | ---: | --- | ---: | --- |
| Home | 98 | 99 | 289 → 291 | 0.005 → 0.005 | 12 → 11 |
| Tools | 100 | 100 | 253 → 249 | 0 → 0 | 20 → 2 |
| Invoice | 100 | 100 | 288 → 286 | 0.037 → 0.037 | 0 → 0 |
| PDF Studio | 100 | 100 | 689 → 685 | 0.044 → 0.044 | 0 → 0 |
| Blog | 100 | 100 | 589 → 590 | 0 → 0 | 44 → 8 |
| Article | 100 | 100 | 579 → 593 | 0 → 0 | 0 → 0 |

Script transfer is within about 1KB of Phase 8. Desktop scores are unchanged or one point higher. Mobile moves of one to three points, with LCP inside about 80ms, match the run noise Phase 8 already recorded on this machine. No asset, intro, or tool behavior was changed to chase those scores. The homepage preloader mark is still the LCP element, so mobile home stays near 88–89 and LCP stays near 2.9s.

## Automated checks

| Check | Result |
| --- | --- |
| `npm ci` | 451 packages, 0 vulnerabilities |
| `npm audit --audit-level=low` | 0 vulnerabilities |
| `npm run lint` | 0 errors, 10 warnings |
| `npx tsc --noEmit` | passed |
| `npm run build` | Next.js 15.5.29, passed, 140 static pages |
| QR tests | 10 passed |
| Password tests | 9 passed, 20 consecutive runs |
| Text tests | 4 passed |
| PDF Studio tests | 12 passed |
| Blog tests | 43 passed |
| Canonical host, invoice safety, rate limit, temp mail, speed-test limits | 21 passed |
| Light Lighthouse accessibility | 22 pages, all 100, no failing audits |
| Dark axe-core | 21 pages, no serious or critical violations after the intro settles |
| Sitemap | 62 unique URLs, all HTTP 200 on the local server |

The 10 lint warnings are the theme script, four logo images, four compressor previews, and one PDF thumbnail. They are the same files as the previous phase. Phase 8’s table called that set 9 warnings; the build prints 10 lines, and 1 + 4 + 4 + 1 is 10. No rule was disabled. `invoice-build.test.ts` uses Jest globals and is still outside the `node:test` scripts.

`npm` still notes that `canvas` and `esbuild` install scripts are outside the allow-list. Both packages were installed. `Unknown env config devdir` is the sandbox npm warning.

## Manual checks still required

- A real screen reader (VoiceOver, NVDA, or TalkBack) on the homepage intro, the mobile menu, invoice errors, the temporary-email inbox, and PDF Studio.
- The signed-in admin dashboard, including the post editor and any dialogs. Only the login page was measured.
- PDF annotation drawing and the signature pad with a keyboard and a pointer alternative. The toolbar, properties, and upload button are the keyboard path that exists today.
- A phone: 200% zoom, the mobile keyboard on the invoice and admin login forms, and horizontal overflow on the homepage and PDF workspace.
- Focus appearance over photographs and the dark code panel, where the crimson ring can sit on a busy background.
- Production Lighthouse on `https://runexe.tech` after a deploy. Local TTFB is about 9ms.

## Remaining production blockers

Nothing was deployed. No Cloudflare resources were created. Production data was not modified.

- Automated scores are not a WCAG conformance statement.
- The signed-in admin dashboard has not been audited.
- Canvas drawing in PDF Studio does not have a keyboard equivalent for placing strokes. Upload, the toolbar, and the properties panel are the alternatives.
- Mobile homepage LCP remains about 2.9s because the preloader mark starts transparent. Shortening that wipe would change the intro.
- The speed-test lab score stays low while the test is running. It was not remeasured and was not changed.
- Field LCP, INP, and CLS are still absent. Lab TBT is not INP.

Phase 9 stops here. Phase 10 was not started.
