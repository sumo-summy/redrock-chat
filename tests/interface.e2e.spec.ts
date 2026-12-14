import { expect, test, type Page } from "@playwright/test";
import { baseURL, createConversation, createUser } from "./support";

async function expectMonochrome(page: Page) {
  const colored = await page.evaluate(() => {
    const properties = ["color", "backgroundColor", "borderTopColor", "borderLeftColor", "outlineColor", "accentColor"] as const;
    const failures: string[] = [];
    for (const element of document.querySelectorAll("body *")) {
      if (!(element instanceof HTMLElement || element instanceof SVGElement) || !element.getClientRects().length) continue;
      const style = getComputedStyle(element);
      for (const property of properties) {
        const value = style[property];
        const channels = value.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
        if (channels && channels[4] !== "0" && (channels[1] !== channels[2] || channels[2] !== channels[3])) {
          failures.push(`${element.tagName}.${element.getAttribute("class") || ""}: ${property}=${value}`);
        }
      }
    }
    return failures;
  });
  expect(colored, "All visible interface colors must be neutral").toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

async function expectMobileNavigation(page: Page) {
  const navigation = page.getByRole("navigation", { name: "主导航" });
  await expect(navigation).toBeVisible();
  const items = [...await navigation.getByRole("button").all(), ...await navigation.getByRole("link").all()];
  for (const item of items) {
    const box = await item.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(40);
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  }
}

test("黑白灰界面覆盖登录、文档、聊天、设置与移动导航", async ({ browser }, testInfo) => {
  test.skip(process.env.OPENIM_NATIVE_TEST === "1", "使用隔离的本地协作数据");
  test.setTimeout(90000);
  const anonymous = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  await anonymous.goto(new URL("/workspace", baseURL).href);
  await expect(anonymous.getByRole("heading", { name: "很高兴再见到你" })).toBeVisible();
  await expectMonochrome(anonymous);
  await anonymous.screenshot({ path: testInfo.outputPath("login-desktop.png"), fullPage: true });
  await anonymous.close();

  const owner = await createUser(browser, "ui-owner"), peer = await createUser(browser, "ui-peer");
  const groupId = await createConversation(owner, [peer]);
  const response = await owner.api.post("/api/documents", { data: { groupId, title: "产品讨论与本周计划" } });
  expect(response.ok()).toBe(true);
  const { document } = await response.json();
  const page = await owner.context.newPage();
  try {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto(`/?document=${document.id}`);
    const editor = page.getByRole("textbox", { name: "Markdown 源码" });
    await expect(editor).toBeVisible();
    await expect(page.getByText("已连接 · 本地自动保存", { exact: true })).toBeVisible();
    await editor.click(); await page.keyboard.press("Control+End");
    await page.keyboard.insertText("\n\n## 本周一起完成\n\n把讨论落在这里。\n每一次修改，都能被看见。\n\n- [x] 明确协作目标\n- [ ] 整理讨论记录\n- [ ] 确认下周安排\n\n> 有问题就选中文字，留下评论。\n\n| 事项 | 状态 |\n| --- | --- |\n| 界面整理 | 进行中 |\n| 文档评审 | 待确认 |\n");
    await expect(page.locator(".markdown-body h2")).toHaveText("本周一起完成");
    await page.getByLabel("评论内容").fill("这里可以补充一下下周的安排，我们一起确认。");
    await page.getByRole("button", { name: "发布评论", exact: true }).click();
    await expect(page.locator(".document-comment")).toBeVisible();
    await expectMonochrome(page);
    await page.screenshot({ path: testInfo.outputPath("document-desktop.png"), fullPage: true });
    await page.getByRole("button", { name: "版本历史", exact: true }).click();
    await expect(page.getByRole("button", { name: "保存版本快照" })).toBeVisible();
    await expectMonochrome(page);
    await page.getByRole("button", { name: "保存版本快照" }).click();
    await page.locator(".document-version-list > button").nth(1).click();
    await expect(page.locator(".document-diff")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("versions-desktop.png"), fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await expect(page.locator(".markdown-body h2")).toHaveText("本周一起完成");
    await expect(editor).toBeHidden();
    await expectMobileNavigation(page);
    await expectMonochrome(page);
    await page.screenshot({ path: testInfo.outputPath("document-mobile.png"), fullPage: true });
    await page.getByRole("button", { name: "返回", exact: true }).click();
    await expect(page.getByRole("button", { name: "新建文档", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "新建文档", exact: true }).click();
    await expect(page.getByLabel("文档标题", { exact: true })).toBeVisible();
    await expectMonochrome(page);
    await page.screenshot({ path: testInfo.outputPath("create-mobile.png"), fullPage: true });
    await page.getByRole("button", { name: "取消", exact: true }).click();

    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.getByRole("button", { name: "设置", exact: true }).click();
    await expect(page.getByLabel("昵称", { exact: true })).toBeEnabled();
    await expectMonochrome(page);
    await page.screenshot({ path: testInfo.outputPath("settings-desktop.png"), fullPage: true });
    await page.getByRole("button", { name: "联系人", exact: true }).click();
    await expect(page.getByRole("heading", { name: "联系人", exact: true })).toBeVisible();
    await expectMonochrome(page);
    await page.screenshot({ path: testInfo.outputPath("contacts-desktop.png"), fullPage: true });
    await page.getByRole("button", { name: "聊天", exact: true }).click();
    await page.locator("button.conversation").filter({ hasText: "回归测试群" }).click();
    await page.getByLabel("消息内容").fill("讨论的内容已经整理进文档，大家可以一起补充。");
    await page.getByRole("button", { name: /发送/ }).click();
    await expect(page.getByRole("log")).toContainText("大家可以一起补充");
    await expectMonochrome(page);
    await page.screenshot({ path: testInfo.outputPath("chat-desktop.png"), fullPage: true });
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await expectMobileNavigation(page);
      await expectMonochrome(page);
    }
    await page.screenshot({ path: testInfo.outputPath("chat-mobile.png"), fullPage: true });
    const navigation = page.getByRole("navigation", { name: "主导航" });
    await expect(navigation.getByRole("button", { name: "退出登录" })).toHaveCount(0);
    await navigation.getByRole("button", { name: "设置", exact: true }).click();
    await expect(page.getByRole("button", { name: "退出登录", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "退出登录", exact: true }).click();
    await expect(page.getByRole("heading", { name: "很高兴再见到你" })).toBeVisible();
  } finally { await owner.context.close(); await peer.context.close(); }
});

test("原生模式导航顺序和灰度布局在桌面与手机一致", async ({ browser }, testInfo) => {
  test.skip(process.env.OPENIM_NATIVE_TEST !== "1", "需要原生模式页面");
  const user = await createUser(browser, "native-interface");
  const page = await user.context.newPage();
  try {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto("/workspace");
    const navigation = page.getByRole("navigation", { name: "主导航" });
    await expect(navigation.locator(":scope > button")).toHaveText(["聊天", "联系人", "群组", "协作文档", "旧记录", "设置"]);
    await navigation.getByRole("button", { name: "群组", exact: true }).click();
    await expect(page.getByRole("heading", { name: "我的群组" })).toBeVisible();
    await expect(navigation.getByRole("button", { name: "群组", exact: true })).toHaveAttribute("aria-current", "page");
    await expectMonochrome(page);
    await page.screenshot({ path: testInfo.outputPath("native-groups-desktop.png"), fullPage: true });
    for (const width of [820, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      if (width < 761) await expectMobileNavigation(page);
      await expectMonochrome(page);
      await navigation.getByRole("button", { name: "设置", exact: true }).click();
      await expect(page.getByRole("heading", { name: "个人设置" })).toBeVisible();
    }
    await page.screenshot({ path: testInfo.outputPath("native-settings-mobile.png"), fullPage: true });
  } finally { await user.context.close(); }
});
