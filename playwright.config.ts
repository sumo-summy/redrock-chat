import { defineConfig, devices } from "@playwright/test";
import { randomUUID } from "node:crypto";

const baseURL = `http://127.0.0.1:${process.env.E2E_PORT || 3100}`;
const runId = randomUUID();

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.e2e.spec.ts",
  ...(process.env.E2E_MVP === "1" ? { grep: /红岩 MVP/, outputDir: ".next-mvp/test-results" } : {}),
  timeout: 60_000,
  workers: 1,
  metadata: { e2eRunId: runId },
  globalTeardown: "./tests/teardown.ts",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], channel: process.env.CI ? undefined : "chrome" } }],
  webServer: {
    command: "node scripts/e2e-server.mjs",
    env: { E2E_RUN_ID: runId },
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
