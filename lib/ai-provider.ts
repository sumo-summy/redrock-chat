import { HttpError } from "./http";
import { readSse } from "./ai-stream";

type Prompt = { role: "user" | "assistant"; content: string };

export function aiProvider() {
  const dedicated = [process.env.AI_CHAT_API_URL, process.env.AI_CHAT_API_KEY, process.env.AI_CHAT_MODEL];
  const [url, key, model] = dedicated.some(Boolean) ? dedicated
    : [process.env.AI_API_URL, process.env.AI_API_KEY, process.env.AI_MODEL];
  if (!url || !key || !model) {
    throw new HttpError(503, "AI 服务尚未配置。请配置模型地址、密钥和模型名称后重试。");
  }
  return { url, key, model };
}

export async function* streamAnswer(provider: ReturnType<typeof aiProvider>, messages: Prompt[], signal: AbortSignal) {
  const response = await fetch(provider.url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${provider.key}` },
    body: JSON.stringify({ model: provider.model, messages, stream: true }),
    cache: "no-store",
    signal,
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error(response.status === 429 ? "模型请求过多，请稍后重试。" : "模型服务暂时不可用，请重试。");
  }
  let complete = false;
  for await (const data of readSse(response.body)) {
    if (data === "[DONE]") { complete = true; break; }
    const payload = JSON.parse(data) as { error?: unknown; choices?: { delta?: { content?: string }; finish_reason?: string }[] };
    if (payload.error) throw new Error("模型生成失败，请重试。");
    const choice = payload.choices?.[0];
    if (choice?.finish_reason) complete = true;
    if (typeof choice?.delta?.content === "string") yield choice.delta.content;
  }
  if (!complete) throw new Error("回复意外中断，可以重试。");
}
