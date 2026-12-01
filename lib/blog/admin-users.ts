import "server-only";
import type { Database } from "sql.js";
import { hashPassword, verifyPassword } from "@/lib/blog/password";

export type AdminUser = {
  id: string;
  email: string;
  name: string;
  role: "admin" | "editor";
  createdAt: string;
  lastLoginAt?: string;
};

type UserRow = {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  role: string;
  created_at: string;
  last_login_at: string | null;
};

function newId(): string {
  return `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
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
    role: row.role === "editor" ? "editor" : "admin",
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at ?? undefined,
    passwordHash: row.password_hash,
  };
}

export function insertAdminUser(
  db: Database,
  input: { email: string; password: string; name?: string; role?: "admin" | "editor" },
): AdminUser {
  const now = new Date().toISOString();
  const user: AdminUser = {
    id: newId(),
    email: input.email.trim().toLowerCase(),
    name: input.name?.trim() || "Admin",
    role: input.role ?? "admin",
    createdAt: now,
  };
  db.run(
    `INSERT INTO admin_users (id, email, password_hash, name, role, created_at, last_login_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL)`,
    [user.id, user.email, hashPassword(input.password), user.name, user.role, user.createdAt],
  );
  return user;
}

export function touchAdminLogin(db: Database, userId: string): void {
  db.run("UPDATE admin_users SET last_login_at = ? WHERE id = ?", [new Date().toISOString(), userId]);
}

/**
 * Ensures at least one admin exists.
 * Seeds from BLOG_ADMIN_EMAIL + BLOG_ADMIN_PASSWORD when the table is empty.
 * Returns true when the DB was modified.
 */
export function ensureAdminUsersSeeded(db: Database): boolean {
  if (countAdminUsers(db) > 0) return false;

  const email = process.env.BLOG_ADMIN_EMAIL?.trim();
  const password = process.env.BLOG_ADMIN_PASSWORD;
  if (!email || !password) {
    console.warn(
      "[blog-admin] admin_users is empty and BLOG_ADMIN_EMAIL/PASSWORD are unset — login will fail until a user is seeded.",
    );
    return false;
  }

  insertAdminUser(db, {
    email,
    password,
    name: "RunExe Admin",
    role: "admin",
  });
  console.info(`[blog-admin] Seeded admin user ${email.toLowerCase()} into SQLite.`);
  return true;
}

/** Verifies email/password against SQLite. Optionally seeds from env when table is empty. */
export function authenticateAdminUser(
  db: Database,
  email: string,
  password: string,
): AdminUser | null {
  // Late seed if env appeared after first boot with empty table.
  if (countAdminUsers(db) === 0) {
    ensureAdminUsersSeeded(db);
  }

  const user = findAdminUserByEmail(db, email);
  if (!user) return null;
  if (!verifyPassword(password, user.passwordHash)) return null;
  touchAdminLogin(db, user.id);
  const { passwordHash: _, ...safe } = user;
  return safe;
}
