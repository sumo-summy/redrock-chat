import { expect, test } from "@playwright/test";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";
import WebSocket from "ws";
import { baseURL, createConversation, createUser, type TestUser } from "./support";

const wsURL = `ws://127.0.0.1:${process.env.E2E_DOCUMENT_PORT || 1235}`;
async function rejectedSocket(id: string, user?: TestUser) {
  const cookies = user ? await user.context.cookies() : [];
  return new Promise<number>((resolve, reject) => {
    const ws = new WebSocket(`${wsURL}/${id}`, { headers: { Origin: baseURL, Cookie: cookies.map(c => `${c.name}=${c.value}`).join("; ") } });
    const timer = setTimeout(() => { ws.terminate(); reject(new Error("连接未及时拒绝")); }, 5000);
    ws.on("error", () => {});
    ws.once("unexpected-response", (_request, response) => { clearTimeout(timer); response.resume(); ws.terminate(); resolve(response.statusCode || 0); });
    ws.once("open", () => { clearTimeout(timer); ws.close(); reject(new Error("未授权连接被接受")); });
  });
}
async function client(user: TestUser, id: string) {
  const cookies = await user.context.cookies();
  class AuthSocket extends WebSocket { constructor(url: string) { super(url, { headers: { Origin: baseURL, Cookie: cookies.map(c => `${c.name}=${c.value}`).join("; ") } }); } }
  const doc = new Y.Doc();
  const provider = new WebsocketProvider(wsURL, id, doc, { WebSocketPolyfill: AuthSocket as unknown as typeof globalThis.WebSocket, disableBc: true, maxBackoffTime: 1000 });
  await expect.poll(() => provider.synced).toBe(true);
  return { doc, provider, text: doc.getText("markdown"), destroy() { provider.destroy(); doc.destroy(); } };
}

test("多人同步、离线合并、持久化、版本回滚、评论和权限", async ({ browser }) => {
  test.skip(process.env.OPENIM_NATIVE_TEST === "1", "本用例验证本地群权限；原生 OpenIM 由独立用例验证");
  const owner = await createUser(browser, "doc-owner"), member = await createUser(browser, "doc-member"), outsider = await createUser(browser, "doc-outsider");
  const groupId = await createConversation(owner, [member]);
  const response = await owner.api.post("/api/documents", { data: { groupId, title: "协作验收" } });
  expect(response.status(), await response.text()).toBe(201);
  const { document } = await response.json();
  const path = `/api/documents/${document.id}`;
  let a: Awaited<ReturnType<typeof client>> | undefined, b: Awaited<ReturnType<typeof client>> | undefined;
  try {
    expect((await outsider.api.get(path)).status()).toBe(403);
    expect(await rejectedSocket(document.id)).toBe(403);
    expect(await rejectedSocket(document.id, outsider)).toBe(403);
    expect((await member.api.patch(path, { data: { title: "非法修改" } })).status()).toBe(403);
    a = await client(owner, document.id); b = await client(member, document.id);
    a.text.insert(a.text.length, "\n在线协作内容");
    await expect.poll(() => b!.text.toString()).toContain("在线协作内容");
    b.provider.disconnect(); b.text.insert(b.text.length, "\n离线草稿"); a.text.insert(a.text.length, "\n另一位成员的新内容"); b.provider.connect();
    await expect.poll(() => a!.text.toString()).toContain("离线草稿");
    await expect.poll(() => b!.text.toString()).toBe(a!.text.toString());
    const snapshot = await owner.api.post(`${path}/snapshot`); expect(snapshot.ok()).toBe(true);
    const saved = await snapshot.json();
    a.text.insert(a.text.length, "\n回滚前的追加"); await expect.poll(() => b!.text.toString()).toContain("回滚前的追加");
    expect((await member.api.post(`${path}/restore`, { data: { versionId: saved.id } })).status()).toBe(403);
    expect((await owner.api.post(`${path}/restore`, { data: { versionId: saved.id } })).ok()).toBe(true);
    await expect.poll(() => a!.text.toString()).toBe(saved.content);
    await expect.poll(() => b!.text.toString()).toBe(saved.content);
    const comment = await member.api.post(`${path}/comments`, { data: { text: `@${owner.name} 请确认`, mentions: [owner.id], quote: "", anchor: { start: "", end: "" } } });
    expect(comment.status()).toBe(201); const { comment: posted } = await comment.json();
    expect((await outsider.api.post(`${path}/comments`, { data: { text: "越权", anchor: { start: "", end: "" } } })).status()).toBe(403);
    expect((await member.api.patch(`${path}/comments/${posted.id}`, { data: { resolved: true } })).ok()).toBe(true);
    expect((await owner.api.get("/api/documents?q=离线草稿")).ok()).toBe(true);
    const search = await (await owner.api.get("/api/documents?q=离线草稿")).json(); expect(search.documents.map((d: { id: string }) => d.id)).toContain(document.id);
    const versions = await (await owner.api.get(`${path}/versions`)).json(); expect(versions.versions.some((v: { reason: string }) => v.reason === "before-restore")).toBe(true);
    a.destroy(); b.destroy(); a = undefined; b = undefined;
    a = await client(owner, document.id); expect(a.text.toString()).toBe(saved.content);
    expect((await member.api.delete(path)).status()).toBe(403);
    b = await client(member, document.id);
    expect((await owner.api.delete(`/api/chat/conversations/${groupId}/members`, { data: { userId: member.id } })).ok()).toBe(true);
    await expect.poll(() => b!.provider.wsconnected).toBe(false);
    expect((await member.api.get(path)).status()).toBe(403);
    expect((await owner.api.delete(path)).ok()).toBe(true);
    expect((await (await owner.api.get(path)).json()).deleted).toBe(true);
    await expect.poll(() => a!.provider.wsconnected).toBe(false);
  } finally { a?.destroy(); b?.destroy(); await owner.context.close(); await member.context.close(); await outsider.context.close(); }
});

test("默认文档工作区可新建、编辑、预览、评论，移动端只读", async ({ browser }, testInfo) => {
  test.skip(process.env.OPENIM_NATIVE_TEST === "1", "本地工作区用例");
  const owner = await createUser(browser, "doc-workspace"), peer = await createUser(browser, "doc-peer");
  await createConversation(owner, [peer]);
  const page = await owner.context.newPage(); await page.setViewportSize({ width: 1600, height: 1000 });
  try {
    await page.goto(new URL("/workspace", baseURL).href); await expect(page.getByRole("heading", { name: "协作文档", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "新建文档", exact: true }).click(); await page.getByLabel("文档标题", { exact: true }).fill("产品共创记录");
    await page.getByRole("button", { name: "创建文档", exact: true }).click();
    const editor = page.getByRole("textbox", { name: "Markdown 源码" }); await expect(editor).toBeVisible();
    await expect(page.getByText("已连接 · 本地自动保存", { exact: true })).toBeVisible();
    await editor.click(); await page.keyboard.press("Control+End"); await page.keyboard.insertText("\n## 本周决定\n\n- 共同完善文档\n");
    await expect(page.locator(".markdown-body").getByRole("heading", { name: "本周决定" })).toBeVisible();
    await page.getByLabel("评论内容").fill("已经确认，下周继续。"); await page.getByRole("button", { name: "发布评论", exact: true }).click();
    await expect(page.locator(".document-comment").getByText("已经确认，下周继续。")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("document-desktop.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 }); await page.reload();
    await expect(page.locator(".markdown-body").getByRole("heading", { name: "本周决定" })).toBeVisible();
    await expect(editor).toBeHidden();
    await page.screenshot({ path: testInfo.outputPath("document-mobile.png"), fullPage: true });
  } finally { await owner.context.close(); await peer.context.close(); }
});

test("原生 OpenIM 群权限、文档卡片与协同编辑联动", async ({ browser }) => {
  test.skip(process.env.OPENIM_NATIVE_TEST !== "1", "需要真实 OpenIM 服务");
  test.setTimeout(120000);
  const owner = await createUser(browser, "native-doc-owner"), peer = await createUser(browser, "native-doc-peer");
  const a = await owner.context.newPage(), b = await peer.context.newPage();
  try {
    for (const page of [a, b]) { await page.goto(new URL("/workspace", baseURL).href); await expect(page.getByText("OpenIM 已连接", { exact: true })).toBeVisible({ timeout: 30000 }); }
    await a.getByRole("button", { name: "联系人", exact: true }).click();
    await a.getByLabel("搜索用户").fill(peer.name); await a.getByRole("button", { name: "搜索", exact: true }).click();
    await a.getByRole("button", { name: "添加好友", exact: true }).click();
    await b.getByRole("button", { name: /^联系人/ }).click(); await b.getByRole("button", { name: "接受", exact: true }).click();
    await a.getByRole("button", { name: "群组", exact: true }).click();
    await a.getByRole("button", { name: "创建群聊", exact: true }).click();
    const groupName = `协作联动${crypto.randomUUID().slice(0, 8)}`;
    await a.getByLabel("群名称").fill(groupName); await a.getByLabel(peer.name, { exact: true }).check();
    await a.getByRole("button", { name: "创建", exact: true }).click();
    await expect(a.getByRole("heading", { name: groupName, exact: true })).toBeVisible();
    await a.getByRole("button", { name: "在线文档", exact: true }).click();
    await a.getByLabel("文档标题", { exact: true }).fill("OpenIM 协作验收");
    await a.getByRole("button", { name: "创建文档", exact: true }).click();
    const editor = a.getByRole("textbox", { name: "Markdown 源码" }); await expect(editor).toBeVisible();
    await expect(a.getByText("已连接 · 本地自动保存", { exact: true })).toBeVisible();
    const id = new URL(a.url()).searchParams.get("document")!;
    expect((await peer.api.patch(`/api/documents/${id}`, { data: { title: "越权" } })).status()).toBe(403);
    await b.getByRole("button", { name: "群组", exact: true }).click();
    await b.locator("article").filter({ hasText: groupName }).getByRole("button", { name: "进入群聊" }).click();
    const card = b.locator(".document-message-card").filter({ hasText: "OpenIM 协作验收" }); await expect(card).toBeVisible({ timeout: 15000 });
    await card.getByRole("button", { name: "立即编辑", exact: true }).click();
    await expect(b.getByText("已连接 · 本地自动保存", { exact: true })).toBeVisible();
    await editor.click(); await a.keyboard.press("Control+End"); await a.keyboard.insertText("\n真正的 OpenIM 群协作\n");
    await expect(b.locator(".markdown-body")).toContainText("真正的 OpenIM 群协作");
    const commentResponse = await owner.api.post(`/api/documents/${id}/comments`, { data: { text: `@${peer.name} 请确认`, mentions: [peer.id], quote: "", anchor: { start: "", end: "" } } });
    expect(commentResponse.status()).toBe(201); const { comment, warning } = await commentResponse.json(); expect(warning).toBeUndefined();
    await b.getByRole("button", { name: "聊天", exact: true }).click();
    const notice = b.locator(".document-message-card").filter({ hasText: "文档评论提及" }); await expect(notice).toBeVisible({ timeout: 15000 });
    await notice.getByRole("button", { name: "查看评论", exact: true }).click();
    await expect(b.locator(`#comment-${comment.id}`)).toHaveClass(/focused/);
    expect((await owner.api.delete(`/api/documents/${id}`)).ok()).toBe(true);
    await expect(b.getByRole("heading", { name: "文档已删除", exact: true })).toBeVisible({ timeout: 10000 });
    await a.getByRole("button", { name: "聊天", exact: true }).click(); await a.getByRole("button", { name: "会话详情", exact: true }).click();
    a.once("dialog", d => d.accept()); await a.getByRole("button", { name: "解散群聊", exact: true }).click();
  } finally { await owner.context.close(); await peer.context.close(); }
});
