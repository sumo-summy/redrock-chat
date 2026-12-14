import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cleanStandalone } from "./files.mjs";

const mvp = process.argv[2] === "--mvp";
const dist = mvp ? ".next-mvp" : ".next";
const args = process.argv.slice(mvp ? 3 : 2);
const result = spawnSync(process.execPath, [
  "node_modules/next/dist/bin/next", "build", ...(mvp ? ["--webpack"] : []), ...args,
], {
  stdio: "inherit",
  env: {
    ...process.env,
    CHAT_ISOLATED_BUILD: mvp ? "1" : "0",
    ...(mvp ? {
      CHAT_WORKSPACE: "mvp", CHAT_TRANSPORT: "legacy",
      BETTER_AUTH_SECRET: randomBytes(48).toString("hex"),
      BETTER_AUTH_URL: "http://127.0.0.1:3200",
      DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:1/postgres",
      DOCUMENT_DATABASE_URL: "", NEXT_PUBLIC_DOCUMENT_WS_URL: "",
      AI_API_KEY: "", AI_CHAT_API_KEY: "", OPENIM_SECRET: "",
      SENTRY_DSN: "", NEXT_PUBLIC_SENTRY_DSN: "", NEXT_TELEMETRY_DISABLED: "1",
    } : {}),
  },
});
// Next copies loaded environment files independently of outputFileTracingExcludes.
cleanStandalone(dist, result.status === 0);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
