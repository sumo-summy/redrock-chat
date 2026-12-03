import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createConversationSummary } from "../lib/ai-summary";

const messages = [{ id: "m1", sender: { name: "小林" }, text: "我负责登录测试，周五完成", createdAt: "2026-10-01T10:00:00Z" }];
const output = { headline: "测试安排", overview: "讨论登录测试。", highlights: ["安排登录测试"], decisions: [], todos: [{ text: "完成登录测试", assignee: "小林", dueDate: "周五", sourceMessageIds: ["m1"] }] };
const response = (value: unknown) => Response.json({ choices: [{ message: { content: JSON.stringify(value) } }] });

describe("结构化会话摘要", () => {
  beforeEach(() => {
    vi.stubEnv("AI_API_URL", "https://provider.invalid/chat/completions");
    vi.stubEnv("AI_API_KEY", "test-key");
    vi.stubEnv("AI_MODEL", "test-model");
    vi.stubEnv("AI_TIMEOUT_MS", "");
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("提取待办并返回真实消息来源与范围", async () => {
    const fetcher = vi.fn().mockResolvedValue(response(output));
    vi.stubGlobal("fetch", fetcher);
    const result = await createConversationSummary("项目群", messages);
    expect(result.mode).toBe("provider");
    expect(result.todos[0].sourceMessageIds).toEqual(["m1"]);
    expect(result.sources[0].text).toBe(messages[0].text);
    expect(result.range.from).toBe("2026-10-01T10:00:00.000Z");
    const request = JSON.parse(fetcher.mock.calls[0][1].body);
    expect(JSON.parse(request.messages[1].content).messages[0].id).toBe("m1");
  });

  it.each(["unknown-source", "missing-fields", "too-long"])("拒绝不可靠输出：%s", async kind => {
    const invalid = kind === "unknown-source" ? { ...output, todos: [{ ...output.todos[0], sourceMessageIds: ["another-conversation"] }] } : kind === "too-long" ? { ...output, overview: "a".repeat(501) } : { headline: "标题", overview: "概述", highlights: [] };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(invalid)));
    const result = await createConversationSummary("项目群", messages);
    expect(result.mode).toBe("local");
    expect(result.todos).toEqual([]);
  });

  it.each([401, 429])("区分服务商错误 %s", async status => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status })));
    const result = await createConversationSummary("项目群", messages);
    expect(result.notice).toContain(status === 401 ? "鉴权失败" : "额度不足");
  });

  it("同会话并发合并，编辑、会话变化和缓存过期均重新生成", async () => {
    const fetcher = vi.fn().mockImplementation(async () => response(output));
    vi.stubGlobal("fetch", fetcher);
    vi.useFakeTimers();
    const scope = crypto.randomUUID();
    await Promise.all([createConversationSummary("群", messages, scope), createConversationSummary("群", messages, scope)]);
    await createConversationSummary("群", messages, scope);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await createConversationSummary("群", [{ ...messages[0], text: "改为周六完成" }], scope);
    await createConversationSummary("群", messages, crypto.randomUUID());
    expect(fetcher).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(300_001);
    await createConversationSummary("群", messages, scope);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it.each([["120000", 120000], ["", 20000], ["invalid", 20000], ["0", 20000], ["120001", 20000]])("模型等待时间配置 %s 使用 %i 毫秒", async (configured, expected) => {
    vi.stubEnv("AI_TIMEOUT_MS", configured);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(output)));
    const timeout = vi.spyOn(AbortSignal, "timeout");
    try {
      await createConversationSummary("群", messages);
      expect(timeout).toHaveBeenCalledWith(expected);
    } finally {
      timeout.mockRestore();
    }
  });

  it("空文字消息不调用模型", async () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    const result = await createConversationSummary("群", [{ ...messages[0], text: " " }]);
    expect(result.messageCount).toBe(0);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
