import { expect, test } from "@playwright/test";
import { createServer } from "node:http";
import { createConversation, type TestUser, baseURL } from "./support";

test("红岩 MVP 文档示例截图", async ({ browser }) => {
  test.skip(process.env.CAPTURE_DOCS !== "1" || process.env.E2E_MVP !== "1" || process.env.AI_LOCAL_TEST === "1");
  const users: TestUser[] = [];
  const server = createServer(async (req, res) => {
    let raw = "";
    req.setEncoding("utf8");
    for await (const part of req) raw += part;
    const answer = raw.includes("编号")
      ? "周五 16:00 前提交验收清单，附上回归测试记录和待修复问题列表。[1]"
      : "### 发布前检查\n\n- **功能验收**：确认登录、消息发送和文档分享。\n- **异常处理**：模拟断线，检查重连后是否补齐消息。\n- **交付记录**：整理测试结果，标注待修复问题与负责人。";
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.end("data: " + JSON.stringify({ choices: [{ delta: { content: answer } }] }) + "\n\ndata: [DONE]\n\n");
  });
  await new Promise<void>((ok, fail) => {
    server.once("error", fail);
    server.listen(Number(process.env.AI_HOME_TEST_MODEL_PORT || 18371), "127.0.0.1", ok);
  });
  try {
    for (const name of ["林夏", "江宁", "陈言"]) {
      const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 800 }, extraHTTPHeaders: { Origin: baseURL } });
      const api = context.request;
      const response = await api.post("/api/auth/sign-up/email", { data: {
        name, email: crypto.randomUUID() + "@example.test", password: crypto.randomUUID(),
      } });
      expect(response.ok()).toBe(true);
      users.push({ id: (await response.json()).user.id, name, api, context });
    }
    const [owner, bob, chen] = users;
    const id = await createConversation(owner, [bob, chen]);
    const group = "/api/chat/conversations/" + id;
    expect((await owner.api.patch(group, { data: { name: "产品研发组", announcement: "每周五同步本周进展" } })).ok()).toBe(true);
    async function send(user: TestUser, text: string) {
      expect((await user.api.post(group + "/messages", { data: { clientId: crypto.randomUUID(), text } })).ok()).toBe(true);
    }
    await send(bob, "这周的消息同步和群文档都可以验收了。");
    await send(owner, "好，我来整理验收清单。断线重连也加进回归范围吧。");
    await send(chen, "已补充弱网场景，测试记录放在群文档里。");
    const doc = await owner.api.post("/api/documents", { data: {
      groupId: id, title: "发布验收指南", body: "## 交付时间\n\n每周五 16:00 前提交验收清单，附回归测试记录和待修复问题列表。\n\n## 验收范围\n\n- 登录与权限检查\n- 弱网下消息补齐及重复发送\n- 群文档分享与下载\n\n## 结果记录\n\n在群内同步结论，标明负责人和预计修复时间。",
    } });
    expect(doc.ok()).toBe(true);
    const page = await owner.context.newPage();
    const capture = async (name: string) => {
      await page.mouse.move(1, 1);
      await page.screenshot({ path: "docs/images/" + name + ".png", animations: "disabled", caret: "hide" });
    };
    await page.goto("/");
    await page.getByLabel("输入消息").fill("帮我整理一份团队发布前的检查清单");
    await page.getByRole("button", { name:"发送消息" }).click();
    await expect(page.getByText("交付记录", { exact:false })).toBeVisible();
    await capture("assistant");
    await page.getByRole("button", { name:"知识库问答" }).click();
    await page.getByLabel("知识库问题").fill("验收清单什么时候提交，需要附什么？");
    await page.getByRole("button", { name:"查找答案" }).click();
    await page.locator("dialog summary").click();
    await expect(page.getByText("打开原文", { exact:false })).toBeVisible();
    await capture("knowledge");
    await page.goto("/workspace");
    await page.locator("button.conversation").filter({ hasText:"产品研发组" }).click();
    await page.getByRole("button", { name:"查看文档", exact:true }).waitFor();
    await capture("chat");
    await page.getByRole("button", { name:"查看文档", exact:true }).click();
    await expect(page.getByRole("heading", { name:"交付时间" })).toBeVisible();
    await capture("document");
  } finally {
    server.close();
    await Promise.all(users.map(u => u.context.close()));
  }
});
