import type { FullConfig } from "@playwright/test";
import { readFile, unlink } from "node:fs/promises";

export default async function teardown(config: FullConfig) {
  // Terminate only the server launched by this exact run. Avoid Windows shell tree-kill,
  // which can leave the database process behind in restricted environments.
  const runId = String(config.metadata.e2eRunId);
  if (!/^[a-f0-9-]{36}$/.test(runId)) throw new Error("Invalid E2E run ID");
  const path = `${process.env.E2E_MVP === "1" ? ".next-mvp" : ".next"}/e2e-${runId}.json`;
  try {
    const { pid, documentPid } = JSON.parse(await readFile(path, "utf8"));
    if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) throw new Error("Invalid E2E server PID");
    for (const target of [documentPid, pid]) {
      if (target === undefined) continue;
      if (!Number.isInteger(target) || target <= 0 || target === process.pid) throw new Error("Invalid E2E child PID");
      try { process.kill(target, "SIGTERM"); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error; }
    }
    await unlink(path);
  } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
}
