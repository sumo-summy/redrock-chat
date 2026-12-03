import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";

const result = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"], {
  stdio: "inherit",
  env: {
    ...process.env,
    CHAT_ISOLATED_BUILD: "1",
    CHAT_WORKSPACE: "mvp",
    CHAT_TRANSPORT: "legacy",
    BETTER_AUTH_SECRET: randomBytes(48).toString("hex"),
    BETTER_AUTH_URL: "http://127.0.0.1:3200",
    DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:1/postgres",
    DOCUMENT_DATABASE_URL: "",
    NEXT_PUBLIC_DOCUMENT_WS_URL: "",
    AI_API_KEY: "",
    OPENIM_SECRET: "",
    SENTRY_DSN: "",
    NEXT_PUBLIC_SENTRY_DSN: "",
    NEXT_TELEMETRY_DISABLED: "1",
  },
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
