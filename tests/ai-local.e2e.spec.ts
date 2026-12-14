import { test, expect } from "@playwright/test";
import { createUser } from "./support";

test.skip(process.env.AI_LOCAL_TEST !== "1", "显式启用本机模型后才发送测试问题");

test("本机模型生成回复并在刷新后恢复", async ({ browser }) => {
  test.setTimeout(165_000);
  const user = await createUser(browser, "local-ai");
  try {
    const page = await user.context.newPage();
    await page.goto("/");
    await page.getByRole("textbox", { name: "输入消息" }).fill("请只用一句中文介绍重庆，不要使用标题。");
    await page.getByRole("button", { name: "发送消息" }).click();
    await expect(page.locator("article")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("button", { name: "停止生成" })).toBeHidden({ timeout: 125_000 });
    const id = new URL(page.url()).searchParams.get("chat");
    expect(id).toBeTruthy();
    const response = await user.api.get(`/api/ai/chats?id=${id}`);
    const { turns } = await response.json();
    expect(turns).toHaveLength(1);
    expect(turns[0].status).toBe("COMPLETE");
    expect(turns[0].answer.trim().length).toBeGreaterThan(0);
    const answer = page.locator("article .ai-answer");
    const before = await answer.innerText();
    await page.reload();
    await expect(answer).toHaveText(before, { useInnerText: true });
  } finally { await user.context.close(); }
});
