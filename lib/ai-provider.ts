import { HttpError } from "./http";
import { readSse } from "./ai-stream";

type Prompt = { role: "system" | "user" | "assistant"; content: string };

export function configuredProvider() {
  const dedicated = [process.env.AI_CHAT_API_URL, process.env.AI_CHAT_API_KEY, process.env.AI_CHAT_MODEL];
  const [url, key, model] = dedicated.some(Boolean) ? dedicated
    : [process.env.AI_API_URL, process.env.AI_API_KEY, process.env.AI_MODEL];
  return url && key && model ? { url, key, model } : null;
}

export function aiProvider() {
  const provider = configuredProvider();
  if (!provider) throw new HttpError(503, "AI 服务尚未配置。请配置模型地址、密钥和模型名称后重试。");
  return provider;
}

export async function* streamAnswer(provider: ReturnType<typeof aiProvider>, messages: Prompt[], signal: AbortSignal) {
  const response = await fetch(provider.url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${provider.key}` },
    body: JSON.stringify({ model: provider.model, messages, stream: true }),
    cache: "no-store",
    redirect: "error",
    signal,
  }).catch(() => {
    signal.throwIfAborted();
    throw new Error("模型服务连接失败，请检查模型地址或启动本地模型后重试。");
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    if (response.status === 401 || response.status === 403) throw new Error("模型服务认证失败，请检查服务端密钥。");
    if (response.status === 404) throw new Error("模型或接口不存在，请检查模型名称和地址。");
    throw new Error(response.status === 429 ? "模型请求过多，请稍后重试。" : "模型服务暂时不可用，请重试。");
  }
  let complete = false;
  for await (const data of readSse(response.body)) {
    if (data === "[DONE]") { complete = true; break; }
    const payload = JSON.parse(data) as { error?: unknown; choices?: { delta?: { content?: string }; finish_reason?: string }[] };
    if (payload.error) throw new Error("模型生成失败，请重试。");
    const choice = payload.choices?.[0];
    if (choice?.finish_reason === "length") throw new Error("回复达到模型长度限制，请缩小问题范围。");
    if (choice?.finish_reason === "content_filter") throw new Error("模型未能完成回复，请调整问题后重试。");
    if (choice?.finish_reason) complete = true;
    if (typeof choice?.delta?.content === "string") yield choice.delta.content;
  }
  if (!complete) throw new Error("回复意外中断，可以重试。");
}
