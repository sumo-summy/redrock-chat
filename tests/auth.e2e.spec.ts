import { expect, test, type Page } from "@playwright/test";
import { baseURL } from "./support";

async function signUp(page: Page, name: string, email: string) {
  await page.goto(new URL("/workspace", baseURL).href);
  await page.getByRole("button", { name: "还没有账号？创建一个" }).click();
  await page.getByLabel("昵称").fill(name);
  await page.getByLabel("邮箱").fill(email);
  await page.getByLabel("密码").fill("CodexTest!123");
  await page.getByRole("button", { name: /创建账号/ }).click();
  await expect(page.getByRole("button", { name: "联系人", exact: true })).toBeVisible();
}

test("未登录用户看到认证页面并可切换注册模式", async ({ page }) => {
  await page.goto("/workspace");
  await expect(page.getByRole("heading", { name: "很高兴再见到你" })).toBeVisible();
  await expect(page.getByLabel("邮箱")).toBeVisible();
  await page.getByRole("button", { name: "还没有账号？创建一个" }).click();
  await expect(page.getByRole("heading", { name: "创建你的账号" })).toBeVisible();
  await expect(page.getByLabel("昵称")).toBeVisible();
});

test("两个账号可以添加好友并完成私聊", async ({ browser }) => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const alice = { name: `小林${suffix.slice(-4)}`, email: `alice-${suffix}@example.test` };
  const bob = { name: `小周${suffix.slice(-4)}`, email: `bob-${suffix}@example.test` };
  const aliceContext = await browser.newContext({ extraHTTPHeaders: { "X-Forwarded-For": "192.0.2.203" } });
  const bobContext = await browser.newContext({ extraHTTPHeaders: { "X-Forwarded-For": "192.0.2.204" } });
  const alicePage = await aliceContext.newPage();
  const bobPage = await bobContext.newPage();

  try {
    await signUp(alicePage, alice.name, alice.email);
    await signUp(bobPage, bob.name, bob.email);

    await alicePage.getByRole("button", { name: "联系人", exact: true }).click();
    await alicePage.getByLabel("搜索用户").fill(bob.email);
    await alicePage.getByRole("button", { name: "搜索" }).click();
    const searchResult = alicePage.locator(".list-row").filter({ hasText: bob.name });
    await expect(searchResult).toBeVisible();
    await searchResult.getByRole("button", { name: "添加好友" }).click();

    await bobPage.getByRole("button", { name: "联系人", exact: true }).click();
    const requestRow = bobPage.locator(".list-row").filter({ hasText: alice.name });
    await expect(requestRow).toBeVisible({ timeout: 10_000 });
    await requestRow.getByRole("button", { name: "接受" }).click();

    const contactRow = alicePage.locator(".list-row").filter({ hasText: bob.name });
    await expect(contactRow.getByText("已添加")).toBeVisible({ timeout: 10_000 });
    await contactRow.getByRole("button", { name: "发消息" }).click();
    await alicePage.getByLabel("消息内容").fill("刷新后仍保留的草稿");
    await expect(alicePage.locator("button.conversation").filter({ hasText: bob.name })).toContainText("[草稿] 刷新后仍保留的草稿");
    await alicePage.reload();
    await expect(alicePage.getByLabel("消息内容")).toHaveValue("刷新后仍保留的草稿", { timeout: 10_000 });
    await alicePage.getByLabel("消息内容").fill("这是一条端到端测试消息");
    await alicePage.getByRole("button", { name: /发送/ }).click();
    await expect(alicePage.getByRole("log")).toContainText("这是一条端到端测试消息");
    await expect(alicePage.getByLabel("消息内容")).toBeFocused();

    await bobPage.getByRole("button", { name: "聊天", exact: true }).click();
    const conversation = bobPage.locator("button.conversation").filter({ hasText: alice.name });
    await expect(conversation).toBeVisible({ timeout: 10_000 });
    await conversation.click();
    await expect(bobPage.getByRole("log")).toContainText("这是一条端到端测试消息", { timeout: 10_000 });

    await alicePage.getByLabel("消息内容").fill("正在整理附件");
    await expect(bobPage.getByText(`${alice.name} 正在输入…`)).toBeVisible({ timeout: 5_000 });
    await alicePage.getByLabel("消息内容").fill("附件测试");
    await alicePage.locator(".attach-button input").setInputFiles({ name: "说明.txt", mimeType: "text/plain", buffer: Buffer.from("一起聊附件测试") });
    await alicePage.getByRole("button", { name: /发送/ }).click();
    await expect(alicePage.getByRole("log").getByRole("link", { name: /说明.txt/ })).toBeVisible({ timeout: 10_000 });
    await expect(bobPage.getByRole("log").getByRole("link", { name: /说明.txt/ })).toBeVisible({ timeout: 10_000 });

    await alicePage.getByRole("log").getByRole("button", { name: "用 👍 回应" }).last().click();
    await expect(bobPage.getByRole("log").getByRole("button", { name: "👍 回应", exact: true })).toContainText("1", { timeout: 10_000 });

    await alicePage.getByRole("article").filter({ hasText: "这是一条端到端测试消息" }).getByRole("button", { name: "转发" }).click();
    const forwardResponse = alicePage.waitForResponse(response=>response.url().endsWith("/forward")&&response.request().method()==="POST");
    await alicePage.locator(".forward-modal").getByRole("button", { name: new RegExp(bob.name) }).click();
    const forwarded = await forwardResponse;
    expect(forwarded.status(), await forwarded.text()).toBe(201);
    await expect(alicePage.locator(".forward-modal")).toBeHidden();
    await expect(bobPage.getByRole("log")).toContainText(`转发自 ${alice.name}`, { timeout: 10_000 });

    await bobPage.getByRole("button", { name: "会话菜单" }).click();
    await bobPage.getByRole("button", { name: "归档会话" }).click();
    await expect(bobPage.locator("button.conversation").filter({ hasText: alice.name })).toHaveCount(0);
    await bobPage.getByRole("button", { name: "已归档", exact: true }).click();
    await expect(conversation).toBeVisible();
    await conversation.click();
    await bobPage.getByRole("button", { name: "会话菜单" }).click();
    await bobPage.getByRole("button", { name: "取消归档", exact: true }).click();
    await bobPage.getByRole("button", { name: "全部消息", exact: true }).click();
    await expect(conversation).toBeVisible();
    await conversation.click();
    await bobPage.getByRole("button", { name: "会话菜单" }).click();
    await bobPage.getByRole("button", { name: "归档会话", exact: true }).click();
    await alicePage.getByLabel("消息内容").fill("新消息自动恢复归档会话");
    await alicePage.getByRole("button", { name: /发送/ }).click();
    await expect(bobPage.locator("button.conversation").filter({ hasText: alice.name })).toBeVisible({ timeout: 10_000 });

    await bobPage.getByRole("button", { name: "联系人", exact: true }).click();
    const acceptedContact = bobPage.locator(".list-row").filter({ hasText: alice.name });
    await expect(acceptedContact).toBeVisible();
    bobPage.once("dialog", dialog=>dialog.accept());
    await acceptedContact.getByRole("button", { name: "拉黑" }).click();
    const blockedRow = bobPage.locator(".blocked-row").filter({ hasText: alice.name });
    await expect(blockedRow).toBeVisible({ timeout: 10_000 });
    await alicePage.getByLabel("消息内容").fill("这条消息应被阻止");
    await alicePage.getByRole("button", { name: /发送/ }).click();
    await expect(alicePage.locator(".global-notice")).toContainText("拉黑关系");
    await blockedRow.getByRole("button", { name: "解除拉黑" }).click();
    await expect(blockedRow).toHaveCount(0);
    const restoredContact = bobPage.locator(".list-row").filter({ hasText: alice.name });
    await expect(restoredContact.getByText("已添加")).toBeVisible({ timeout: 10_000 });
    await expect(restoredContact.getByRole("button", { name: "发消息" })).toBeVisible();

  } finally {
    await aliceContext.close();
    await bobContext.close();
  }
});
