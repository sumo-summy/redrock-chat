import { expect, test } from "@playwright/test";
import { createUser, createConversation } from "./support";

test("历史消息在实时刷新后保留，免打扰抑制桌面通知", async ({ browser }) => {
  const alice = await createUser(browser, "history");
  const bob = await createUser(browser, "peer");
  try {
    const id = await createConversation(alice, [bob], "DIRECT");
    const path = `/api/chat/conversations/${id}/messages`;
    for (let index = 0; index < 55; index++) {
      const response = await alice.api.post(path, { data: { clientId: crypto.randomUUID(), text: `历史消息-${index}` } });
      expect(response.ok(), await response.text()).toBe(true);
    }
    await alice.context.addInitScript(() => {
      const notifications: string[] = [];
      Object.assign(window, { testNotifications: notifications });
      class TestNotification {
        static permission = "granted";
        constructor(_title: string, options: { body: string }) { notifications.push(options.body); }
      }
      Object.defineProperty(window, "Notification", { value: TestNotification });
      Object.defineProperty(document, "hidden", { get: () => true });
      localStorage.setItem("chat-notifications", "on");
    });
    const page = await alice.context.newPage();
    await page.goto("/workspace");
    await page.getByRole("button", { name: "聊天", exact: true }).click();
    await page.locator("button.conversation").filter({ hasText: bob.name }).click();
    await expect(page.getByRole("log").getByRole("article")).toHaveCount(50);
    await page.getByRole("button", { name: "加载更早消息" }).click();
    await expect(page.getByRole("log").getByRole("article")).toHaveCount(55);
    await page.getByRole("button", { name: "会话菜单" }).click();
    await page.getByRole("button", { name: "消息免打扰", exact: true }).click();
    await expect(page.getByRole("button", { name: "取消免打扰", exact: true })).toBeVisible();
    expect((await bob.api.post(path, { data: { clientId: crypto.randomUUID(), text: "静音消息" } })).ok()).toBe(true);
    await expect(page.getByRole("log")).toContainText("静音消息");
    await expect(page.getByRole("log").getByRole("article")).toHaveCount(56);
    await expect(page.getByRole("log")).toContainText("历史消息-0");
    expect(await page.evaluate(() => (window as unknown as { testNotifications: string[] }).testNotifications)).toEqual([]);
    await page.getByRole("button", { name: "取消免打扰", exact: true }).click();
    await expect(page.getByRole("button", { name: "消息免打扰", exact: true })).toBeVisible();
    expect((await bob.api.post(path, { data: { clientId: crypto.randomUUID(), text: "正常通知" } })).ok()).toBe(true);
    await expect.poll(() => page.evaluate(() => (window as unknown as { testNotifications: string[] }).testNotifications)).toContain("正常通知");
    const beforeEdit = await (await alice.api.get(`${path}?before=${(await (await alice.api.get(path)).json()).messages[0].id}`)).json();
    const oldest = beforeEdit.messages[0];
    expect((await alice.api.patch(`/api/chat/messages/${oldest.id}`, { data: { text: "旧页编辑同步" } })).ok()).toBe(true);
    await expect(page.getByRole("log")).toContainText("旧页编辑同步");
  } finally { await Promise.all([alice.context.close(), bob.context.close()]); }
});

test("搜索切换丢弃旧响应，SSE 断开仍能同步消息", async ({ browser }) => {
  const alice = await createUser(browser, "search");
  const bob = await createUser(browser, "offline");
  let release = () => {};
  try {
    const id = await createConversation(alice, [bob], "DIRECT");
    const path = `/api/chat/conversations/${id}/messages`;
    for (const text of ["alpha 旧搜索", "beta 新搜索"]) {
      expect((await bob.api.post(path, { data: { clientId: crypto.randomUUID(), text } })).ok()).toBe(true);
    }
    const page = await alice.context.newPage();
    await page.route("**/api/chat/events", route => route.abort());
    const gate = new Promise<void>(resolve => { release = resolve; });
    let finish = () => {};
    const finished = new Promise<void>(resolve => { finish = resolve; });
    await page.route("**/api/chat/conversations/*/messages?*", async route => {
      if (new URL(route.request().url()).searchParams.get("q") !== "alpha") return route.continue();
      const response = await route.fetch();
      await gate;
      try { await route.fulfill({ response }); } catch { /* The obsolete request was aborted. */ }
      finally { finish(); }
    });
    await page.goto("/workspace");
    await page.getByRole("button", { name: "聊天", exact: true }).click();
    await page.locator("button.conversation").filter({ hasText: bob.name }).click();
    await page.getByRole("button", { name: "会话菜单" }).click();
    const search = page.getByLabel("搜索聊天记录");
    const oldRequest = page.waitForRequest(request => new URL(request.url()).searchParams.get("q") === "alpha");
    await search.fill("alpha");
    await oldRequest;
    await search.fill("beta");
    await expect(page.getByRole("log")).toContainText("beta 新搜索");
    release();
    await finished;
    await expect(page.getByRole("log")).not.toContainText("alpha 旧搜索");
    await search.fill("");
    expect((await bob.api.post(path, { data: { clientId: crypto.randomUUID(), text: "断线兜底消息" } })).ok()).toBe(true);
    await expect(page.getByRole("log")).toContainText("断线兜底消息", { timeout: 10_000 });
  } finally { release(); await Promise.all([alice.context.close(), bob.context.close()]); }
});
