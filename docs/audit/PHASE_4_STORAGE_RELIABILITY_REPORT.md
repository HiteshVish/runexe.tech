# Phase 4 storage reliability report

Date: 2026-12-04  
Scope: blog database durability, image storage, backups, and failure handling.  
Phases 1, 2, 3, and 3B stay in place. Node.js 24.23.0 was used for every command in this phase.  
Nothing was deployed. No Cloudflare database or bucket was created. The live `data/blog.db` was not written. Its size is still 208,896 bytes and its modification time is still 2026-12-03 18:38.

## Existing storage problems

The blog is a sql.js file, `blog.db`. On this machine it is 204 KB. Generated covers live in `data/blog-media/` (12 files, 772 KB) and are served by `/media/blog/[file]`.

On Vercel the file is copied to `/tmp` and the whole database is stored as one Cloudflare KV value, `blog.db`, in the namespace `runexe-blog-db`. That design has four failure modes:

1. A failed or unauthenticated KV read used to look the same as an empty database. The server then opened the copy bundled in the deployment. The next successful upload could replace the live database with that older copy.
2. KV writes are last-write-wins. Two instances can read the same blob, each save a different post, and the later PUT drops the other save. KV is also eventually consistent across regions, on the order of a minute.
3. An empty local file triggered `seedPosts`, which deletes every post and inserts the seed set, then uploaded that result.
4. Cover files in `/tmp` disappear on a cold start. The serverless path therefore stored the image as a `data:` URL inside the database. Those URLs make the database grow, and a database over D1's 2 MB row limit cannot be snapshotted later. The media route also served any file whose name matched the pattern, including a draft cover, to anyone who knew the name.

There was no backup, no checksum, and no restore check that refused the live data directory.

The rate-limit D1 database (`CF_D1_DATABASE_ID`) is a different system. It stays separate from the blog.

## Recommended architecture

Keep sql.js as the application database. Do not point blog writes at the rate-limit database.

Use two optional Cloudflare services, both left unset until you approve them:

| Piece | Role | When it is off |
| --- | --- | --- |
| Separate D1 database (`CF_BLOG_D1_DATABASE_ID`) | One `blog_snapshot` row. A write lands only when the stored revision is still the revision this instance read. | The KV blob remains the shared copy, with the new refuse-to-clobber checks below. |
| R2 bucket (`CF_R2_BUCKET`) | Durable cover bytes. URLs stay `/media/blog/<name>`. | Local disk is used in development. Serverless keeps a `data:` URL only for an image of 500 KB or less. |

A later step, not run here, can copy `posts`, `admin_users`, and `generation_runs` into normal D1 tables. The snapshot is the safe bridge. It avoids a row-by-row cutover while the database is 204 KB. It is the wrong long-term store if `data:` covers push the file toward 2 MB. The row export is the way out of that limit.

Login counters stay in the rate-limit database in production and in the local SQLite `login_attempts` table in development. They are not part of the blog migration.

## Changes implemented locally

Remote reads now return `skipped`, `empty`, `unavailable`, or `ok`. A missing token, an HTTP error, and a corrupt remote file are `unavailable`, not empty. On Vercel an unavailable remote database is served read-only from the local temp file or, if that is missing, from the bundled file. That read cannot be uploaded.

Each save increments `storage_meta.revision` and records the revision it was based on. Before a KV PUT the server reads the remote copy again. The PUT runs only when that revision is still the one observed at load. A conflict throws `StorageError` with `The blog could not be saved. Try again.` and puts the previous file back, so a failed request does not leave the new row behind.

If `CF_BLOG_D1_DATABASE_ID` is set, that database is used instead of KV. The id is refused when it equals `CF_D1_DATABASE_ID`. The snapshot write is `UPDATE ... WHERE id = 1 AND revision = ?`. Zero rows means another writer won. The raw file must be 1.4 MB or smaller so the base64 body stays under D1's 2 MB row limit. A larger file fails the save instead of falling back to a KV overwrite. This path was tested with sql.js. It was not called against Cloudflare.

An empty serverless database is not seeded when the remote copy could not be read. Seeding still runs for a new local database, which is what the existing tests and a first development folder need.

A corrupt file no longer reaches the seed path. Open returns `The blog database could not be read.` Admin routes turn that into HTTP 503 and do not include the SQLite message.

Covers are checked for PNG, JPEG, or WebP magic bytes, a 2 MB cap, and a slug reduced to `[a-z0-9-]`. Names that contain `..` or a slash are rejected. When `CF_R2_BUCKET` is set, the object is uploaded and the URL is still `/media/blog/<name>`. A failed upload is `The image could not be saved.` and does not silently become a `data:` URL. Bundled covers and covers referenced by a published post stay public. Any other runtime file returns 404 unless the `blog_admin_session` cookie verifies. The admin view is `Cache-Control: private, no-store`.

Backups write `blog.db` and `manifest.json` as mode `0600` in a `0700` directory, with a SHA-256 of the database and counts of posts, admin users, generation runs, and media files. Media names that fail the same filename rule are not copied. Restore checks the hash before it replaces the target. The restore script requires `--target` and refuses `public/` and the live data directory unless `--confirm-live` is passed. The row import writes only a new file, uses `INSERT OR IGNORE`, and does nothing without `--apply`. `data/backups/` is gitignored.

Admin authentication, the session cookie, the disabled-account lock, scrypt passwords, and the rate-limit rules were not relaxed.

## Database migration plan

Do this only after you approve a new D1 database. Do not reuse the rate-limit database.

1. Export a private JSON snapshot with `npx tsx --conditions=react-server scripts/export-blog-rows.ts --out <private-file.json>`. The file contains password hashes. Keep it off the web server.
2. Create an empty D1 database named for the blog, not `runexe-rate-limit`. Put its id in `CF_BLOG_D1_DATABASE_ID`. Leave `CF_D1_DATABASE_ID` as the rate-limit id.
3. On the next serverless save, the app creates `blog_snapshot` and inserts the current file only when the row is absent. Confirm the post count in a SQL console before relying on it.
4. Keep KV until one full day of saves has gone through the snapshot. Then stop writing KV by leaving the blog id set. The code does not fall back to KV when the blog id is set and the snapshot write fails.
5. To move to rows later, dry-run `scripts/import-blog-rows.ts` against a new SQLite file. A second import skips existing slugs, emails, and run ids. Apply that file to the new D1 database yourself, with parameterized SQL, after a backup. This phase does not do that upload.
6. Rollback of a bad snapshot is a restore of `blog.db` from the last good backup into a new directory, a count check, then a reviewed copy. Do not copy a laptop database over production.

The local rehearsal used a temporary directory, not `data/`. It created a draft, rejected a duplicate slug, edited and published the post, stored a cover, and restored 18 posts, 1 admin user, and 11 generation runs. Those counts include the development seed in that temporary file. They are not the production counts.

## Backup and restoration

Create a backup:

```bash
npx tsx --conditions=react-server scripts/backup-blog.ts --data ./data --dest ./data/backups/<date>
```

Restore only into an empty directory first:

```bash
npx tsx --conditions=react-server scripts/restore-blog.ts --from ./data/backups/<date> --target /tmp/runexe-restore
```

Compare `posts`, `admin_users`, and `generation_runs` with the manifest. Open the site against `BLOG_DATA_DIR=/tmp/runexe-restore`. Copy onto the live directory only with `--confirm-live`, and only after that check. A hash mismatch, a missing manifest, or a corrupt database aborts with `The backup could not be read.` or `The blog database could not be read.`

Recommended schedule once the blog database is on D1 or the backup job can see the file:

- Daily backup, retain 14 daily copies.
- Weekly backup, retain 8 weekly copies.
- Store them outside the repository and outside `public/`. Mode `0600` on the database file, `0700` on the directory.
- D1 Time Travel, after you create the database, keeps 7 days on the Workers Free plan and 30 days on Workers Paid. That is a second copy, not a replacement for an offsite file. R2 has no versioning in this design, so the media directory inside the same backup is the image copy.

A restore onto `data/` and onto `public/` was attempted in this phase and both exited 1 with `The backup could not be restored.` The successful restore was `/tmp/runexe-phase4-restored2`, and its counts matched the manifest: 18 posts, 1 admin user, 11 generation runs, 1 media file.

## Test results

Commands used Node 24.23.0.

| Check | Result |
| --- | --- |
| `npm audit` | 0 vulnerabilities |
| `npx tsc --noEmit` | exit 0 |
| `npm run build` | exit 0, Next.js 15.5.29, after the corrupt-file and snapshot-marker guards |
| `npm run lint` | exit 1, same existing findings (`@ts-nocheck`, `no-var`, `no-explicit-any`, `no-html-link-for-pages`, `no-img-element`). No lint cleanup was done. |
| `npm run test:blog` | 42 passed, including admin login, the rejected bootstrap password, bad cookies, a missing secret, and the rate limit |
| `npm run test:qr` | 10 passed |
| `npm run test:password` | 5 passed |
| `npm run test:text` | 4 passed |
| `npm run test:pdf-studio` | 12 passed |
| Security suites (rate limit, invoice safety, temp mail, speed test) | 17 passed |
| New storage tests | 12 passed inside the blog suite |

Storage cases covered:

| Case | Result |
| --- | --- |
| Two writers, same snapshot revision | Second write is a conflict. The first body stays. |
| Remote read failed | Bundled file may be shown. `allowPush` is false. A later save returns `The blog could not be saved. Try again.` and the previous title remains. |
| Upload base moved | `pushMatchesBase` is false, so the PUT is skipped. |
| Duplicate slug | `INSERT OR IGNORE` leaves the original title. The import dry-run reported 18 skipped posts on the second pass. |
| Corrupt database | Backup throws. Opening it returns `The blog database could not be read.` The SQLite text `file is not a database` is not returned to the caller. |
| Damaged backup hash | Restore throws. |
| Restore target `public/` or live `data/` | Refused. |
| Missing blog D1 id, or the same id as the rate-limit database | Blog D1 stays off. |
| Local process | KV is not contacted. |
| Cover bytes | PNG magic is stored as `/media/blog/...png`. Plain text is rejected. `../` and slash names are rejected. |
| Draft file over HTTP | 404. Published cover 200, `image/png`, `public, max-age=31536000, immutable`. |
| Create, edit, publish, AI-flagged draft, generation row, cover, backup, restore | Passed in a temporary directory. Gemini and Cloudflare were not called. |

`next start` on port 3464, pointed at that temporary directory, returned HTTP 200 for all 13 tools (invoice, temp mail, JSON formatter, Base64, JWT decoder, UUID, hash, image compressor, QR code, password generator, word counter, PDF editor, speed test), for `/blog`, `/admin/login`, and `/api/speed-test/ping`. `GET /api/admin/posts` without a session returned 503 `Admin login is not configured.` in that process, which is the existing fail-closed response when the admin secret is absent. The admin suite still covers a configured secret. The server was stopped afterward. `data/blog.db` was unchanged.

## Required manual Cloudflare configuration

Do not create these until you approve the cost. The application works with them empty.

1. Create a second D1 database. Do not reuse the rate-limit database. Set `CF_BLOG_D1_DATABASE_ID` to the new id. The existing `CF_API_TOKEN` needs D1 edit on that database. The app creates `blog_snapshot` on first use. It will not create the database itself.
2. Create an R2 bucket. Set `CF_R2_BUCKET` to its name. The same account id and token are used. The token needs R2 edit. Leave the bucket private. The site serves images through `/media/blog/[file]` after an admin or published-post check. Do not attach a public r2.dev domain.
3. Confirm `CF_D1_DATABASE_ID` is still only the rate-limit database. If the two ids are equal, blog sync stays off on purpose.
4. Take a backup with `scripts/backup-blog.ts` before the first production process that has the new id set.
5. Watch the first save. A conflict or a file over 1.4 MB returns 503 to the admin and does not overwrite KV.

`.env.example` lists `CF_BLOG_D1_DATABASE_ID` and `CF_R2_BUCKET` as optional and empty.

## Estimated storage costs

Prices below are from Cloudflare's D1 and R2 pricing pages on 2026-12-04. This phase did not enable Workers Paid and did not create a database or a bucket.

D1, Workers Free: 5 million rows read per day, 100,000 rows written per day, 5 GB total, 10 databases, 500 MB per database. A row or blob cannot exceed 2,000,000 bytes. Workers Paid includes the first 5 GB and then $0.75 per GB-month, the first 25 billion rows read per month and then $0.001 per million, the first 50 million rows written per month and then $1.00 per million, and the first 100,000 databases and then $0.10 per extra database per month. Free daily limits reset at 00:00 UTC. Exceeding them rejects queries until the reset. Stored data is kept. Time Travel is 7 days on Free and 30 days on Paid.

One extra blog database fits in the free allowance of 10. The current file is 204 KB, one snapshot row. A public post view should read that one row, not scan a large table. Admin writes are a few rows a day. That is inside the free daily limits. Expected D1 cost for this site is $0 on the Workers Free plan.

R2 Standard free tier: 10 GB-month, 1 million Class A operations per month, 10 million Class B operations per month, egress free. Paid Standard is $0.015 per GB-month, $4.50 per million Class A, $0.36 per million Class B. The current 772 KB of covers is far under 10 GB. Cover uploads are Class A and are limited to admin actions. Reads through the app are Class B only when the local file is missing. Expected R2 cost is $0 on the free tier. Use Standard storage. Infrequent Access is not in the free tier and is a poor fit for cover images.

No paid plan is required for the current blog.

## Deployment and rollback

Deploy only when you choose to. This phase did not run a deploy.

1. Deploy the application with the new environment variables unset. Behavior stays local SQLite in development and KV on Vercel, plus the guard that refuses to upload when the remote database was not read.
2. Confirm admin login, a draft save, and a published cover.
3. If you approve D1 and R2, set the two new variables and redeploy. Take a backup first.
4. Rollback of the code is a redeploy of the previous build. Rollback of data is the restore script into a review directory, then `--confirm-live` only after the counts match. Unset `CF_BLOG_D1_DATABASE_ID` to stop snapshot writes. Unset `CF_R2_BUCKET` to stop object uploads. Existing `/media/blog/` URLs keep working for bundled and published files that are still on disk.

## Remaining risks

KV still cannot compare-and-swap. The new check reads the blob again and skips the PUT when the revision changed, but two instances can both observe the same revision and both PUT. The later PUT still wins until `CF_BLOG_D1_DATABASE_ID` is set on a separate database.

A snapshot cannot hold a database larger than 1.4 MB. `data:` covers are the way it gets there. Set up R2 before cover volume grows, then use the row export for a real table migration.

D1 on the free plan stops queries after the daily row limits until 00:00 UTC. The data remains. The admin save returns 503 rather than writing a second copy to KV.

R2 and the blog D1 database do not exist yet. Until they do, a Vercel cold start still depends on KV for posts and on `data:` URLs for new covers of 500 KB or less. Larger covers fail the save instead of being embedded.

The bundled database can still be uploaded when the remote database is genuinely empty, which is the first-install case. It is not uploaded when the read fails.

Git history still contains the old secrets from before Phase 1. Rotation is still a manual step. This phase did not print or rotate them.

Phase 4 stops here. Phase 5 was not started.
