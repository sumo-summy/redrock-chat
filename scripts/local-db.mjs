import { existsSync, readdirSync, writeFileSync, unlinkSync, mkdirSync } from "node:fs";
import { createConnection } from "node:net";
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
if (!process.argv.includes("--check")) {
  const occupied = await new Promise((done, reject) => {
    const socket = createConnection({ host: "127.0.0.1", port: 5433 });
    socket.once("connect", () => { socket.destroy(); done(true); });
    socket.once("error", error => error.code === "ECONNREFUSED" ? done(false) : reject(error));
    socket.setTimeout(2000, () => { socket.destroy(); reject(new Error("无法确认数据库端口状态，已停止启动")); });
  });
  if (occupied) throw new Error("5433 端口已有服务，已停止重复启动，请使用现有数据库进程。");
  const lock = resolve(root, "data/postgres-dev.lock");
  mkdirSync(dirname(lock), { recursive: true });
  writeFileSync(lock, String(process.pid), { flag: "wx" });
  process.on("exit", () => { try { unlinkSync(lock); } catch { /* Preserve other errors. */ } });
  const cli = resolve(dirname(createRequire(import.meta.url).resolve("@electric-sql/pglite-socket")), "scripts/server.js");
  process.chdir(root);
  process.argv = [process.execPath, cli, `--db=${directory}`, "--port=5433", "--host=127.0.0.1", "--max-connections=10"];
  await import(pathToFileURL(cli).href);
}
