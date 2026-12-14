import { existsSync, readdirSync } from "node:fs";
import nextEnv from "@next/env";
import { lockState, portOpen } from "./db-lock.mjs";

nextEnv.loadEnvConfig(process.cwd());
const env = process.env;
function report(ok, label, detail, optional = false) {
  console.log(`[${ok ? "正常" : optional ? "提示" : "待处理"}] ${label}　${detail}`);
  if (!ok && !optional) process.exitCode = 1;
}
async function checkService(label, value, optional = false) {
  let url;
  try { url = new URL(value); } catch { report(false, label, "请核对服务地址", optional); return; }
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    console.log(`[跳过] ${label}　未连接外部服务`);
    return;
  }
  const port = Number(url.port || (/^(https|wss):$/.test(url.protocol) ? 443 : url.protocol === "postgresql:" ? 5432 : 80));
  try {
    const listening = await portOpen(url.hostname.replace(/[\[\]]/g, ""), port);
    report(listening, label, `本机端口 ${port} ${listening ? "正在监听" : "未启动"}`, optional);
  } catch { report(false, label, "无法确认本机端口状态", optional); }
}
report(Number(process.versions.node.split(".")[0]) >= 24, "Node.js", process.version);
report(existsSync("generated/prisma/client.ts"), "Prisma 客户端", "生成命令为 npm run setup");
report(Boolean(env.BETTER_AUTH_SECRET && env.BETTER_AUTH_SECRET !== "replace-with-random-secret"), "登录配置", "仅检查配置是否存在");
const state = lockState("data/postgres-dev.lock");
report(["free", "active"].includes(state), "本地数据库锁", {
  free: "无锁", active: "存在活动进程", stale: "锁已失效，可运行 npm run db:unlock", unknown: "无法判断，请核对进程",
}[state]);
const native = env.CHAT_TRANSPORT === "openim";
console.log("工作区模式", native ? "OpenIM" : env.CHAT_WORKSPACE === "extended" ? "扩展版" : "演示版");
await checkService("账号数据库", env.DATABASE_URL);
await checkService("应用", env.BETTER_AUTH_URL || "http://127.0.0.1:3000", true);
if (native) {
  report(Boolean(env.OPENIM_SECRET && env.OPENIM_ADMIN_ID), "OpenIM 凭证", "仅检查配置是否存在");
  report(["openIM.wasm", "sql-wasm.wasm", "wasm_exec.js"].every(name => existsSync("public/openim/" + name)), "OpenIM 资源", "生成命令为 npm run setup");
  await checkService("OpenIM API", env.OPENIM_API_URL);
  await checkService("OpenIM WebSocket", env.OPENIM_WS_URL);
}
if (native || env.CHAT_WORKSPACE === "extended") {
  await checkService("协同编辑", env.DOCUMENT_WS_URL || env.NEXT_PUBLIC_DOCUMENT_WS_URL || "ws://127.0.0.1:1234", true);
}
const dedicated = [env.AI_CHAT_API_URL, env.AI_CHAT_API_KEY, env.AI_CHAT_MODEL];
const ai = dedicated.some(Boolean) ? dedicated : [env.AI_API_URL, env.AI_API_KEY, env.AI_MODEL];
if (ai.every(Boolean)) await checkService("AI 模型", ai[0], true);
else report(false, "AI 模型", "请填齐地址、密钥和模型名称", true);
for (const dir of [".next/standalone", ".next-mvp/standalone"]) {
  if (!existsSync(dir)) continue;
  const clean = !readdirSync(dir).some(file => /^\.env(?:\.|$)/i.test(file));
  report(clean, dir, clean ? "未发现环境文件" : "包含环境文件，请重新构建后再发布");
}
