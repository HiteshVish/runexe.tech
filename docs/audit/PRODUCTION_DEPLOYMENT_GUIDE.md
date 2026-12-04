# Production deployment

Do not run this guide automatically. Each step waits for the owner. Nothing in Phase 10 created a Cloudflare database, changed DNS, or deployed.

The app is Next.js 15.5.29 on Node 24 (`engines.node` is `24.x`, `.nvmrc` is `24`). Vercel must use Node 24 for this project. The machine default on the development computer stays Node 18.

## 1. Back up production data and media

On a machine that can read the current production copy (the KV snapshot export or the database you trust, not a fresh git checkout of `data/blog.db`):

```bash
nvm use
npm ci
npx tsx scripts/backup-blog.ts --data /absolute/path/to/production-data --dest /absolute/path/outside/the/repo/runexe-backup
```

The script prints post, admin, generation-run, and media counts. Copy the directory somewhere that is not `public/` and not the live data directory. `data/backups/` is gitignored, which is fine for a local copy and wrong as the only copy.

Record the counts. The local file in git was 208,896 bytes with 14 published posts, 3 drafts, 0 enabled admins, and 1 disabled admin when it was last read. Production KV may not match that file. Trust the export you just made.

## 2. Rotate exposed credentials

Rotate any provider key, admin password, or session secret that has appeared in git history. Then set the new values only in Vercel. Confirm the old key is rejected by the provider. Do not paste the new values into the repo, into this guide, or into a chat.

Generate new secrets:

```bash
openssl rand -base64 48
```

Use one output for `BLOG_ADMIN_SECRET` and a second for `TEMPMAIL_INBOX_SECRET`.

## 3. Create the Cloudflare resources

In the existing Cloudflare account, free tier:

1. Create a D1 database for rate limits. Copy its id into `CF_D1_DATABASE_ID`. The app creates `rate_buckets` on first use.
2. Create a different D1 database for the blog snapshot. Copy its id into `CF_BLOG_D1_DATABASE_ID`.
3. Create an API token with D1 edit on both databases. If you also approve a cover bucket, add R2 edit and set `CF_R2_BUCKET`. Leave the bucket empty until that approval.
4. Do not create a new KV namespace. The code no longer creates one, and it no longer writes the blog database to KV.

If the blog id is missing, equal to the rate-limit id, or the token is missing, production blog saves fail and are not sent to KV.

## 4. Move the blog into D1

Do this before `CF_BLOG_D1_DATABASE_ID` is set on the production Vercel environment.

When that variable is set, the app reads D1 and does not read KV. If the snapshot table is empty, corrupt, or missing, production blog writes return HTTP 503 and the app does not copy or upload the bundled `data/blog.db`. The first row is created only by the seed command below, after the checksum and post count match.

1. In the Cloudflare dashboard, export the KV value `blog.db` from the namespace titled `runexe-blog-db`. Save it outside the repo, for example `/absolute/path/outside/the/repo/production-blog.db`.
2. Put that file in a directory and back it up:

```bash
mkdir -p /absolute/path/outside/the/repo/production-data
# place the exported file at production-data/blog.db
npx tsx scripts/backup-blog.ts --data /absolute/path/outside/the/repo/production-data --dest /absolute/path/outside/the/repo/runexe-backup
```

3. Optional row check. Export, then dry-run the import into a new file. The import never writes the live database or `public/`.

```bash
npx tsx scripts/export-blog-rows.ts --data /absolute/path/outside/the/repo/production-data --out /absolute/path/outside/the/repo/blog-rows.json
npx tsx scripts/import-blog-rows.ts --from /absolute/path/outside/the/repo/blog-rows.json --target /tmp/runexe-migrate.db
```

The dry run prints insert counts. Add `--apply` only if you want a second sqlite file. Duplicate slugs are skipped, not overwritten.

4. With `CF_ACCOUNT_ID`, `CF_API_TOKEN`, and `CF_BLOG_D1_DATABASE_ID` in the environment of this command only, store that file as the first snapshot. This does not create the database. If a row already exists, it stops and leaves the row alone.

```bash
npx tsx --conditions=react-server scripts/seed-blog-snapshot.ts --from /absolute/path/outside/the/repo/production-data/blog.db
```

That command is a dry run. It prints `sha256`, post count, admin count, and generation-run count, and it stores nothing. Store the snapshot only when those values match the backup manifest:

```bash
npx tsx --conditions=react-server scripts/seed-blog-snapshot.ts \
  --from /absolute/path/outside/the/repo/production-data/blog.db \
  --apply --expect-sha256 <sha256-from-the-dry-run> --expect-posts <count-from-the-dry-run>
```

The script refuses `data/blog.db` unless you pass `--confirm-file`, and it refuses anything under `public/`. A checksum or post-count mismatch stores nothing. An existing snapshot row is left unchanged.

5. Read the snapshot back from the D1 console (`revision` and the length of `body`) and compare the post and admin counts with the backup. If they differ, stop. Do not set the variable on Vercel yet.

KV remains readable until you are satisfied. The application will not write it.

## 5. Set Vercel environment variables

Enter every required name from `ENVIRONMENT_VARIABLES_GUIDE.md` for Production and, separately, for a protected Preview/staging environment. Use different admin and inbox secrets for staging if you can. Never set `RUNEXE_E2E`.

Required before production traffic:

- `BLOG_ADMIN_SECRET`
- `CF_ACCOUNT_ID`
- `CF_API_TOKEN`
- `CF_D1_DATABASE_ID`
- `CF_BLOG_D1_DATABASE_ID`
- `TESTMAIL_APIKEY`, `TESTMAIL_NAMESPACE`, `TEMPMAIL_INBOX_SECRET` if the temp-mail tool should work
- `GEMINI_API_KEY` only if generation should work

`BLOG_ADMIN_EMAIL` and `BLOG_ADMIN_PASSWORD` are optional and only run when no enabled admin exists. Remove the password after the first successful login.

Set the Node.js version to 24 in the Vercel project settings. `vercel.json` only raises the invoice PDF function to 60 seconds and 1024 MB. It does not set the runtime.

## 6. Protected staging

Deploy the same commit to a Preview URL that is not linked on the public site. Password-protect the preview if the Vercel plan allows it. Point staging at the staging D1 databases, or at the new production databases only after step 4 has been checked and you accept that staging writes are real.

## 7. Staging checks

- `GET /api/health` is 200 and `{ "status": "ok" }`.
- `/` redirects nothing when the host is already canonical. `www` and `http` on the apex go to `https://runexe.tech` in one hop.
- Logged-out `POST /api/admin/posts` returns 401.
- Login, create a draft, publish, and delete that draft. A second overlapping save of the same base revision must not drop the first post.
- Temp mail: generate, confirm another tag is 404, delete nothing in production mail.
- Invoice: load the sample, confirm the grand total is HK$34,010.00, download the PDF.
- One of each: JSON format, Base64, JWT sample, UUID, hash of `abc`, image compress, QR download, password length, word count, PDF merge, speed-test ping.
- `/sitemap.xml` has 62 URLs. A draft URL returns 404.
- Response headers include `Content-Security-Policy`, `nosniff`, `SAMEORIGIN`, the referrer policy, and the permissions policy. Admin and invoice responses are `private, no-store`.

## 8. Production deploy

From a shell that already has the production environment variables (do not print them), run:

```bash
nvm use
npm run preflight
```

The script exits 1 when a required name is missing, a secret is shorter than 32 characters, the two D1 ids match, `RUNEXE_E2E` is `1`, Node is not 24, or a backup, restore, or seed script is missing. It prints names and pass/fail only. Do not deploy when it fails. Do not deploy from a dirty tree. Do not deploy if step 4's checksum and counts did not match.

Promote the staging deployment only after that command prints `preflight: pass`.

## 9. DNS and HTTPS

Confirm the domain in Vercel is `runexe.tech`, the certificate is valid, and both of these are a single hop to `https://runexe.tech`:

```bash
curl -sI https://www.runexe.tech
curl -sI http://runexe.tech
```

Expect HSTS on the HTTPS response. This phase did not re-measure the live header.

## 10. Production smoke

Repeat the staging list against `https://runexe.tech` with a disposable draft you delete. Do not use a real customer invoice. Do not print secrets into the smoke notes.

## 11. Search Console

Verify the property for `https://runexe.tech` if it is not already verified. Submit `https://runexe.tech/sitemap.xml`. This phase did not call the Search Console API.

## 12. Monitoring

Follow `MONITORING_SETUP_GUIDE.md`. Logs are already on stdout. Create an uptime monitor only if you want one. Do not enable analytics in the same change as the deploy.

## 13. Rollback

If the new deployment misbehaves, use `ROLLBACK_AND_RECOVERY_GUIDE.md`. Roll back the deployment first. Restore the database only if a write after the deploy has to be undone.
