import { expect, test } from "@playwright/test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createUser } from "./support";
import { readFile } from "node:fs/promises";

const modelPort = Number(process.env.AI_HOME_TEST_MODEL_PORT || 18371);
test.skip(process.env.AI_LOCAL_TEST === "1", "真实模型测试单独执行");

test("红岩 MVP 长会话分页、上下文上限和完整导出", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const user = await createUser(browser, "history");
  const lengths: number[] = [];
  const model = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk);
    const { messages } = JSON.parse(Buffer.concat(chunks).toString());
    lengths.push(messages.length);
    response.writeHead(200, { "Content-Type": "text/event-stream" });
    response.end('data: {"choices":[{"delta":{"content":"简短回复"}}]}\n\ndata: [DONE]');
  });
  try {
    await new Promise<void>((resolve, reject) => {
      model.once("error", reject);
      model.listen(modelPort, "127.0.0.1", resolve);
    });
    const id = crypto.randomUUID();
    for (let index = 1; index <= 51; index++) {
      const result = await user.api.post("/api/ai/chats", {
        data: { action: "send", chatId: id, question: `第 ${index} 轮问题` },
      });
      expect(await result.text()).toContain('"status":"COMPLETE"');
    }
    expect(Math.max(...lengths)).toBe(25);
    const history = await user.context.newPage();
    await history.goto(`/?chat=${id}`);
    await expect(history.locator("article")).toHaveCount(50);
    const download = history.getByRole("button", { name: "导出会话" });
    await expect(download).toBeDisabled();
    await history.getByRole("button", { name: "加载更早的消息" }).click();
    await expect(history.locator("article")).toHaveCount(51);
    await expect(history.locator("article").first()).toContainText("第 1 轮问题");
    await expect(download).toBeEnabled();
    const [file] = await Promise.all([history.waitForEvent("download"), download.click()]);
    const markdown = await readFile(await file.path(), "utf8");
    expect(markdown.match(/^## 提问$/gm)).toHaveLength(51);
    expect(markdown).toContain("第 51 轮问题");
    expect((await page.request.get(`/api/ai/chats?id=${id}`)).status()).toBe(401);
  } finally {
    await user.context.close();
    model.closeAllConnections();
    await new Promise<void>(resolve => model.close(() => resolve()));
  }
});

test("红岩 MVP AI 首页流式对话、停止重试、历史恢复和账号隔离", async ({ page, browser, baseURL }, testInfo) => {
  const prompts: string[][] = [];
  const model = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    const body = JSON.parse(Buffer.concat(chunks).toString()) as { messages: { content: string }[] };
    const text = body.messages.map(message => message.content);
    prompts.push(text);
    response.writeHead(200, { "Content-Type": "text/event-stream" });
    const delta = (content: string) => response.write(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`);
    const interrupted = text.at(-1) === "暂停测试" && prompts.filter(p => p.at(-1) === "暂停测试").length === 1;
    delta(interrupted ? "正在输出的片段" : "模型回复：");
    if (!interrupted) {
      const timeout = setTimeout(() => {
        delta(text.at(-1) || "");
        response.end("data: [DONE]\n\n");
      }, 250);
      response.on("close", () => clearTimeout(timeout));
    }
  });
  await new Promise<void>((resolve, reject) => {
    model.once("error", reject);
    model.listen(modelPort, "127.0.0.1", resolve);
  });
  expect((model.address() as AddressInfo).port).toBe(modelPort);
  try {
    const signup = { name: "AI 测试账号", email: `${crypto.randomUUID()}@example.test`, password: "TestPass2026!" };
    const response = await page.request.post("/api/auth/sign-up/email", { headers: { origin: baseURL!, "X-Forwarded-For": "192.0.2.201" }, data: signup });
    expect(response.ok()).toBeTruthy();
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "今天想聊什么？" })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("ai-home.png") });
    await page.getByRole("button", { name: "整理会议记录" }).click();
    await expect(page.getByRole("textbox", { name: "输入消息" })).toHaveValue(/待办事项/);
    expect(prompts).toHaveLength(0);
    async function send(text: string) {
      await page.getByRole("textbox", { name: "输入消息" }).fill(text);
      await page.getByRole("button", { name: "发送消息" }).click();
    }
    await send("测试第一个问题");
    await expect(page.getByText("模型回复：测试第一个问题")).toBeVisible();
    await send("接着问");
    await expect(page.getByText("模型回复：接着问")).toBeVisible();
    expect(prompts.at(-1)).toEqual(["测试第一个问题", "模型回复：测试第一个问题", "接着问"]);
    await send("暂停测试");
    await expect(page.getByText("正在输出的片段")).toBeVisible();
    const running = new URL(page.url()).searchParams.get("chat");
    expect((await page.request.delete(`/api/ai/chats?id=${running}`, { headers: { origin: baseURL! } })).status()).toBe(409);
    await page.getByRole("button", { name: "停止生成" }).click();
    await expect(page.getByText("已停止生成")).toBeVisible();
    const chatId = new URL(page.url()).searchParams.get("chat");
    expect(chatId).toBeTruthy();
    await expect.poll(async () => {
      const saved = await page.request.get(`/api/ai/chats?id=${chatId}`);
      return (await saved.json()).turns.at(-1).status;
    }).toBe("STOPPED");
    await page.getByRole("button", { name: "重试回复" }).click();
    await expect(page.getByText("模型回复：暂停测试")).toBeVisible();
    await page.reload();
    await expect(page.getByText("模型回复：暂停测试")).toBeVisible();
    const input = page.getByRole("textbox", { name: "输入消息" });
    await input.fill("保留这份草稿");
    await page.getByRole("button", { name: "新对话" }).click();
    await expect(input).toHaveValue("");
    await page.getByRole("searchbox").fill("不存在的标题");
    await expect(page.getByText("已加载的会话中没有匹配项。")).toBeVisible();
    await page.getByRole("searchbox").fill("第一个");
    await page.getByRole("button", { name: "测试第一个问题" }).click();
    await expect(input).toHaveValue("保留这份草稿");
    await page.getByRole("button", { name: "重命名会话" }).click();
    await page.getByLabel("会话名称").fill("周会记录");
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.getByRole("button", { name: "周会记录" })).toBeVisible();
    const savedFile = page.waitForEvent("download");
    await page.getByRole("button", { name: "导出会话" }).click();
    expect((await savedFile).suggestedFilename()).toBe("周会记录.md");
    await page.screenshot({ path: testInfo.outputPath("ai-desktop.png") });
    await page.setViewportSize({ width: 320, height: 800 });
    await expect(page.getByRole("button", { name: "删除会话" })).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath("ai-mobile.png") });
    await page.getByRole("button", { name: "打开会话侧栏" }).click();
    await expect(page.getByRole("button", { name: "周会记录" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "打开会话侧栏" })).toBeFocused();
    await page.getByRole("button", { name: "打开会话侧栏" }).click();
    await page.getByRole("link", { name: "团队工作区" }).click();
    await expect(page).toHaveURL(/\/workspace/);
    await expect(page.getByRole("link", { name: "返回 AI 对话" })).toBeVisible();

    const other = await browser.newContext({ baseURL });
    try {
      const signupOther = await other.request.post("/api/auth/sign-up/email", {
        headers: { origin: baseURL!, "X-Forwarded-For": "192.0.2.202" }, data: { ...signup, email: `${crypto.randomUUID()}@example.test` },
      });
      expect(signupOther.ok()).toBeTruthy();
      expect((await other.request.get(`/api/ai/chats?id=${chatId}`)).status()).toBe(404);
      const headers = { origin: baseURL! };
      expect((await other.request.patch("/api/ai/chats", { headers, data: { id: chatId, title: "其他账号" } })).status()).toBe(404);
      expect((await other.request.delete(`/api/ai/chats?id=${chatId}`, { headers })).status()).toBe(404);
      await page.goto(`/?chat=${chatId}`);
      await expect(page.locator("header")).toContainText("周会记录");
      await page.getByRole("button", { name: "删除会话" }).click();
      await page.getByRole("button", { name: "取消", exact: true }).click();
      await expect(page.getByText("模型回复：暂停测试")).toBeVisible();
      await page.getByRole("button", { name: "删除会话" }).click();
      await page.getByRole("button", { name: "确认删除" }).click();
      await expect(page.getByRole("heading", { name: "今天想聊什么？" })).toBeVisible();
      expect((await page.request.get(`/api/ai/chats?id=${chatId}`)).status()).toBe(404);
    } finally {
      await other.close();
    }
  } finally {
    model.closeAllConnections();
    await new Promise<void>(resolve => model.close(() => resolve()));
  }
});
