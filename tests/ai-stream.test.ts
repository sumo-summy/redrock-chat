import { afterEach, expect, it, vi } from "vitest";
import { readSse } from "../lib/ai-stream";
import { aiProvider, streamAnswer } from "../lib/ai-provider";

vi.mock("../lib/http", () => ({ HttpError: class extends Error {
  constructor(public status: number, message: string) { super(message); }
} }));

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

async function collect(source: AsyncIterable<string>) {
  const parts = [];
  for await (const part of source) parts.push(part);
  return parts;
}

it("正确解码跨块中文、注释、多行数据及缺少末尾空行的完成标记", async () => {
  const bytes = new TextEncoder().encode(": ping\r\n\r\ndata: 你好\r\ndata: 世界\r\n\r\ndata: [DONE]");
  const stream = new ReadableStream<Uint8Array>({ start(controller) {
    for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
    controller.close();
  } });
  expect(await collect(readSse(stream))).toEqual(["你好\n世界", "[DONE]"]);
  expect(stream.locked).toBe(false);
});

it("拒绝已在单个分块内结束的超大事件", async () => {
  const input = new Response("data: " + "x".repeat(1_000_001) + "\n\n").body!;
  await expect(collect(readSse(input))).rejects.toThrow("事件过大");
});

it("模型专用配置不完整时不混用另一套密钥", () => {
  vi.stubEnv("AI_API_URL", "https://summary.invalid");
  vi.stubEnv("AI_API_KEY", "summary");
  vi.stubEnv("AI_MODEL", "summary");
  vi.stubEnv("AI_CHAT_API_URL", "https://chat.invalid");
  vi.stubEnv("AI_CHAT_API_KEY", "");
  vi.stubEnv("AI_CHAT_MODEL", "");
  expect(aiProvider).toThrow("尚未配置");
  vi.stubEnv("AI_CHAT_API_URL", "");
  expect(aiProvider().model).toBe("summary");
});

const stream = () => collect(streamAnswer({ url: "https://chat.invalid", key: "test", model: "test" }, [], new AbortController().signal));
it.each([[401, "认证失败"], [404, "接口不存在"], [429, "请求过多"], [500, "暂时不可用"]] as const)("模型 HTTP %i 返回可操作的提示", async (status, expected) => {
  vi.stubGlobal("fetch", async () => new Response("private provider detail", { status }));
  await expect(stream()).rejects.toThrow(expected);
});
it("异常断流和长度截断都不当作成功", async () => {
  vi.stubGlobal("fetch", async () => new Response('data: {"choices":[{"delta":{"content":"片段"}}]}\n\n'));
  await expect(stream()).rejects.toThrow("意外中断");
  vi.stubGlobal("fetch", async () => new Response('data: {"choices":[{"finish_reason":"length"}]}\n\ndata: [DONE]'));
  await expect(stream()).rejects.toThrow("长度限制");
});
