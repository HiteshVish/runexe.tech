/**
 * Create or reset a blog admin. The password is read from the environment and is not printed.
 *
 *   BLOG_ADMIN_EMAIL=you@example.com BLOG_ADMIN_PASSWORD='a-long-unique-password' \
 *     npx tsx --conditions=react-server scripts/create-admin-user.ts
 *
 *   Add --reset to replace the password of an existing account and turn it back on.
 */
async function main() {
  const email = process.env.BLOG_ADMIN_EMAIL?.trim() ?? "";
  const password = process.env.BLOG_ADMIN_PASSWORD ?? "";
  const reset = process.argv.includes("--reset");
  if (!email || !password) {
    console.error("Set BLOG_ADMIN_EMAIL and BLOG_ADMIN_PASSWORD. The password is not stored in the repo.");
    process.exit(1);
  }

  const { getBlogDb, persistDbAndSync, resetBlogDbCache } = await import("../lib/blog/db");
  const { findAdminUserByEmail, insertAdminUser, resetAdminPassword } = await import("../lib/blog/admin-users");
  const { passwordMeetsAdminRules } = await import("../lib/blog/admin-policy");

  const problem = passwordMeetsAdminRules(email, password);
  if (problem) {
    console.error(problem);
    process.exit(1);
  }

  resetBlogDbCache();
  const db = await getBlogDb();
  const existing = findAdminUserByEmail(db, email);
  if (existing && !reset) {
    console.error("That admin already exists. Re-run with --reset to replace the password.");
    process.exit(1);
  }

  if (existing && reset) resetAdminPassword(db, email, password);
  else insertAdminUser(db, { email, password, name: "RunExe Admin", role: "admin" });
  await persistDbAndSync(db);
  console.log(reset ? `Reset admin ${email}` : `Created admin ${email}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : "Could not save the admin account.");
  process.exit(1);
});
