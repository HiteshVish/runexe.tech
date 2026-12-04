# Pre-deployment hardening

Date: 2026-12-04. Node used for this pass: v24.23.0. The machine default was returned to v18.20.8 afterwards. The default alias was not changed.

This pass closes the remaining production blockers. It does not deploy, does not create Cloudflare resources, and does not modify `data/blog.db`.

`data/blog.db` after this pass: 208,896 bytes, mtime 2026-12-03 18:38:18.257384148 +0530. Same as before the pass.

## 1. Database data loss

Production blog writes are allowed only after a real D1 snapshot has been read (`revision` greater than 0).

| Remote state | What the serverless process opens | Writes |
| --- | --- | --- |
| Existing snapshot | That snapshot | Compare-and-swap update |
| Empty table | Nothing from the bundle | HTTP 503, `Blog storage is not initialized.` |
| Corrupt bytes | Nothing from the bundle | HTTP 503 |
| Missing blog D1 configuration | Nothing from the bundle | HTTP 503 |
| Two writers on the same revision | The snapshot each one read | The second update conflicts and is not stored |

The application no longer copies `data/blog.db` on serverless, and it no longer inserts the first snapshot row. `uploadDatabase` refuses `loadedSnapshotRevision <= 0`, which is the insert path. Local development still opens the local file, or the bundled file when no local file exists, and it does not upload that file.

The only initializer is `scripts/seed-blog-snapshot.ts`. Without `--apply` it prints the SHA-256 and the post, admin, and generation-run counts, then stores nothing. `--apply` stores the first row only when `--expect-sha256` and `--expect-posts` match that inspection. A mismatch stores nothing. An existing row is left unchanged. The script still refuses `public/` and the live `data/blog.db` unless `--confirm-file` is passed. It was not run against Cloudflare.

Admin write routes already map `StorageError` to HTTP 503. Login does the same when storage is not initialized.

Covered by unit tests in `lib/blog/__tests__/storage.test.ts`: empty, unavailable, and skipped snapshots refuse a push even when the bundle exists; a warm local file is still not uploaded; inspection reports the checksum and counts and rejects a corrupt file; two writers that share a revision cannot both commit; missing or colliding D1 configuration stays off.

## 2. Content Security Policy

Enforced on every response as `Content-Security-Policy` from `lib/security/csp.ts`. Report-Only was not required: the Playwright suite, including every tool, passed with enforcement on.

```
default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self';
script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:; font-src 'self'; connect-src 'self';
worker-src 'self' blob:; frame-src 'self'; manifest-src 'self'; media-src 'self' blob:
```

Exceptions that remain, and why:

- `script-src 'unsafe-inline'` — the theme boot script in `components/ThemeScript.tsx` and Next.js runtime scripts. There is no nonce on static pages.
- `style-src 'unsafe-inline'` — style attributes in the invoice preview and the temporary-email view.
- `img-src data: blob:` — QR codes, the image compressor, and invoice images drawn in the browser.
- `worker-src blob:` — PDF.js loads `/pdf.worker.min.mjs` and can fall back to a blob worker. `isEvalSupported` is false.
- `frame-src 'self'` — the invoice preview is a same-origin document.

Not included: `unsafe-eval`, any `https:` host, and a wildcard. There is no Three.js. sql.js WebAssembly runs on the server from the inline build, so the browser policy has no `wasm-unsafe-eval`. Fonts are the self-hosted Next.js font files. Speed-test, invoice lookup, and mail calls go to this origin.

The homepage response in the browser suite contained `default-src 'self'` and did not contain `unsafe-eval`.

## 3. Legacy code

`legacy/` and the old `tools/*.php` tree are still in the repository. They were not deleted.

Public requests for `/legacy/**`, any `.php`, `.db`, `.sqlite`, `.sql`, or `.env` path, and `blog.db` return HTTP 404 from middleware before a page is rendered. The suite requested `/legacy/index.html`, `/legacy/tools/invoice/index.php`, `/legacy/tools/tempmail-config.php`, `/tools/invoice/index.php`, `/tools/tempmail-config.php`, `/data/blog.db`, `/blog.db`, and `/data/backups/blog.db`. Each returned 404. The live invoice and temp-mail pages stay at `/tools/invoice` and `/tools/tempmail`.

`next.config.ts` no longer traces `data/blog.db` into the serverless functions. `outputFileTracingExcludes` omits `legacy/**`, the root `tools/**` PHP tree, `data/backups/**`, and `data/blog.db`. `data/backups/` stays gitignored. Nothing under `public/` is PHP, a database, or a backup.

## 4. Production configuration validation

`npm run preflight` runs `scripts/preflight-production.ts`. It reads `process.env` and prints names with `missing`, `shorter than 32 characters`, or another short reason. It does not print values and it does not load `.env.local`.

It fails, exit 1, when any of these is true:

- `BLOG_ADMIN_SECRET`, `CF_ACCOUNT_ID`, `CF_API_TOKEN`, `CF_D1_DATABASE_ID`, `CF_BLOG_D1_DATABASE_ID`, `TESTMAIL_APIKEY`, `TESTMAIL_NAMESPACE`, or `TEMPMAIL_INBOX_SECRET` is missing
- `BLOG_ADMIN_SECRET` or `TEMPMAIL_INBOX_SECRET` is shorter than 32 characters
- the blog D1 id and the rate-limit D1 id are the same
- `RUNEXE_E2E` is `1`
- Node is not 24.x, `package.json` `engines.node` is not `24.x`, or `.nvmrc` is not `24`
- `scripts/backup-blog.ts`, `scripts/restore-blog.ts`, or `scripts/seed-blog-snapshot.ts` is missing
- `legacy/` is gone, or `public/` contains a PHP, database, SQL, or env file

On this machine, without the production environment exported, the script exited 1 and listed those eight names as missing. Node, engines, `.nvmrc`, the scripts, and `public/` did not appear in the failure list. Deployment approval stops until the same command prints `preflight: pass` in a shell that already has the production variables. `PRODUCTION_DEPLOYMENT_GUIDE.md` step 8 says that.

## 5. Verification

| Check | Result |
| --- | --- |
| `npm audit` | 0 vulnerabilities |
| `npm run lint` | 0 errors, 10 existing warnings (theme script, 4 logo images, 4 compressor previews, 1 PDF thumbnail) |
| `tsc --noEmit` | pass |
| `npm run build` | Next.js 15.5.29, 140 pages, shared first-load JS 104 kB, middleware 35.7 kB |
| Unit tests | 110 passed (QR 10, password 9, text 4, PDF studio 12, log 3, blog 46, preflight and CSP 4, invoice, rate limit, canonical host, speed test, and temp mail 22) |
| Playwright | 20 passed, including admin, public pages, legacy 404s, CSP header, and all 13 tools |

Local servers started by Playwright were stopped with the suite. No Cloudflare database was created. No production data was written.

## Still waiting on the owner

The code blockers in this pass are closed. Production is still not approved to deploy until the owner exports the production environment, `npm run preflight` prints `preflight: pass`, the blog snapshot is seeded with a matching checksum and post count, and the staging list in the deployment guide is done by hand. This pass did not do those steps.
