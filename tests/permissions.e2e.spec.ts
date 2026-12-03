import { expect, test } from "@playwright/test";
import { baseURL, createUser, createConversation } from "./support";

test("认证、资源越权和群角色权限", async ({ browser, request }) => {
  const owner = await createUser(browser, "owner");
  const admin = await createUser(browser, "admin");
  const member = await createUser(browser, "member");
  const outsider = await createUser(browser, "outsider");
  try {
    const id = await createConversation(owner, [admin, member]);
    const path = `/api/chat/conversations/${id}`;
    expect((await request.get(`${path}/messages`)).status()).toBe(401);
    expect((await outsider.api.get(`${path}/messages`)).status()).toBe(403);
    expect((await request.post(`${path}/summary`, { headers: { Origin: baseURL } })).status()).toBe(401);
    expect((await outsider.api.post(`${path}/summary`)).status()).toBe(403);
    expect((await outsider.api.post(`${path}/messages`, { data: { clientId: crypto.randomUUID(), text: "越权" } })).status()).toBe(403);
    expect((await member.api.patch(path, { data: { name: "非法改名", announcement: "" } })).status()).toBe(403);
    expect((await owner.api.patch(`${path}/members`, { data: { userId: admin.id, role: "ADMIN" } })).status()).toBe(200);
    expect((await admin.api.patch(path, { data: { name: "管理员改名", announcement: "测试" } })).status()).toBe(200);
    expect((await admin.api.delete(`${path}/members`, { data: { userId: owner.id } })).status()).toBe(403);
    expect((await admin.api.delete(path)).status()).toBe(403);
    expect((await admin.api.delete(`${path}/members`, { data: { userId: member.id } })).status()).toBe(200);
    expect((await member.api.get(`${path}/messages`)).status()).toBe(403);
    expect((await owner.api.delete(path)).status()).toBe(200);
  } finally { await Promise.all([owner, admin, member, outsider].map(user => user.context.close())); }
});

test("消息重试、附件权限、撤回和来源校验", async ({ browser }) => {
  const sender = await createUser(browser, "sender");
  const receiver = await createUser(browser, "receiver");
  const outsider = await createUser(browser, "other");
  try {
    const id = await createConversation(sender, [receiver], "DIRECT");
    const path = `/api/chat/conversations/${id}/messages`;
    const data = { clientId: crypto.randomUUID(), text: "只保存一次" };
    const responses = await Promise.all([sender.api.post(path, { data }), sender.api.post(path, { data })]);
    for (const response of responses) expect(response.ok(), await response.text()).toBe(true);
    const messages = await Promise.all(responses.map(response => response.json()));
    expect(messages[0].id).toBe(messages[1].id);
    expect((await sender.api.post(path, { data: { ...data, text: "冲突内容" } })).status()).toBe(409);
    expect((await sender.api.post(path, { headers: { Origin: "https://untrusted.invalid" }, data })).status()).toBe(403);
    expect((await receiver.api.delete(`/api/chat/messages/${messages[0].id}`)).status()).toBe(403);
    const upload = await sender.api.post("/api/chat/uploads", { multipart: { file: { name: "test.txt", mimeType: "text/plain", buffer: Buffer.from("private attachment") } } });
    expect(upload.status()).toBe(201);
    const file = await upload.json();
    expect((await receiver.api.get(`/api/chat/files/${file.id}`)).status()).toBe(404);
    expect((await outsider.api.post(path, { data: { clientId: crypto.randomUUID(), text: "", attachmentIds: [file.id] } })).status()).toBe(403);
    const attached = { clientId: crypto.randomUUID(), text: "附件消息", attachmentIds: [file.id] };
    const sends = await Promise.all([sender.api.post(path, { data: attached }), sender.api.post(path, { data: attached })]);
    for (const send of sends) expect(send.ok(), await send.text()).toBe(true);
    const saved = await sends[0].json();
    expect((await sends[1].json()).id).toBe(saved.id);
    expect((await receiver.api.get(`/api/chat/files/${file.id}`)).status()).toBe(200);
    expect((await outsider.api.get(`/api/chat/files/${file.id}`)).status()).toBe(404);
    const listed = await (await receiver.api.get(path)).json();
    expect(listed.messages).toHaveLength(2);
    const unread = async () => (await (await receiver.api.get("/api/chat/conversations")).json()).find((conversation: { id: string }) => conversation.id === id).unread;
    expect(await unread()).toBe(2);
    expect((await sender.api.delete(`/api/chat/messages/${saved.id}`)).status()).toBe(200);
    const summary = await receiver.api.post(`/api/chat/conversations/${id}/summary`);
    expect(summary.ok(), await summary.text()).toBe(true);
    const summaryBody = await summary.json();
    expect(summaryBody.sources.map((source: { id: string }) => source.id)).toEqual([messages[0].id]);
    expect(await unread()).toBe(1);
    expect((await receiver.api.post(`/api/chat/conversations/${id}/read`, { data: { messageId: saved.id } })).ok()).toBe(true);
    expect(await unread()).toBe(0);
    expect((await receiver.api.get(`/api/chat/files/${file.id}`)).status()).toBe(404);
  } finally { await Promise.all([sender, receiver, outsider].map(user => user.context.close())); }
});
