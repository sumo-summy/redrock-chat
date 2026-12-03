import { afterEach, describe, expect, it, vi } from "vitest";
import { canManage, canRecall, conversationInput, messageInput, pairKey, profileInput, reactionEmoji } from "../lib/validation";
import { createConversationSummary, createLocalSummary } from "../lib/ai-summary";

describe("权限与输入边界", () => {
  it("好友 pairKey 与输入顺序无关", () => {
    expect(pairKey("user-b", "user-a")).toBe("user-a:user-b");
  });

  it("仅群主和管理员能管理群组", () => {
    expect(canManage("OWNER")).toBe(true);
    expect(canManage("ADMIN")).toBe(true);
    expect(canManage("MEMBER")).toBe(false);
  });

  it("消息只能由发送者在两分钟内撤回", () => {
    const createdAt = new Date("2026-01-01T00:00:00.000Z");
    expect(canRecall("u1", "u1", createdAt, createdAt.getTime() + 119_999)).toBe(true);
    expect(canRecall("u1", "u2", createdAt, createdAt.getTime() + 1_000)).toBe(false);
    expect(canRecall("u1", "u1", createdAt, createdAt.getTime() + 120_001)).toBe(false);
  });

  it("验证消息、会话和资料长度", () => {
    expect(messageInput.parse({ clientId: crypto.randomUUID(), text: " 你好 " }).text).toBe("你好");
    expect(messageInput.parse({ clientId: crypto.randomUUID(), text: "", attachmentIds: ["file-1"] }).attachmentIds).toEqual(["file-1"]);
    expect(() => messageInput.parse({ clientId: "bad", text: "" })).toThrow();
    expect(() => conversationInput.parse({ name: "群", kind: "DIRECT", userIds: [] })).toThrow();
    expect(() => profileInput.parse({ name: "用户", bio: "a".repeat(161) })).toThrow();
  });

  it("只允许预设的消息回应", () => {
    expect(reactionEmoji.parse("👍")).toBe("👍");
    expect(() => reactionEmoji.parse("🔥")).toThrow();
  });
});

describe("AI 摘要降级", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  const messages = [
    { sender: { name: "小林" }, text: "周五前完成登录页面和权限测试", createdAt: new Date() },
    { sender: { name: "小周" }, text: "我来补充权限测试，周四先提审", createdAt: new Date() },
  ];

  it("本地摘要不依赖外部服务", () => {
    const result = createLocalSummary("项目群", messages);
    expect(result.mode).toBe("local");
    expect(result.messageCount).toBe(2);
    expect(result.participants).toEqual(["小林", "小周"]);
    expect(result.highlights).toHaveLength(2);
  });

  it("未配置模型时自动使用本地摘要并明确提示", async () => {
    vi.stubEnv("AI_API_URL", ""); vi.stubEnv("AI_API_KEY", ""); vi.stubEnv("AI_MODEL", "");
    const result = await createConversationSummary("项目群", messages);
    expect(result.mode).toBe("local");
    expect(result.notice).toContain("未配置外部模型");
  });

  it.each(["network", "format"])("外部模型 %s 失败时返回有明确标记的本地摘要", async mode => {
    vi.stubEnv("AI_API_URL", "https://provider.invalid");
    vi.stubEnv("AI_API_KEY", "test"); vi.stubEnv("AI_MODEL", "test");
    vi.stubGlobal("fetch", mode === "network" ? vi.fn().mockRejectedValue(new Error("timeout")) : vi.fn().mockResolvedValue(Response.json({ choices: [{ message: { content: "{}" } }] })));
    const result = await createConversationSummary("项目群", messages);
    expect(result.mode).toBe("local");
    expect(result.notice).toContain("本地摘要");
  });
});
