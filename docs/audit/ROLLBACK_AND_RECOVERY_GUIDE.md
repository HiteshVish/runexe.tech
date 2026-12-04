# Rollback and recovery

Use this after a deployment or a migration has gone wrong. Do not run it as part of a normal deploy. Do not point a restore at `data/` or `public/` unless you pass the confirmation the script requires, and do not do that on a checkout you intend to commit.

## Stop the bleeding

1. In Vercel, promote the previous production deployment. That restores the previous code without touching D1.
2. If the bad release already wrote to D1, the previous code still reads that D1 database. Rolling back the code does not roll back the data. Use the database section below when the data itself is wrong.
3. Leave `CF_BLOG_D1_DATABASE_ID` in place while you investigate. Clearing it makes new saves fail. It does not put writes back on KV.

## What the code will not do

- It will not write the blog database to Cloudflare KV.
- It will not create a KV namespace when the name is missing.
- It will not accept a blog D1 id that is the same as the rate-limit D1 id.
- It will not replace a failed remote read with a later upload of the bundled git database. A failed read is opened read-only.
- A save that required the remote store (`requireRemote`) restores the previous local file and throws. Login persistence can still issue a cookie when the remote write fails, and the production login counter is the D1 rate limit, not a row in the sqlite file.

## Restore a backup

Backups are a directory with the database and a manifest of counts and checksums. Create one with `scripts/backup-blog.ts` before you need it.

```bash
npx tsx scripts/restore-blog.ts --from /absolute/path/to/backup --target /absolute/path/to/scratch
```

The script refuses `public/` and the live data directory. `--confirm-live` exists and should not be used against the git checkout. Restore into a scratch directory, open the file, and compare:

- post count, published count, draft count
- admin count and that the enabled admin is the one you expect
- media file count from the manifest

The unit test for this path checks the checksum and rejects a damaged backup. If the manifest does not match the file, stop.

## Put a restored snapshot back into D1

1. Restore into scratch, as above.
2. Export rows: `npx tsx scripts/export-blog-rows.ts --data /absolute/path/to/scratch --out /absolute/path/to/rows.json`
3. Load that file with `scripts/seed-blog-snapshot.ts` only when the snapshot table is empty. Run it once without `--apply`, then again with `--apply --expect-sha256` and `--expect-posts` using the printed checksum and post count. If a bad row is already there, delete that row in the D1 console first, then run the seed against the restored file. Do not do it by saving from the production admin while another editor is connected. The application will not create the first row.
4. Compare counts again.
5. Only then point a new deployment at that database, or keep the same database id if you overwrote the snapshot in place.

Concurrent saves use compare-and-swap on the snapshot revision. Two writers that start from the same revision cannot both commit. If a restore resets the revision, wait until no admin is editing, then restore, then let a single save establish the new revision.

## KV

KV is last-write-wins and is no longer the write path. Do not "roll back" by copying the git `data/blog.db` into KV. That file is a development snapshot, not a proven copy of production.

If you still have the KV namespace from before this release, keep it until the D1 snapshot has been read back and the counts match. You can read it. Do not write it.

## Rate limits

The rate-limit D1 database holds counters, not posts. Restoring it is optional. Deleting a bucket only resets a limit. Do not restore the blog snapshot into `CF_D1_DATABASE_ID`.

## R2

Cover objects are content-addressed under the existing `/media/blog/` names. Rolling back code does not delete objects. If a bad cover was uploaded, delete that object in the bucket and republish the post. There is no automatic media rollback.

## Admin lockout

If a secret rotation signs everyone out, that is expected. Set the new `BLOG_ADMIN_SECRET` and log in again. If no enabled admin remains, set `BLOG_ADMIN_EMAIL` and `BLOG_ADMIN_PASSWORD` for one boot, log in, then remove the password from the environment. The removed bootstrap address cannot be re-enabled by the empty-password path.

## After recovery

Run the staging smoke list in the deployment guide against the recovered deployment. Check `/api/health`, one public article, one admin save, and the invoice sample PDF.
