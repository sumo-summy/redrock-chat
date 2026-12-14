import { existsSync, readdirSync, mkdirSync } from "node:fs";
import { acquireLock, unlockStale } from "./db-lock.mjs";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import env from "@next/env";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
env.loadEnvConfig(root);
const directory = resolve(root, "data/postgres-dev");
const url = new URL(process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:5433/postgres");
if (!["127.0.0.1", "localhost"].includes(url.hostname) || url.port !== "5433" || url.pathname !== "/postgres") {
  throw new Error("DATABASE_URL 与本地固定数据库不一致。db:local 只启动 127.0.0.1:5433/postgres，请核对配置。");
}
if (!existsSync(resolve(directory, "PG_VERSION"))) {
  if (!process.argv.includes("--create")) throw new Error(`原数据库不存在：${directory}。已停止，避免创建空库。请恢复备份；仅首次使用才运行 npm run db:create。`);
  if (existsSync(directory) && readdirSync(directory).length) throw new Error("数据库目录非空但缺少 PG_VERSION，请先检查损坏文件，禁止直接初始化。");
}
console.log(`固定数据库目录：${directory}`);
const lock = resolve(root, "data/postgres-dev.lock");
if (process.argv.includes("--unlock")) {
  console.log(await unlockStale(lock) ? "已清理失效的本地启动锁。" : "没有需要清理的启动锁。");
} else if (process.argv.includes("--verify") || process.argv.includes("--app")) {
  await acquireLock(lock);
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite(directory);
  try {
    const tables = ["User", "Session", "Account", "Conversation", "Member", "Message", "Attachment", "AiChat", "AiTurn"];
    if (!process.env.DOCUMENT_DATABASE_URL) tables.push("CollabDocument", "DocumentUpdate", "DocumentVersion", "DocumentComment", "DocumentPresence");
    const { rows } = await db.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'");
    const missing = tables.filter(name => !rows.some(row => row.table_name === name));
    if (missing.length) throw new Error("缺少数据表 " + missing.join("、") + "，请先备份并检查迁移记录。");
    console.log(`数据库连接正常，已核对 ${tables.length} 张主要数据表。`);
    if (process.argv.includes("--app")) {
      const { runLocal } = await import("./local-app.mjs");
      await runLocal(root, db, process.argv.includes("--smoke"));
    }
  } finally { await db.close(); }
} else if (!process.argv.includes("--check")) {
  mkdirSync(dirname(lock), { recursive: true });
  await acquireLock(lock);
  const cli = resolve(dirname(createRequire(import.meta.url).resolve("@electric-sql/pglite-socket")), "scripts/server.js");
  process.chdir(root);
  process.argv = [process.execPath, cli, `--db=${directory}`, "--port=5433", "--host=127.0.0.1", "--max-connections=10"];
  await import(pathToFileURL(cli).href);
}
