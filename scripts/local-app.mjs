import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { copyTree } from "./files.mjs";
import { portOpen } from "./db-lock.mjs";
import { localOllama, checkLocalModel } from "./local-ollama.mjs";

async function ready(url, stopped) {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline && !stopped.aborted) {
    try {
      const response = await fetch(url, { signal: AbortSignal.any([stopped, AbortSignal.timeout(8000)]), redirect: "error" });
      await response.body?.cancel();
      if (response.ok) return;
      throw new Error(`HTTP ${response.status}`);
    } catch (error) {
      if (error.name !== "TimeoutError" && error.cause?.code !== "ECONNREFUSED") throw error;
    }
    await delay(250);
  }
  throw new Error(`本地服务未就绪，请检查 ${url}`);
}

// Use the production build with the existing local database. Never run migrations here.
export async function runLocal(root, db, smoke) {
  const host = "127.0.0.1";
  const auth = new URL(process.env.BETTER_AUTH_URL || "http://127.0.0.1:3000");
  if (auth.protocol !== "http:" || auth.hostname !== host || !auth.port) {
    throw new Error("npm run local 需要 http://127.0.0.1 加端口的 BETTER_AUTH_URL。");
  }
  const docs = process.env.CHAT_TRANSPORT === "openim" || process.env.CHAT_WORKSPACE === "extended";
  const docPort = Number(process.env.DOCUMENT_PORT || 1234);
  const standalone = resolve(root, ".next/standalone");
  const server = resolve(standalone, "server.js");
  if (!existsSync(server)) throw new Error("请先运行 npm run build。");
  if (await portOpen(host, Number(auth.port)) || (docs && await portOpen(host, docPort))) {
    throw new Error("应用或文档端口已被使用，请先停止重复的服务。");
  }
  copyTree(resolve(root, ".next/static"), resolve(standalone, ".next/static"));
  if (existsSync(resolve(root, "public"))) copyTree(resolve(root, "public"), resolve(standalone, "public"));

  const socket = new PGLiteSocketServer({ db, host, port: 5433, maxConnections: 10 });
  const children = [];
  const shutdown = new AbortController();
  let failure;
  const stop = () => shutdown.abort();
  function launch(name, args, variables, program = process.execPath) {
    const child = spawn(program, args, {
      cwd: root, windowsHide: true, stdio: ["pipe", "inherit", "inherit"],
      env: { ...process.env, ...variables },
    });
    children.push({ child, name });
    const failed = () => {
      if (shutdown.signal.aborted) return;
      failure = new Error(`${name}服务意外退出`);
      stop();
    };
    child.once("error", failed);
    child.once("exit", failed);
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    await socket.start();
    const ollama = await localOllama();
    if (ollama) {
      launch("Ollama", ["serve"], ollama.env, ollama.program);
      await ready(ollama.url, shutdown.signal);
      await checkLocalModel();
    }
    if (docs) launch("文档", ["--import", "tsx", "scripts/document-server.ts"], {
      DOCUMENT_HOST: host, DOCUMENT_PORT: String(docPort), DOCUMENT_MANAGED: "1",
    });
    launch("Web", [server], {
      HOSTNAME: host, PORT: auth.port, NODE_ENV: "production",
      CHAT_UPLOAD_DIR: resolve(root, process.env.CHAT_UPLOAD_DIR || "data/uploads"),
    });
    await ready(auth.origin, shutdown.signal);
    if (docs) await ready(`http://${host}:${docPort}`, shutdown.signal);
    await ready(auth.origin + "/workspace", shutdown.signal);
    await ready(auth.origin + "/api/auth/get-session", shutdown.signal);
    console.log(`RedRockChat 已就绪　${auth.origin}　按 Ctrl+C 停止。`);
    if (!smoke && !shutdown.signal.aborted) {
      await new Promise(resolve => shutdown.signal.addEventListener("abort", resolve, { once: true }));
    }
    if (failure) throw failure;
  } finally {
    stop();
    await Promise.all(children.map(async ({ child, name }) => {
      if (child.exitCode !== null || child.signalCode !== null || !child.pid) return;
      const exited = new Promise(resolve => child.once("exit", resolve));
      child.stdin.end();
      if (name !== "文档") child.kill();
      const timer = setTimeout(() => child.kill(), 4000);
      await exited;
      clearTimeout(timer);
    }));
    await socket.stop();
    process.removeListener("SIGINT", stop);
    process.removeListener("SIGTERM", stop);
  }
}
