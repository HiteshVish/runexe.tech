/**
 * Ensures the default admin user exists in SQLite admin_users.
 * Usage: npx tsx --conditions=react-server scripts/seed-admin-user.ts
 */
async function main() {
  const { resetBlogDbCache, getBlogDb, persistDb } = await import("../lib/blog/db");
  const { countAdminUsers, ensureAdminUsersSeeded, findAdminUserByEmail } = await import("../lib/blog/admin-users");
  const { DEFAULT_ADMIN_EMAIL, DEFAULT_ADMIN_PASSWORD } = await import("../lib/blog/admin-defaults");
  const { verifyAdminCredentials } = await import("../lib/blog/admin-auth");

  resetBlogDbCache();
  const db = await getBlogDb();
  const seeded = ensureAdminUsersSeeded(db);
  persistDb(db);

  console.log({
    seeded,
    users: countAdminUsers(db),
    email: findAdminUserByEmail(db, DEFAULT_ADMIN_EMAIL)?.email,
  });

  const auth = await verifyAdminCredentials(DEFAULT_ADMIN_EMAIL, DEFAULT_ADMIN_PASSWORD);
  console.log("auth", auth);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
