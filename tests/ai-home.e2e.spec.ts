import { expect, test } from "@playwright/test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

const modelPort = Number(process.env.AI_HOME_TEST_MODEL_PORT);
test.skip(!modelPort, "Run with AI_HOME_TEST_MODEL_PORT and matching AI_CHAT_API_URL.");

test("红岩 MVP AI 首页流式对话、停止重试、历史恢复和账号隔离", async ({ page, browser, baseURL }) => {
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
    const response = await page.request.post("/api/auth/sign-up/email", { headers: { origin: baseURL! }, data: signup });
    expect(response.ok()).toBeTruthy();
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "今天想聊什么？" })).toBeVisible();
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
    if (process.env.AI_HOME_TEST_SCREENSHOTS) await page.screenshot({ path: "../ai-desktop.png" });
    await page.setViewportSize({ width: 390, height: 844 });
    if (process.env.AI_HOME_TEST_SCREENSHOTS) await page.screenshot({ path: "../ai-mobile.png" });
    await page.getByRole("button", { name: "打开会话侧栏" }).click();
    await expect(page.getByRole("button", { name: "测试第一个问题" })).toBeVisible();
    await page.getByRole("link", { name: "团队工作区" }).click();
    await expect(page).toHaveURL(/\/workspace/);
    await expect(page.getByRole("link", { name: "返回 AI 对话" })).toBeVisible();

    const other = await browser.newContext({ baseURL });
    try {
      const signupOther = await other.request.post("/api/auth/sign-up/email", {
        headers: { origin: baseURL! }, data: { ...signup, email: `${crypto.randomUUID()}@example.test` },
      });
      expect(signupOther.ok()).toBeTruthy();
      expect((await other.request.get(`/api/ai/chats?id=${chatId}`)).status()).toBe(404);
    } finally {
      await other.close();
    }
  } finally {
    model.closeAllConnections();
    await new Promise<void>(resolve => model.close(() => resolve()));
  }
});
