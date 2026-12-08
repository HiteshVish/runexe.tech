import "server-only";
import fs from "fs";
import { createRequire } from "module";
import path from "path";
import type { Database, SqlJsStatic } from "sql.js";
import { applyEnvAdminIfNoneEnabled, lockInsecureAdminAccounts } from "@/lib/blog/admin-users";
import { pullBlogSnapshot, pushBlogSnapshot, blogD1Configured } from "@/lib/blog/d1-snapshot";
import { pullRemoteBlogOutcome } from "@/lib/blog/remote-db";
import {
  bumpRevision,
  ensureRevisionTable,
  readOriginRevision,
  readRevision,
  readSnapshotRevision,
  setOriginRevision,
} from "@/lib/blog/revision";
import { MAX_SNAPSHOT_BYTES } from "@/lib/blog/snapshot";
import { StorageError } from "@/lib/blog/storage-error";
import { readSharedBlogDb, writeSharedBlogDb } from "@/lib/blog/shared-catalog";
import { chooseServerlessCatalog, decideDatabaseLoad, serverlessWriteStore, type RemoteState } from "@/lib/blog/sync-decision";
import { SEED_POSTS } from "@/lib/blog/seed-data";
import type {
  BlogCategory,
  BlogPost,
  CoverMeta,
  EducationalVisual,
  InternalLink,
  PostStatus,
  QualityStatus,
  Reference,
  ResearchStatus,
  Section,
  VisualType,
} from "@/lib/blog/types";

const require = createRequire(import.meta.url);

function defaultBlogDataDir(): string {
  if (process.env.BLOG_DATA_DIR) return process.env.BLOG_DATA_DIR;
  // Vercel/AWS Lambda: only /tmp is writable.
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join("/tmp", "runexe-blog-data");
  }
  return path.join(process.cwd(), "data");
}

/** Holds blog.db and generated cover images. Override with BLOG_DATA_DIR to keep it outside the app folder. */
export function blogDataDir(): string {
  return defaultBlogDataDir();
}

export function blogDbPath(): string {
  return path.join(blogDataDir(), "blog.db");
}
/** Read-only copy shipped with the deployment (used to bootstrap /tmp on serverless). */
export const BUNDLED_BLOG_DB_PATH = path.join(process.cwd(), "data", "blog.db");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS posts (
  slug TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  category TEXT NOT NULL,
  date TEXT NOT NULL,
  read_minutes INTEGER NOT NULL,
  popularity INTEGER NOT NULL,
  cover TEXT NOT NULL,
  cover_alt TEXT NOT NULL,
  featured INTEGER NOT NULL DEFAULT 0,
  author TEXT NOT NULL,
  intro TEXT NOT NULL,
  sections_json TEXT NOT NULL,
  references_json TEXT,
  status TEXT NOT NULL DEFAULT 'published'
);
CREATE INDEX IF NOT EXISTS idx_posts_date ON posts(date DESC);
CREATE INDEX IF NOT EXISTS idx_posts_popularity ON posts(popularity DESC);
CREATE INDEX IF NOT EXISTS idx_posts_category ON posts(category);

CREATE TABLE IF NOT EXISTS generation_runs (
  id TEXT PRIMARY KEY NOT NULL,
  post_slug TEXT,
  requested_topic TEXT,
  selected_topic TEXT,
  status TEXT NOT NULL,
  stage TEXT NOT NULL,
  model_research TEXT,
  model_writer TEXT,
  model_editor TEXT,
  image_model TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  token_usage_json TEXT,
  search_usage_json TEXT,
  image_usage_json TEXT,
  estimated_cost REAL,
  warnings_json TEXT,
  error_code TEXT,
  error_message TEXT,
  request_json TEXT,
  brief_json TEXT,
  quality_json TEXT
);

CREATE TABLE IF NOT EXISTS admin_users (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  created_at TEXT NOT NULL,
  last_login_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_users_email ON admin_users(email);

CREATE TABLE IF NOT EXISTS login_attempts (
  ip_hash TEXT PRIMARY KEY NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);
`;

const ADDITIVE_COLUMNS: Array<{ name: string; ddl: string }> = [
  { name: "status", ddl: "ALTER TABLE posts ADD COLUMN status TEXT NOT NULL DEFAULT 'published'" },
  { name: "seo_title", ddl: "ALTER TABLE posts ADD COLUMN seo_title TEXT" },
  { name: "meta_description", ddl: "ALTER TABLE posts ADD COLUMN meta_description TEXT" },
  { name: "primary_keyword", ddl: "ALTER TABLE posts ADD COLUMN primary_keyword TEXT" },
  { name: "search_intent", ddl: "ALTER TABLE posts ADD COLUMN search_intent TEXT" },
  { name: "canonical_topic", ddl: "ALTER TABLE posts ADD COLUMN canonical_topic TEXT" },
  { name: "topic_fingerprint", ddl: "ALTER TABLE posts ADD COLUMN topic_fingerprint TEXT" },
  { name: "research_status", ddl: "ALTER TABLE posts ADD COLUMN research_status TEXT" },
  { name: "researched_at", ddl: "ALTER TABLE posts ADD COLUMN researched_at TEXT" },
  { name: "research_json", ddl: "ALTER TABLE posts ADD COLUMN research_json TEXT" },
  { name: "sources_json", ddl: "ALTER TABLE posts ADD COLUMN sources_json TEXT" },
  { name: "internal_links_json", ddl: "ALTER TABLE posts ADD COLUMN internal_links_json TEXT" },
  { name: "image_prompt", ddl: "ALTER TABLE posts ADD COLUMN image_prompt TEXT" },
  { name: "cover_concept", ddl: "ALTER TABLE posts ADD COLUMN cover_concept TEXT" },
  { name: "visual_type", ddl: "ALTER TABLE posts ADD COLUMN visual_type TEXT" },
  { name: "quality_status", ddl: "ALTER TABLE posts ADD COLUMN quality_status TEXT" },
  { name: "quality_score", ddl: "ALTER TABLE posts ADD COLUMN quality_score REAL" },
  { name: "generation_warnings_json", ddl: "ALTER TABLE posts ADD COLUMN generation_warnings_json TEXT" },
  { name: "ai_generation_version", ddl: "ALTER TABLE posts ADD COLUMN ai_generation_version TEXT" },
  { name: "ai_generated", ddl: "ALTER TABLE posts ADD COLUMN ai_generated INTEGER DEFAULT 0" },
  { name: "last_fact_checked_at", ddl: "ALTER TABLE posts ADD COLUMN last_fact_checked_at TEXT" },
  { name: "educational_visuals_json", ddl: "ALTER TABLE posts ADD COLUMN educational_visuals_json TEXT" },
  { name: "cover_meta_json", ddl: "ALTER TABLE posts ADD COLUMN cover_meta_json TEXT" },
];

type PostRow = {
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  date: string;
  read_minutes: number;
  popularity: number;
  cover: string;
  cover_alt: string;
  featured: number;
  author: string;
  intro: string;
  sections_json: string;
  references_json: string | null;
  status: string;
  seo_title?: string | null;
  meta_description?: string | null;
  primary_keyword?: string | null;
  search_intent?: string | null;
  canonical_topic?: string | null;
  topic_fingerprint?: string | null;
  research_status?: string | null;
  researched_at?: string | null;
  research_json?: string | null;
  sources_json?: string | null;
  internal_links_json?: string | null;
  image_prompt?: string | null;
  cover_concept?: string | null;
  visual_type?: string | null;
  quality_status?: string | null;
  quality_score?: number | null;
  generation_warnings_json?: string | null;
  ai_generation_version?: string | null;
  ai_generated?: number | null;
  last_fact_checked_at?: string | null;
  educational_visuals_json?: string | null;
  cover_meta_json?: string | null;
};

let sqlPromise: Promise<SqlJsStatic> | null = null;
let dbPromise: Promise<Database> | null = null;
/** mtime of blog.db that the in-memory copy was loaded from or last written to. */
let dbMtime = 0;
/** When the in-memory DB was opened (serverless TTL refresh). */
let dbOpenedAt = 0;
let dbOpenedPath = "";
let allowRemotePush = false;
let loadedSnapshotRevision = 0;
/** Where the file opened by this process came from. Bundled copies drop the dev admin accounts. */
let catalogSource: "remote" | "shared" | "local" | "bundled" | "empty" = "empty";
const SERVERLESS_DB_TTL_MS = 2_000;

function isServerless(): boolean {
  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
}

function getSql(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    // Inline WASM build — no separate sql-wasm.wasm file (Vercel/serverless safe).
    const initSqlJs = require("sql.js/dist/sql-wasm-inline.js") as (config?: {
      locateFile?: (file: string) => string;
    }) => Promise<SqlJsStatic>;
    sqlPromise = initSqlJs();
  }
  return sqlPromise;
}

async function revisionFromBytes(bytes: Buffer, source: "content" | "snapshot" = "content"): Promise<number> {
  const SQL = await getSql();
  const db = new SQL.Database(bytes);
  try {
    return source === "snapshot" ? readSnapshotRevision(db) : readRevision(db);
  } finally {
    db.close();
  }
}

async function loadRemote(): Promise<{ state: RemoteState; bytes?: Buffer; revision: number }> {
  if (!isServerless()) return { state: "skipped", revision: 0 };
  if (blogD1Configured()) {
    const snapshot = await pullBlogSnapshot();
    if (snapshot.status === "ok") {
      try {
        await revisionFromBytes(snapshot.bytes, "snapshot");
      } catch (err) {
        console.error("[blog-db] Snapshot bytes are not a database", err instanceof Error ? err.name : "error");
        loadedSnapshotRevision = 0;
        return { state: "unavailable", revision: 0 };
      }
      if (snapshot.revision <= 0) {
        loadedSnapshotRevision = 0;
        return { state: "empty", revision: 0 };
      }
      loadedSnapshotRevision = snapshot.revision;
      return { state: "ok", bytes: snapshot.bytes, revision: snapshot.revision };
    }
    loadedSnapshotRevision = 0;
    return { state: snapshot.status, revision: 0 };
  }
  const outcome = await pullRemoteBlogOutcome();
  if (outcome.status !== "ok") {
    loadedSnapshotRevision = 0;
    return { state: outcome.status === "skipped" ? "skipped" : outcome.status, revision: 0 };
  }
  try {
    const revision = await revisionFromBytes(outcome.bytes);
    if (revision <= 0) {
      loadedSnapshotRevision = 0;
      return { state: "empty", revision: 0 };
    }
    loadedSnapshotRevision = revision;
    return { state: "ok", bytes: outcome.bytes, revision };
  } catch (err) {
    console.error("[blog-db] Remote database could not be read", err instanceof Error ? err.name : "error");
    loadedSnapshotRevision = 0;
    return { state: "unavailable", revision: 0 };
  }
}

/**
 * On serverless, prefer the shared remote DB. A failed read must not replace it
 * with the database bundled in the deployment.
 */
async function ensureRuntimeDbFile(): Promise<void> {
  const dbPath = blogDbPath();
  fs.mkdirSync(blogDataDir(), { recursive: true });
  const remote = await loadRemote();
  const hasLocal = fs.existsSync(dbPath);
  let localRevision = 0;
  if (hasLocal) {
    try {
      localRevision = await revisionFromBytes(fs.readFileSync(dbPath), blogD1Configured() ? "snapshot" : "content");
    } catch {
      localRevision = 0;
    }
  }
  const decision = decideDatabaseLoad({
    serverless: isServerless(),
    remote: remote.state,
    hasLocal,
    localRevision,
    remoteRevision: remote.revision,
    hasBundled: fs.existsSync(BUNDLED_BLOG_DB_PATH),
  });
  allowRemotePush = decision.allowPush;
  if (decision.source === "remote" && remote.bytes) {
    fs.writeFileSync(dbPath, remote.bytes);
    catalogSource = "remote";
    return;
  }
  if (!isServerless()) {
    if (decision.source === "bundled" && !hasLocal) {
      fs.copyFileSync(BUNDLED_BLOG_DB_PATH, dbPath);
      catalogSource = "bundled";
      return;
    }
    catalogSource = hasLocal ? "local" : "empty";
    return;
  }
  if (blogD1Configured() || decision.allowPush) {
    catalogSource = hasLocal ? "local" : "empty";
    return;
  }

  const shared = await readSharedBlogDb();
  let sharedRevision: number | null = null;
  if (shared) {
    try {
      sharedRevision = await revisionFromBytes(shared);
    } catch {
      sharedRevision = null;
    }
  }
  const choice = chooseServerlessCatalog({
    d1Configured: false,
    allowPush: false,
    hasLocal,
    localRevision,
    sharedRevision,
    hasBundled: fs.existsSync(BUNDLED_BLOG_DB_PATH),
  });
  catalogSource = choice;
  if (choice === "shared" && shared) {
    fs.writeFileSync(dbPath, shared);
    return;
  }
  if (choice === "bundled") {
    fs.copyFileSync(BUNDLED_BLOG_DB_PATH, dbPath);
  }
}

function fileMtime(): number {
  try {
    return fs.statSync(blogDbPath()).mtimeMs;
  } catch {
    return 0;
  }
}

export function persistDb(db: Database): void {
  const dbPath = blogDbPath();
  fs.mkdirSync(blogDataDir(), { recursive: true });
  const bytes = Buffer.from(db.export());
  const tmp = `${dbPath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, bytes);
  fs.renameSync(tmp, dbPath);
  dbMtime = fileMtime();
  dbOpenedPath = dbPath;
  dbOpenedAt = Date.now();
  dbPromise = Promise.resolve(db);
}

async function uploadDatabase(bytes: Buffer): Promise<void> {
  if (bytes.length > MAX_SNAPSHOT_BYTES) {
    console.error("[blog-db] Database is too large to sync.");
    throw new StorageError();
  }
  if (serverlessWriteStore(blogD1Configured()) === "refused" || loadedSnapshotRevision <= 0) {
    console.error(
      "[blog-db] Blog storage is not initialized. Production writes need an existing D1 snapshot. The bundled database was not uploaded.",
    );
    throw new StorageError("Blog storage is not initialized.");
  }
  const written = await pushBlogSnapshot(bytes, loadedSnapshotRevision);
  if (written !== "ok") {
    console.error("[blog-db] Snapshot was not stored", written);
    throw new StorageError();
  }
  loadedSnapshotRevision = loadedSnapshotRevision <= 0 ? 1 : loadedSnapshotRevision + 1;
}

function restorePreviousDatabase(bytes: Buffer | null): void {
  if (!bytes) return;
  fs.writeFileSync(blogDbPath(), bytes, { mode: 0o600 });
}

export async function persistDbAndSync(db: Database, opts?: { requireRemote?: boolean }): Promise<void> {
  const requireRemote = opts?.requireRemote ?? false;
  const previous = fs.existsSync(blogDbPath()) ? fs.readFileSync(blogDbPath()) : null;
  const expected = readOriginRevision(db) ?? readRevision(db);
  if (readOriginRevision(db) === null) setOriginRevision(db, expected);
  bumpRevision(db);
  setOriginRevision(db, readRevision(db));
  persistDb(db);
  if (!isServerless()) return;
  if (!allowRemotePush) {
    const stored = await writeSharedBlogDb(fs.readFileSync(blogDbPath()));
    if (!stored) {
      console.error("[blog-db] Blog snapshot was not uploaded. The temporary copy was kept.");
    }
    return;
  }
  try {
    await uploadDatabase(fs.readFileSync(blogDbPath()));
  } catch (err) {
    console.error("[blog-db] Remote sync failed", err instanceof Error ? err.name : "error");
    if (requireRemote) {
      restorePreviousDatabase(previous);
      throw err instanceof StorageError ? err : new StorageError();
    }
  }
}

function parseJson<T>(raw: string | null | undefined): T | undefined {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

export function insertPost(db: Database, post: BlogPost): void {
  db.run(
    `INSERT INTO posts (
      slug, title, excerpt, category, date, read_minutes, popularity,
      cover, cover_alt, featured, author, intro, sections_json, references_json, status,
      seo_title, meta_description, primary_keyword, search_intent, canonical_topic, topic_fingerprint,
      research_status, researched_at, research_json, sources_json, internal_links_json,
      image_prompt, cover_concept, visual_type, quality_status, quality_score,
      generation_warnings_json, ai_generation_version, ai_generated, last_fact_checked_at,
      educational_visuals_json, cover_meta_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      post.slug,
      post.title,
      post.excerpt,
      post.category,
      post.date,
      post.readMinutes,
      post.popularity,
      post.cover,
      post.coverAlt,
      post.featured ? 1 : 0,
      post.author,
      post.intro,
      JSON.stringify(post.sections),
      post.references ? JSON.stringify(post.references) : null,
      post.status === "draft" ? "draft" : "published",
      post.seoTitle ?? null,
      post.metaDescription ?? null,
      post.primaryKeyword ?? null,
      post.searchIntent ?? null,
      post.canonicalTopic ?? null,
      post.topicFingerprint ?? null,
      post.researchStatus ?? null,
      post.researchedAt ?? null,
      post.researchJson ? JSON.stringify(post.researchJson) : null,
      post.sourcesJson ? JSON.stringify(post.sourcesJson) : null,
      post.internalLinks ? JSON.stringify(post.internalLinks) : null,
      post.imagePrompt ?? null,
      post.coverConcept ?? null,
      post.visualType ?? null,
      post.qualityStatus ?? null,
      post.qualityScore ?? null,
      post.generationWarnings ? JSON.stringify(post.generationWarnings) : null,
      post.aiGenerationVersion ?? null,
      post.aiGenerated ? 1 : 0,
      post.lastFactCheckedAt ?? null,
      post.educationalVisuals ? JSON.stringify(post.educationalVisuals) : null,
      post.coverMeta ? JSON.stringify(post.coverMeta) : null,
    ],
  );
}

export function seedPosts(db: Database, posts: BlogPost[] = SEED_POSTS): number {
  db.run("DELETE FROM posts");
  for (const post of posts) insertPost(db, post);
  persistDb(db);
  return posts.length;
}

/** Creates tables and upgrades older databases. Returns true when the file needs saving. */
export function applyBlogSchema(db: Database): void {
  ensureSchema(db);
}

function ensureSchema(db: Database): boolean {
  db.exec(SCHEMA);
  ensureRevisionTable(db);
  const columns = db.exec("PRAGMA table_info(posts)")[0]?.values.map((row) => String(row[1])) ?? [];
  let changed = false;
  for (const col of ADDITIVE_COLUMNS) {
    if (!columns.includes(col.name)) {
      db.run(col.ddl);
      changed = true;
    }
  }
  const adminColumns = db.exec("PRAGMA table_info(admin_users)")[0]?.values.map((row) => String(row[1])) ?? [];
  if (!adminColumns.includes("disabled")) {
    db.run("ALTER TABLE admin_users ADD COLUMN disabled INTEGER NOT NULL DEFAULT 0");
    changed = true;
  }
  return changed;
}

function countPosts(db: Database): number {
  const result = db.exec("SELECT COUNT(*) AS c FROM posts");
  return Number(result[0]?.values[0]?.[0] ?? 0);
}

async function openDb(): Promise<Database> {
  await ensureRuntimeDbFile();
  const SQL = await getSql();
  const dbPath = blogDbPath();
  let db: Database;
  try {
    db = fs.existsSync(dbPath) ? new SQL.Database(fs.readFileSync(dbPath)) : new SQL.Database();
  } catch (err) {
    console.error("[blog-db] Database file is unreadable", err instanceof Error ? err.name : "error");
    throw new StorageError("The blog database could not be read.");
  }
  let migrated = false;
  try {
    migrated = ensureSchema(db);
  } catch (err) {
    console.error("[blog-db] Database file is unreadable", err instanceof Error ? err.name : "error");
    throw new StorageError("The blog database could not be read.");
  }
  const openedFromBundle = catalogSource === "bundled";
  if (isServerless() && openedFromBundle && !blogD1Configured()) {
    db.run("DELETE FROM admin_users");
    db.run("DELETE FROM login_attempts");
  }
  const lockedAccounts = lockInsecureAdminAccounts(db);
  const bootstrapped = applyEnvAdminIfNoneEnabled(db);

  if (!isServerless() && countPosts(db) === 0) {
    seedPosts(db);
    await persistDbAndSync(db);
  } else if (!isServerless() && (migrated || lockedAccounts > 0 || bootstrapped)) {
    await persistDbAndSync(db);
  } else if (isServerless() && allowRemotePush && (migrated || lockedAccounts > 0 || bootstrapped)) {
    await persistDbAndSync(db);
  } else if (isServerless() && openedFromBundle && !blogD1Configured()) {
    await persistDbAndSync(db);
  }

  return db;
}

export function getBlogDb(): Promise<Database> {
  const serverless = isServerless();
  const mtime = fileMtime();
  const pathChanged = dbOpenedPath !== blogDbPath();
  const stale = serverless && Date.now() - dbOpenedAt > SERVERLESS_DB_TTL_MS;
  if (!dbPromise || pathChanged || mtime !== dbMtime || stale) {
    dbMtime = mtime;
    dbOpenedPath = blogDbPath();
    dbPromise = openDb().then((db) => {
      dbOpenedAt = Date.now();
      return db;
    });
  }
  return dbPromise;
}

export function resetBlogDbCache(): void {
  dbPromise = null;
  dbOpenedAt = 0;
  dbOpenedPath = "";
  allowRemotePush = false;
  loadedSnapshotRevision = 0;
  catalogSource = "empty";
}

export function rowToPost(row: PostRow): BlogPost {
  const post: BlogPost = {
    status: row.status === "draft" ? "draft" : "published",
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    category: row.category as BlogCategory,
    date: row.date,
    readMinutes: row.read_minutes,
    popularity: row.popularity,
    cover: row.cover,
    coverAlt: row.cover_alt,
    author: row.author,
    intro: row.intro,
    sections: JSON.parse(row.sections_json) as Section[],
  };
  if (row.featured) post.featured = true;
  if (row.references_json) post.references = JSON.parse(row.references_json) as Reference[];
  if (row.seo_title) post.seoTitle = row.seo_title;
  if (row.meta_description) post.metaDescription = row.meta_description;
  if (row.primary_keyword) post.primaryKeyword = row.primary_keyword;
  if (row.search_intent) post.searchIntent = row.search_intent;
  if (row.canonical_topic) post.canonicalTopic = row.canonical_topic;
  if (row.topic_fingerprint) post.topicFingerprint = row.topic_fingerprint;
  if (row.research_status) post.researchStatus = row.research_status as ResearchStatus;
  if (row.researched_at) post.researchedAt = row.researched_at;
  post.researchJson = parseJson(row.research_json);
  post.sourcesJson = parseJson(row.sources_json);
  post.internalLinks = parseJson<InternalLink[]>(row.internal_links_json);
  if (row.image_prompt) post.imagePrompt = row.image_prompt;
  if (row.cover_concept) post.coverConcept = row.cover_concept;
  if (row.visual_type) post.visualType = row.visual_type as VisualType;
  if (row.quality_status) post.qualityStatus = row.quality_status as QualityStatus;
  if (typeof row.quality_score === "number") post.qualityScore = row.quality_score;
  post.generationWarnings = parseJson<string[]>(row.generation_warnings_json);
  if (row.ai_generation_version) post.aiGenerationVersion = row.ai_generation_version;
  if (row.ai_generated) post.aiGenerated = true;
  if (row.last_fact_checked_at) post.lastFactCheckedAt = row.last_fact_checked_at;
  post.educationalVisuals = parseJson<EducationalVisual[]>(row.educational_visuals_json);
  post.coverMeta = parseJson<CoverMeta>(row.cover_meta_json);
  return post;
}

function selectPosts(db: Database, sql: string, params: string[] = []): BlogPost[] {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const posts: BlogPost[] = [];
  while (stmt.step()) {
    posts.push(rowToPost(stmt.getAsObject() as PostRow));
  }
  stmt.free();
  return posts;
}

export function queryAllPosts(db: Database): BlogPost[] {
  return selectPosts(db, "SELECT * FROM posts ORDER BY date DESC, popularity DESC");
}

export async function publishedPostReferencesMedia(fileName: string): Promise<boolean> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*\.(jpg|png|webp)$/.test(fileName)) return false;
  const url = `/media/blog/${fileName}`;
  const db = await getBlogDb();
  const stmt = db.prepare(
    `SELECT 1 FROM posts WHERE status = 'published'
     AND (cover = ? OR instr(COALESCE(sections_json, ''), ?) > 0 OR instr(COALESCE(educational_visuals_json, ''), ?) > 0)
     LIMIT 1`,
  );
  stmt.bind([url, url, url]);
  const found = stmt.step();
  stmt.free();
  return found;
}

export function queryPostBySlug(db: Database, slug: string): BlogPost | undefined {
  return selectPosts(db, "SELECT * FROM posts WHERE slug = ?", [slug])[0];
}

export function queryPublishedPosts(db: Database): BlogPost[] {
  return selectPosts(db, "SELECT * FROM posts WHERE status = 'published' ORDER BY date DESC, popularity DESC");
}

export function queryPublishedPostBySlug(db: Database, slug: string): BlogPost | undefined {
  return selectPosts(db, "SELECT * FROM posts WHERE status = 'published' AND slug = ?", [slug])[0];
}

export function deletePost(db: Database, slug: string): boolean {
  const existing = queryPostBySlug(db, slug);
  if (!existing) return false;
  db.run("DELETE FROM posts WHERE slug = ?", [slug]);
  return true;
}

export function upsertPost(db: Database, post: BlogPost): void {
  db.run("DELETE FROM posts WHERE slug = ?", [post.slug]);
  insertPost(db, post);
}

export function setPostStatus(db: Database, slug: string, status: PostStatus): void {
  db.run("UPDATE posts SET status = ? WHERE slug = ?", [status, slug]);
}

export function setFeaturedPost(db: Database, slug: string): void {
  db.run("UPDATE posts SET featured = 0");
  db.run("UPDATE posts SET featured = 1 WHERE slug = ?", [slug]);
}

export type GenerationRunRow = {
  id: string;
  post_slug: string | null;
  requested_topic: string | null;
  selected_topic: string | null;
  status: string;
  stage: string;
  model_research: string | null;
  model_writer: string | null;
  model_editor: string | null;
  image_model: string | null;
  started_at: string;
  finished_at: string | null;
  warnings_json: string | null;
  error_code: string | null;
  error_message: string | null;
  quality_json: string | null;
  brief_json: string | null;
  estimated_cost: number | null;
};

export function insertGenerationRun(
  db: Database,
  run: {
    id: string;
    requestedTopic?: string;
    status: string;
    stage: string;
    requestJson?: unknown;
  },
): void {
  db.run(
    `INSERT INTO generation_runs (
      id, post_slug, requested_topic, selected_topic, status, stage,
      started_at, request_json
    ) VALUES (?, NULL, ?, NULL, ?, ?, ?, ?)`,
    [
      run.id,
      run.requestedTopic ?? null,
      run.status,
      run.stage,
      new Date().toISOString(),
      run.requestJson ? JSON.stringify(run.requestJson) : null,
    ],
  );
}

export function updateGenerationRun(
  db: Database,
  id: string,
  patch: Partial<{
    postSlug: string;
    selectedTopic: string;
    status: string;
    stage: string;
    modelResearch: string;
    modelWriter: string;
    modelEditor: string;
    imageModel: string;
    finishedAt: string;
    warnings: string[];
    errorCode: string;
    errorMessage: string;
    briefJson: unknown;
    qualityJson: unknown;
    estimatedCost: number;
    tokenUsage: unknown;
  }>,
): void {
  const fields: string[] = [];
  const values: Array<string | number | null> = [];
  const map: Array<[keyof typeof patch, string]> = [
    ["postSlug", "post_slug"],
    ["selectedTopic", "selected_topic"],
    ["status", "status"],
    ["stage", "stage"],
    ["modelResearch", "model_research"],
    ["modelWriter", "model_writer"],
    ["modelEditor", "model_editor"],
    ["imageModel", "image_model"],
    ["finishedAt", "finished_at"],
    ["errorCode", "error_code"],
    ["errorMessage", "error_message"],
  ];
  for (const [key, col] of map) {
    if (patch[key] !== undefined) {
      fields.push(`${col} = ?`);
      values.push(patch[key] as string);
    }
  }
  if (patch.warnings) {
    fields.push("warnings_json = ?");
    values.push(JSON.stringify(patch.warnings));
  }
  if (patch.briefJson !== undefined) {
    fields.push("brief_json = ?");
    values.push(JSON.stringify(patch.briefJson));
  }
  if (patch.qualityJson !== undefined) {
    fields.push("quality_json = ?");
    values.push(JSON.stringify(patch.qualityJson));
  }
  if (patch.estimatedCost !== undefined) {
    fields.push("estimated_cost = ?");
    values.push(patch.estimatedCost);
  }
  if (patch.tokenUsage !== undefined) {
    fields.push("token_usage_json = ?");
    values.push(JSON.stringify(patch.tokenUsage));
  }
  if (!fields.length) return;
  values.push(id);
  db.run(`UPDATE generation_runs SET ${fields.join(", ")} WHERE id = ?`, values);
}

export function getGenerationRun(db: Database, id: string): GenerationRunRow | undefined {
  const stmt = db.prepare("SELECT * FROM generation_runs WHERE id = ?");
  stmt.bind([id]);
  if (!stmt.step()) {
    stmt.free();
    return undefined;
  }
  const row = stmt.getAsObject() as GenerationRunRow;
  stmt.free();
  return row;
}

export async function withBlogMutation<T>(fn: (db: Database) => T): Promise<T> {
  const db = await getBlogDb();
  try {
    const result = fn(db);
    await persistDbAndSync(db, { requireRemote: true });
    return result;
  } catch (err) {
    resetBlogDbCache();
    throw err;
  }
}
