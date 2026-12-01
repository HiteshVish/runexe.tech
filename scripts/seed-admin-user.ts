import { readFileSync } from "fs";

for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  if (!line || line.startsWith("#") || !line.includes("=")) continue;
  const i = line.indexOf("=");
  const k = line.slice(0, i);
  const v = line.slice(i + 1);
  if (!process.env[k]) process.env[k] = v;
}

async function main() {
  const { resetBlogDbCache, getBlogDb, persistDb } = await import("../lib/blog/db");
  const { countAdminUsers, ensureAdminUsersSeeded, findAdminUserByEmail } = await import("../lib/blog/admin-users");
  const { verifyAdminCredentials } = await import("../lib/blog/admin-auth");

  resetBlogDbCache();
  const db = await getBlogDb();
  const seeded = ensureAdminUsersSeeded(db);
  persistDb(db);

  const email = process.env.BLOG_ADMIN_EMAIL?.trim() || "";
  console.log({
    seeded,
    users: countAdminUsers(db),
    email: findAdminUserByEmail(db, email)?.email,
  });

  const auth = await verifyAdminCredentials(email, process.env.BLOG_ADMIN_PASSWORD || "");
  console.log("auth", auth);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
