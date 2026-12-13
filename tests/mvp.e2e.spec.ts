import { expect, test } from "@playwright/test";
import { createUser } from "./support";

test("红岩 MVP 从通讯录聊天并在群内分享文档", async ({ browser }) => {
  test.skip(process.env.E2E_MVP !== "1", "使用 MVP 工作区与隔离数据库");
  const alice = await createUser(browser, "redrock-alice");
  const bob = await createUser(browser, "redrock-bob");
  const outsider = await createUser(browser, "redrock-outsider");
  try {
    const a = await alice.context.newPage();
    const b = await bob.context.newPage();
    for (const page of [a, b]) await page.setViewportSize({ width: 1440, height: 900 });
    await Promise.all([a.goto("/workspace"), b.goto("/workspace")]);
    const nav = a.getByRole("navigation", { name: "主导航" });
    await expect(nav.locator(":scope > button")).toHaveText(["聊天", "通讯录", "文档", "我的"]);
    await expect(nav.getByRole("button", { name: "聊天", exact: true })).toHaveAttribute("aria-current", "page");

    await a.getByRole("button", { name: "通讯录", exact: true }).click();
    await a.getByRole("textbox", { name: "搜索用户" }).fill(bob.name);
    await a.getByRole("button", { name: "搜索", exact: true }).click();
    await a.getByRole("button", { name: "添加好友", exact: true }).click();
    await b.getByRole("button", { name: "通讯录", exact: true }).click();
    await b.getByRole("button", { name: "接受", exact: true }).click();

    await a.getByRole("button", { name: "发消息", exact: true }).click();
    await b.getByRole("button", { name: "聊天", exact: true }).click();
    await b.locator("button.conversation").filter({ hasText: alice.name }).click();
    await a.getByLabel("消息内容").fill("私聊确认演示安排");
    await a.getByLabel("消息内容").press("Enter");
    await expect(b.getByRole("log")).toContainText("私聊确认演示安排", { timeout: 8_000 });
    await b.reload();
    await expect(b.getByRole("log")).toContainText("私聊确认演示安排");

    await a.getByRole("button", { name: "创建群聊", exact: true }).click();
    await a.getByLabel("群名称").fill("红岩产品组");
    await a.getByLabel(bob.name, { exact: true }).check();
    await a.locator("form.modal").getByRole("button", { name: "创建群聊", exact: true }).click();
    await b.locator("button.conversation").filter({ hasText: "红岩产品组" }).click();
    await a.getByRole("button", { name: "群文档", exact: true }).click();
    await a.getByRole("button", { name: "新建群文档", exact: true }).click();
    await a.getByLabel("文档标题", { exact: true }).fill("演示议程");
    await a.getByLabel("文档正文").fill("## 周会安排\n\n周五确认验收结果。");
    await a.getByRole("button", { name: "创建并分享", exact: true }).click();
    await expect(a.getByRole("heading", { name: "周会安排" })).toBeVisible();
    await a.getByRole("button", { name: "分享到所属群聊" }).click();
    await expect(a.getByRole("status")).toHaveText("文档卡片已发送到所属群聊。");
    const id = new URL(a.url()).searchParams.get("document");
    expect(id).toBeTruthy();
    const denied = await outsider.api.get(`/api/documents/${id}/preview`);
    expect(denied.status()).toBe(403);
    expect(await denied.text()).not.toContain("周会安排");
    expect((await outsider.api.post(`/api/documents/${id}/share`)).status()).toBe(403);
    expect((await (await outsider.api.get("/api/documents")).json()).documents).toEqual([]);

    await expect(b.getByRole("button", { name: "查看文档", exact: true })).toHaveCount(2, { timeout: 8_000 });
    await b.getByRole("button", { name: "查看文档", exact: true }).first().click();
    await expect(b.getByRole("heading", { name: "周会安排" })).toBeVisible();
    const downloadPromise = b.waitForEvent("download");
    await b.getByRole("button", { name: "下载 Markdown" }).click();
    expect((await downloadPromise).suggestedFilename()).toBe("演示议程.md");
    await b.getByRole("button", { name: "返回文档列表" }).click();
    await b.getByRole("textbox", { name: "搜索文档标题" }).fill("议程");
    await expect(b.getByRole("button", { name: "查看 演示议程" })).toBeVisible();

    b.once("dialog", dialog => dialog.accept());
    await b.getByRole("button", { name: "退出登录", exact: true }).click();
    await expect(b.getByRole("button", { name: "登录", exact: true })).toBeVisible();
    expect((await bob.api.get(`/api/documents/${id}/preview`)).status()).toBe(401);
    await b.getByLabel("邮箱", { exact: true }).fill(`${bob.name}@example.test`);
    await b.getByLabel("密码", { exact: true }).fill("Testing!123456");
    await b.getByRole("button", { name: "登录", exact: true }).click();
    await expect(b.getByRole("navigation", { name: "主导航" })).toBeVisible();
  } finally {
    await Promise.all([alice.context.close(), bob.context.close(), outsider.context.close()]);
  }
});
