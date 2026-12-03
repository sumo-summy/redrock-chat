import { cpSync, existsSync, mkdirSync } from "node:fs";
import { createConnection } from "node:net";
import { resolve } from "node:path";
import "dotenv/config";

const source = resolve("data/postgres-dev");
if (!existsSync(source)) throw new Error("没有找到 data/postgres-dev，请先初始化本地数据库。");

const running = await new Promise(resolveStatus => {
  const socket = createConnection({ host: "127.0.0.1", port: 5433 });
  socket.once("connect", () => { socket.destroy(); resolveStatus(true); });
  socket.once("error", () => resolveStatus(false));
  socket.setTimeout(800, () => { socket.destroy(); resolveStatus(false); });
});

if (running) throw new Error("为避免复制不一致，请先停止 npm run db:local，再执行备份。");
const stamp = new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-");
const destination = resolve("backups", `chat-${stamp}`);
mkdirSync(destination, { recursive: true });
cpSync(source, resolve(destination, "database"), { recursive: true, errorOnExist: true });
const uploads = resolve(process.env.CHAT_UPLOAD_DIR || "data/uploads");
if (existsSync(uploads)) cpSync(uploads, resolve(destination, "uploads"), { recursive: true, errorOnExist: true });
console.log(`本地 PGlite 数据库与附件已备份到 ${destination}。备份前请同时停止 Web 服务，保证二者一致。`);
