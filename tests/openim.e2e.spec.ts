import { expect, test } from "@playwright/test";
import { createConversation, createUser } from "./support";

test("OpenIM SDK 双客户端收发（禁用 SSE 与周期消息轮询）", async ({ browser }) => {
  test.skip(process.env.OPENIM_LIVE_TEST !== "1", "需要本机 OpenIM 服务");
  const a = await createUser(browser, "openimA");
  const b = await createUser(browser, "openimB");
  try {
    const conversationId = await createConversation(a, [b]);
    const pages = await Promise.all([a, b].map(async user => {
      const page = await user.context.newPage();
      await page.route("**/api/chat/events", route => route.abort());
      // Disable recurring HTTP reconciliation; SDK-triggered fetches remain enabled.
      await page.addInitScript(() => {
        const original = window.setTimeout.bind(window);
        window.setTimeout = ((handler: TimerHandler, delay?: number, ...args: unknown[]) =>
          original(handler, delay === 2000 || delay === 3000 || delay === 15000 ? 600_000 : delay, ...args)) as typeof window.setTimeout;
      });
      await page.goto("/workspace");
      await page.getByRole("button", { name: "OpenIM", exact: true }).click();
      await expect(page.getByText("OpenIM 已连接", { exact: true })).toBeVisible({ timeout: 30_000 });
      await page.getByRole("button", { name: "聊天", exact: true }).click();
      await page.getByText("回归测试群", { exact: true }).first().click();
      return page;
    }));
    for (const [index, sender] of [a, b].entries()) {
      const text = `OpenIM 实际投递 ${crypto.randomUUID()}`;
      const response = await sender.api.post(`/api/chat/conversations/${conversationId}/messages`, { data: { text, clientId: crypto.randomUUID() } });
      expect(response.ok(), await response.text()).toBe(true);
      await expect(pages[1 - index].getByRole("log", { name: "聊天记录" }).getByText(text, { exact: true })).toBeVisible({ timeout: 10_000 });
    }
  } finally { await a.context.close(); await b.context.close(); }
});
