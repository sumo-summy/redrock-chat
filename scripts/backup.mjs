import { existsSync, mkdirSync, renameSync } from "node:fs";
import { acquireLock } from "./db-lock.mjs";
import { copyTree } from "./files.mjs";
import { resolve } from "node:path";
import "dotenv/config";

const source = resolve("data/postgres-dev");
if (!existsSync(resolve(source, "PG_VERSION"))) throw new Error("未找到完整的本地数据库目录。");
await acquireLock(resolve("data/postgres-dev.lock"));
const stamp = new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-");
const destination = resolve("backups", `chat-${stamp}`);
const staging = destination + ".partial";
mkdirSync(resolve("backups"), { recursive: true });
mkdirSync(staging);
copyTree(source, resolve(staging, "database"), true);
const uploads = resolve(process.env.CHAT_UPLOAD_DIR || "data/uploads");
if (existsSync(uploads)) copyTree(uploads, resolve(staging, "uploads"), true);
renameSync(staging, destination);
console.log(`本地 PGlite 数据库与附件已备份到 ${destination}。备份前请同时停止 Web 服务，保证二者一致。`);
