import { expect, test } from "@playwright/test";
import { createConversation, createUser } from "./support";

test("会话摘要显示范围、降级及模型待办来源", async ({ browser }) => {
  const owner = await createUser(browser, "summary");
  const peer = await createUser(browser, "peer");
  try {
    const id = await createConversation(owner, [peer]);
    const text = "小林负责登录测试，周五完成";
    const sent = await owner.api.post(`/api/chat/conversations/${id}/messages`, { data: { clientId: crypto.randomUUID(), text } });
    expect(sent.ok()).toBe(true);
    const message = await sent.json();
    const page = await owner.context.newPage();
    await page.goto("/workspace");
    await page.getByRole("button", { name: "聊天", exact: true }).click();
    await page.locator("button.conversation").filter({ hasText: "回归测试群" }).click();
    await page.getByRole("button", { name: "会话菜单", exact: true }).click();
    await page.getByRole("button", { name: "AI 摘要", exact: true }).click();
    const panel = page.getByRole("region", { name: "会话摘要" });
    // A section with an accessible name is a region.
    await expect(panel).toContainText("本地规则摘要");
    await expect(panel).toContainText("最近 1 条文字消息");
    await page.getByRole("button", { name: "关闭摘要" }).click();
    // Exercise the model-result UI without external credentials or paid calls.
    await page.route(`**/api/chat/conversations/${id}/summary`, route => route.fulfill({ json: {
      mode: "provider", headline: "测试安排", overview: "安排登录测试", highlights: [], participants: [owner.name], messageCount: 1, generatedAt: new Date().toISOString(),
      range: { from: message.createdAt, to: message.createdAt, limit: 120, truncated: false }, decisions: [],
      todos: [{ text: "完成登录测试", assignee: null, dueDate: "周五", sourceMessageIds: [message.id] }],
      sources: [{ id: message.id, sender: owner.name, text, createdAt: message.createdAt }],
    } }));
    await page.getByRole("button", { name: "AI 摘要", exact: true }).click();
    await expect(panel).toContainText("负责人：未明确");
    await panel.getByText("查看来源消息（1）").click();
    await expect(panel.locator("blockquote")).toContainText(text);
  } finally { await owner.context.close(); await peer.context.close(); }
});
