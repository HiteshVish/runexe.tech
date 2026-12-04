export type PreflightInput = {
  env: Record<string, string | undefined>;
  nodeVersion: string;
  enginesNode: string;
  nvmrc: string;
  publicDangerousFiles: string[];
  legacyOutsidePublic: boolean;
  scripts: {
    backup: boolean;
    restore: boolean;
    seed: boolean;
  };
};

export type PreflightIssue = {
  check: string;
  detail: string;
};

const REQUIRED_NAMES = [
  "BLOG_ADMIN_SECRET",
  "CF_ACCOUNT_ID",
  "CF_API_TOKEN",
  "CF_D1_DATABASE_ID",
  "CF_BLOG_D1_DATABASE_ID",
  "TESTMAIL_APIKEY",
  "TESTMAIL_NAMESPACE",
  "TEMPMAIL_INBOX_SECRET",
] as const;

const LONG_SECRETS = ["BLOG_ADMIN_SECRET", "TEMPMAIL_INBOX_SECRET"] as const;

function present(env: PreflightInput["env"], name: string): boolean {
  return Boolean(env[name]?.trim());
}

/** Names and pass/fail only. Callers must not print environment values. */
export function productionPreflight(input: PreflightInput): PreflightIssue[] {
  const issues: PreflightIssue[] = [];

  for (const name of REQUIRED_NAMES) {
    if (!present(input.env, name)) issues.push({ check: name, detail: "missing" });
  }
  for (const name of LONG_SECRETS) {
    const value = input.env[name]?.trim() ?? "";
    if (value && value.length < 32) issues.push({ check: name, detail: "shorter than 32 characters" });
  }

  const blogId = input.env.CF_BLOG_D1_DATABASE_ID?.trim() ?? "";
  const rateId = input.env.CF_D1_DATABASE_ID?.trim() ?? "";
  if (blogId && rateId && blogId === rateId) {
    issues.push({
      check: "CF_BLOG_D1_DATABASE_ID",
      detail: "matches CF_D1_DATABASE_ID",
    });
  }

  if (input.env.RUNEXE_E2E === "1") {
    issues.push({ check: "RUNEXE_E2E", detail: "must not be set in production" });
  }

  if (!input.nodeVersion.startsWith("24.")) {
    issues.push({ check: "node", detail: `running ${input.nodeVersion}, required 24.x` });
  }
  if (input.enginesNode.trim() !== "24.x") {
    issues.push({ check: "package.json engines.node", detail: "must be 24.x" });
  }
  if (input.nvmrc.trim() !== "24") {
    issues.push({ check: ".nvmrc", detail: "must be 24" });
  }

  if (!input.scripts.backup) issues.push({ check: "scripts/backup-blog.ts", detail: "missing" });
  if (!input.scripts.restore) issues.push({ check: "scripts/restore-blog.ts", detail: "missing" });
  if (!input.scripts.seed) issues.push({ check: "scripts/seed-blog-snapshot.ts", detail: "missing" });
  if (!input.legacyOutsidePublic) {
    issues.push({ check: "legacy/", detail: "historical source is not in the repository" });
  }
  for (const file of input.publicDangerousFiles) {
    issues.push({ check: `public/${file}`, detail: "must not be publicly served" });
  }

  return issues;
}
