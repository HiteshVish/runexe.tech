import { defineConfig } from "@playwright/test";

const port = 3470;
const dataDir = "/tmp/runexe-phase10-e2e";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: "line",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 1280, height: 800 },
    launchOptions: {
      executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    },
  },
  webServer: {
    command: `rm -rf ${dataDir} && mkdir -p ${dataDir} && npx next start -p ${port}`,
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ...process.env,
      BLOG_DATA_DIR: dataDir,
      RUNEXE_E2E: "1",
      BLOG_ADMIN_SECRET: "e2e-admin-session-secret-32chars-min",
      BLOG_ADMIN_EMAIL: "e2e-admin@example.com",
      BLOG_ADMIN_PASSWORD: "e2e-admin-pass-12",
      TEMPMAIL_INBOX_SECRET: "e2e-inbox-secret-32-characters-min",
      TESTMAIL_APIKEY: "e2e-not-a-real-key",
      TESTMAIL_NAMESPACE: "e2e",
      CHROME_PATH: process.env.CHROME_PATH || "/usr/bin/google-chrome",
    },
  },
});
