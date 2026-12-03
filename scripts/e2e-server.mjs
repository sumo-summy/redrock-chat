// Isolated demo/test server. The demo always gets an in-memory database.
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { join, resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import nextEnv from "@next/env";

const demo = process.argv.includes("--demo");
const mvp = demo || process.env.E2E_MVP === "1";
const liveOpenIM = !mvp && process.env.OPENIM_LIVE_TEST === "1";
if (liveOpenIM) nextEnv.loadEnvConfig(process.cwd());

const root = process.cwd();
const dist = mvp ? ".next-mvp" : ".next";
const standalone = join(dist, "standalone");
if (!existsSync(join(standalone, "server.js"))) throw new Error(`请先执行 npm run ${mvp ? "build:mvp" : "build"}`);
const port = Number(demo ? process.env.DEMO_PORT || 3200 : process.env.E2E_PORT || 3100);
const env = {
  ...process.env,
  NODE_ENV: "production",
  HOSTNAME: "127.0.0.1",
  PORT: String(port),
  BETTER_AUTH_URL: `http://127.0.0.1:${port}`,
  BETTER_AUTH_SECRET: randomBytes(48).toString("hex"),
  CHAT_UPLOAD_DIR: resolve("data", demo ? "demo-uploads" : "e2e-uploads", `${Date.now()}-${process.pid}`),
  AI_API_URL: "", AI_API_KEY: "", AI_MODEL: "",
  SENTRY_DSN: "", NEXT_PUBLIC_SENTRY_DSN: "",
  CHAT_TRANSPORT: !mvp && process.env.OPENIM_NATIVE_TEST === "1" ? "openim" : "legacy",
  CHAT_WORKSPACE: mvp ? "mvp" : "extended",
  DOCUMENT_DATABASE_URL: "",
  DOCUMENT_PORT: String(process.env.E2E_DOCUMENT_PORT || 1235),
  DOCUMENT_HOST: "127.0.0.1",
  DOCUMENT_WS_URL: `ws://127.0.0.1:${process.env.E2E_DOCUMENT_PORT || 1235}`,
  ...(liveOpenIM ? {} : { OPENIM_API_URL: "", OPENIM_WS_URL: "", OPENIM_ADMIN_ID: "", OPENIM_SECRET: "" }),
};

let database;
let socket;
if (!mvp && process.env.E2E_DATABASE_URL) {
  env.DATABASE_URL = process.env.E2E_DATABASE_URL;
  // Only an explicitly supplied disposable test database is migrated.
  await new Promise((done, reject) => {
    const migration = spawn(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env, stdio: "inherit", windowsHide: true });
    migration.once("error", reject);
    migration.once("exit", code => code === 0 ? done() : reject(new Error(`Test migration failed: ${code}`)));
  });
} else {
  database = new PGlite();
  await database.waitReady;
  for (const directory of readdirSync("prisma/migrations").sort()) {
    const file = join("prisma/migrations", directory, "migration.sql");
    if (existsSync(file)) await database.exec(readFileSync(file, "utf8"));
  }
  const dbPort = Number(demo ? process.env.DEMO_DB_PORT || 5435 : process.env.E2E_DB_PORT || 5434);
  socket = new PGLiteSocketServer({ db: database, host: "127.0.0.1", port: dbPort, maxConnections: 10 });
  await socket.start();
  env.DATABASE_URL = `postgresql://postgres:postgres@127.0.0.1:${dbPort}/postgres`;
}

function copyStatic(source, target) {
  mkdirSync(target, { recursive: true });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const from = join(source, entry.name);
    const to = join(target, entry.name);
    if (entry.isDirectory()) copyStatic(from, to);
    else if (entry.isFile()) writeFileSync(to, readFileSync(from));
  }
}
copyStatic(join(dist, "static"), join(standalone, dist, "static"));
if (!mvp && existsSync("public")) cpSync("public", join(standalone, "public"), { recursive: true });
Object.assign(process.env, env);
const documentService = mvp ? undefined : spawn(process.execPath, ["--import", "tsx", "scripts/document-server.ts"], { env, stdio: ["pipe", "inherit", "inherit"], windowsHide: true });
if (!demo && process.env.E2E_RUN_ID) writeFileSync(join(dist, `e2e-${process.env.E2E_RUN_ID}.json`), JSON.stringify({ pid: process.pid, documentPid: documentService?.pid }));
documentService?.once("error", error => { console.error(error); process.exit(1); });
documentService?.once("exit", code => { if (!stopping) { console.error(`Document service stopped: ${code}`); process.exit(1); } });
let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  documentService?.kill();
  // PGlite socket shutdown can wait on an interrupted connection on Windows.
  setTimeout(() => process.exit(code), 2_000).unref();
  await socket?.stop();
  await database?.close();
  process.exit(code);
}
process.once("SIGINT", () => { void stop(); });
process.once("SIGTERM", () => { void stop(); });
// Run the generated standalone entry in this process so test shutdown cannot orphan a database helper.
await import(pathToFileURL(resolve(root, standalone, "server.js")).href);
