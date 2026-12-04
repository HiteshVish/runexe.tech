import fs from "fs";
import path from "path";
import { productionPreflight } from "../lib/security/preflight";

const ROOT = process.cwd();

function walkPublic(dir: string, prefix = ""): string[] {
  if (!fs.existsSync(dir)) return [];
  const found: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...walkPublic(path.join(dir, entry.name), rel));
    else if (/\.(php|db|sqlite|sql|env)$/i.test(entry.name) || entry.name === "blog.db") found.push(rel);
  }
  return found;
}

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")) as {
  engines?: { node?: string };
};
const nvmrc = fs.existsSync(path.join(ROOT, ".nvmrc")) ? fs.readFileSync(path.join(ROOT, ".nvmrc"), "utf8") : "";

const issues = productionPreflight({
  env: process.env,
  nodeVersion: process.versions.node,
  enginesNode: pkg.engines?.node ?? "",
  nvmrc,
  publicDangerousFiles: walkPublic(path.join(ROOT, "public")),
  legacyOutsidePublic: fs.existsSync(path.join(ROOT, "legacy")) && !fs.existsSync(path.join(ROOT, "public", "legacy")),
  scripts: {
    backup: fs.existsSync(path.join(ROOT, "scripts/backup-blog.ts")),
    restore: fs.existsSync(path.join(ROOT, "scripts/restore-blog.ts")),
    seed: fs.existsSync(path.join(ROOT, "scripts/seed-blog-snapshot.ts")),
  },
});

if (issues.length) {
  console.error("preflight: fail");
  for (const issue of issues) console.error(`- ${issue.check}: ${issue.detail}`);
  process.exit(1);
}

console.log("preflight: pass");
