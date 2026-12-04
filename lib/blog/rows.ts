import type { Database } from "sql.js";

/** Tables that move in a blog migration. Login counters stay behind. */
export const MIGRATION_TABLES = ["posts", "admin_users", "generation_runs"] as const;
export type MigrationTable = (typeof MIGRATION_TABLES)[number];

export type RowDump = Record<MigrationTable, Array<Record<string, string | number | null>>>;

export type ImportResult = {
  inserted: Record<MigrationTable, number>;
  skipped: Record<MigrationTable, number>;
};

function columnsOf(db: Database, table: string): string[] {
  const info = db.exec(`PRAGMA table_info(${table})`);
  return info[0]?.values.map((row) => String(row[1])) ?? [];
}

function dumpTable(db: Database, table: MigrationTable): Array<Record<string, string | number | null>> {
  const columns = columnsOf(db, table);
  if (!columns.length) return [];
  const stmt = db.prepare(`SELECT ${columns.map((column) => `"${column}"`).join(", ")} FROM ${table}`);
  const rows: Array<Record<string, string | number | null>> = [];
  while (stmt.step()) {
    const raw = stmt.getAsObject();
    const row: Record<string, string | number | null> = {};
    for (const column of columns) {
      const value = raw[column];
      if (value === null || value === undefined) row[column] = null;
      else if (typeof value === "number") row[column] = value;
      else row[column] = String(value);
    }
    rows.push(row);
  }
  stmt.free();
  return rows;
}

export function exportRows(db: Database): RowDump {
  return {
    posts: dumpTable(db, "posts"),
    admin_users: dumpTable(db, "admin_users"),
    generation_runs: dumpTable(db, "generation_runs"),
  };
}

/** Inserts rows that are not already present. Existing slugs, emails, and run ids are left unchanged. */
export function importRows(db: Database, dump: RowDump): ImportResult {
  const inserted = { posts: 0, admin_users: 0, generation_runs: 0 };
  const skipped = { posts: 0, admin_users: 0, generation_runs: 0 };
  for (const table of MIGRATION_TABLES) {
    const allowed = new Set(columnsOf(db, table));
    for (const row of dump[table] ?? []) {
      const names = Object.keys(row).filter((name) => allowed.has(name));
      if (!names.length) {
        skipped[table] += 1;
        continue;
      }
      const before = countTable(db, table);
      const placeholders = names.map(() => "?").join(", ");
      db.run(
        `INSERT OR IGNORE INTO ${table} (${names.map((name) => `"${name}"`).join(", ")}) VALUES (${placeholders})`,
        names.map((name) => row[name]),
      );
      if (countTable(db, table) === before) skipped[table] += 1;
      else inserted[table] += 1;
    }
  }
  return { inserted, skipped };
}

export function countTable(db: Database, table: MigrationTable): number {
  const result = db.exec(`SELECT COUNT(*) FROM ${table}`);
  return Number(result[0]?.values[0]?.[0] ?? 0);
}
