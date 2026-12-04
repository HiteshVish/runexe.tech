import "server-only";
import { randomBytes } from "crypto";
import type { Database } from "sql.js";
import { hashMatchesRemovedBootstrap, isDisallowedAdminPassword, passwordMeetsAdminRules } from "@/lib/blog/admin-policy";
import { hashPassword, verifyPassword } from "@/lib/blog/password";

export type AdminUser = {
  id: string;
  email: string;
  name: string;
  role: "admin" | "editor";
  createdAt: string;
  lastLoginAt?: string;
  disabled: boolean;
};

type UserRow = {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  role: string;
  created_at: string;
  last_login_at: string | null;
  disabled?: number | null;
};

function newId(): string {
  return `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function asRole(role: string): "admin" | "editor" {
  return role === "editor" ? "editor" : "admin";
}

export function isAllowedAdminRole(role: string): boolean {
  return role === "admin" || role === "editor";
}

export function countAdminUsers(db: Database): number {
  const result = db.exec("SELECT COUNT(*) AS c FROM admin_users");
  return Number(result[0]?.values[0]?.[0] ?? 0);
}

export function findAdminUserByEmail(db: Database, email: string): (AdminUser & { passwordHash: string }) | undefined {
  const stmt = db.prepare("SELECT * FROM admin_users WHERE lower(email) = lower(?) LIMIT 1");
  stmt.bind([email.trim()]);
  if (!stmt.step()) {
    stmt.free();
    return undefined;
  }
  const row = stmt.getAsObject() as UserRow;
  stmt.free();
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: asRole(row.role),
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at ?? undefined,
    disabled: Number(row.disabled) === 1,
    passwordHash: row.password_hash,
  };
}

export function insertAdminUser(
  db: Database,
  input: { email: string; password: string; name?: string; role?: "admin" | "editor" },
): AdminUser {
  const problem = passwordMeetsAdminRules(input.email, input.password);
  if (problem) throw new Error(problem);

  const now = new Date().toISOString();
  const user: AdminUser = {
    id: newId(),
    email: input.email.trim().toLowerCase(),
    name: input.name?.trim() || "Admin",
    role: input.role ?? "admin",
    createdAt: now,
    disabled: false,
  };
  db.run(
    `INSERT INTO admin_users (id, email, password_hash, name, role, created_at, last_login_at, disabled)
     VALUES (?, ?, ?, ?, ?, ?, NULL, 0)`,
    [user.id, user.email, hashPassword(input.password), user.name, user.role, user.createdAt],
  );
  return user;
}

/** Replaces the password and re-enables an existing account. */
export function resetAdminPassword(db: Database, email: string, password: string, name?: string): AdminUser {
  const problem = passwordMeetsAdminRules(email, password);
  if (problem) throw new Error(problem);
  const existing = findAdminUserByEmail(db, email);
  if (!existing) throw new Error("No admin account exists for that email.");
  const nextName = name?.trim() || existing.name;
  db.run("UPDATE admin_users SET password_hash = ?, disabled = 0, name = ? WHERE id = ?", [
    hashPassword(password),
    nextName,
    existing.id,
  ]);
  return { ...existing, name: nextName, disabled: false };
}

export function touchAdminLogin(db: Database, userId: string): void {
  db.run("UPDATE admin_users SET last_login_at = ? WHERE id = ?", [new Date().toISOString(), userId]);
}

/**
 * Disables every account whose current password is the account email or the removed bootstrap password.
 * Returns how many accounts were locked. Safe to run on every database open, including a copy pulled from Cloudflare KV.
 */
export function lockInsecureAdminAccounts(db: Database): number {
  const stmt = db.prepare("SELECT id, email, password_hash, disabled FROM admin_users");
  const rows: UserRow[] = [];
  while (stmt.step()) rows.push(stmt.getAsObject() as UserRow);
  stmt.free();

  let locked = 0;
  for (const row of rows) {
    if (Number(row.disabled) === 1) continue;
    const hash = String(row.password_hash ?? "");
    const email = String(row.email ?? "");
    if (!hash || !email) continue;
    const insecure = verifyPassword(email, hash) || hashMatchesRemovedBootstrap(hash);
    if (!insecure) continue;
    db.run("UPDATE admin_users SET disabled = 1, password_hash = ? WHERE id = ?", [
      hashPassword(randomBytes(32).toString("base64url")),
      row.id,
    ]);
    locked += 1;
  }
  if (locked > 0) {
    console.info(`[blog-admin] Disabled ${locked} admin account(s) that still used a removed bootstrap password.`);
  }
  return locked;
}

function countEnabledAdmins(db: Database): number {
  const result = db.exec("SELECT COUNT(*) AS c FROM admin_users WHERE disabled = 0");
  return Number(result[0]?.values[0]?.[0] ?? 0);
}

/**
 * When every admin is missing or disabled, create or re-enable the account in
 * BLOG_ADMIN_EMAIL using BLOG_ADMIN_PASSWORD. This is how a hosted database
 * (Cloudflare KV) gets its first replacement admin. Remove the password from
 * the environment after signing in.
 */
export function applyEnvAdminIfNoneEnabled(db: Database): boolean {
  if (countEnabledAdmins(db) > 0) return false;
  const email = process.env.BLOG_ADMIN_EMAIL?.trim() ?? "";
  const password = process.env.BLOG_ADMIN_PASSWORD ?? "";
  if (!email || !password) return false;
  const problem = passwordMeetsAdminRules(email, password);
  if (problem) {
    console.error(`[blog-admin] Ignored BLOG_ADMIN_EMAIL bootstrap: ${problem}`);
    return false;
  }
  if (findAdminUserByEmail(db, email)) resetAdminPassword(db, email, password);
  else insertAdminUser(db, { email, password, role: "admin" });
  console.info("[blog-admin] Enabled an admin from BLOG_ADMIN_EMAIL. Remove BLOG_ADMIN_PASSWORD from the environment after you sign in.");
  return true;
}

/** Verifies email/password against SQLite admin_users only. Does not create accounts. */
export function authenticateAdminUser(db: Database, email: string, password: string): AdminUser | null {
  if (password.length > 128 || isDisallowedAdminPassword(email, password)) {
    const existing = findAdminUserByEmail(db, email);
    if (existing && !existing.disabled) lockInsecureAdminAccounts(db);
    return null;
  }

  const user = findAdminUserByEmail(db, email);
  if (!user || user.disabled) return null;
  if (!isAllowedAdminRole(user.role)) return null;
  if (!verifyPassword(password, user.passwordHash)) return null;
  touchAdminLogin(db, user.id);
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
    disabled: user.disabled,
  };
}
