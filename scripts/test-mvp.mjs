import { spawnSync } from "node:child_process";

const run = spawnSync(process.execPath, ["node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(2)], {
  stdio: "inherit", env: { ...process.env, E2E_MVP: "1" },
});
if (run.error) throw run.error;
process.exitCode = run.status ?? 1;
