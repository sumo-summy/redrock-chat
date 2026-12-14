import { existsSync } from "node:fs";
import { join } from "node:path";
import { portOpen } from "./db-lock.mjs";

const origin = "http://127.0.0.1:11435";
export async function checkLocalModel() {
  const response = await fetch(origin + "/api/tags", { signal: AbortSignal.timeout(10_000), redirect: "error" });
  if (!response.ok) throw new Error("本机 Ollama 模型列表不可用。");
  const { models } = await response.json();
  if (!Array.isArray(models)) throw new Error("11435 端口已有其他服务。");
  const model = process.env.AI_CHAT_API_URL === origin + "/v1/chat/completions"
    ? process.env.AI_CHAT_MODEL : process.env.AI_MODEL;
  if (models.some(item => item.name === model || item.name === model + ":latest")) {
    console.log("本机 Ollama 已就绪，已找到配置的模型。");
  } else console.warn("本机 Ollama 中未找到所选模型，请核对 ollama list。");
}

// Opt in per project. Leave the user's default Ollama instance on 11434 alone.
export async function localOllama() {
  const library = process.env.CHAT_OLLAMA_LIBRARY;
  if (!library) return null;
  const host = "127.0.0.1";
  const port = 11435;
  if (![process.env.AI_API_URL, process.env.AI_CHAT_API_URL].includes(origin + "/v1/chat/completions")) {
    throw new Error("独立 Ollama 需要本机 11435 端口的模型地址，请检查 .env.local。");
  }
  if (await portOpen(host, port)) {
    await checkLocalModel();
    console.log("使用正在运行的本机 Ollama 服务。");
    return null;
  }
  const installed = join(process.env.LOCALAPPDATA || "", "Programs", "Ollama", "ollama.exe");
  return {
    program: process.platform === "win32" && existsSync(installed) ? installed : "ollama",
    url: origin + "/api/version",
    env: {
      OLLAMA_HOST: `${host}:${port}`, OLLAMA_LLM_LIBRARY: library,
      OLLAMA_CONTEXT_LENGTH: "2048", OLLAMA_NO_CLOUD: "1",
    },
  };
}
