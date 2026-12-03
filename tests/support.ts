import { expect, type APIRequestContext, type Browser, type BrowserContext } from "@playwright/test";

export const baseURL = `http://127.0.0.1:${process.env.E2E_PORT || 3100}`;
export type TestUser = { id: string; name: string; context: BrowserContext; api: APIRequestContext };
let nextClient = 10;

export async function createUser(browser: Browser, prefix: string): Promise<TestUser> {
  const name = `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  // Model distinct clients without disabling production authentication throttling.
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { Origin: baseURL, "X-Forwarded-For": `192.0.2.${++nextClient}` } });
  const response = await context.request.post("/api/auth/sign-up/email", { data: { name, email: `${name}@example.test`, password: "Testing!123456" } });
  expect(response.ok(), await response.text()).toBe(true);
  const { user } = await response.json();
  return { id: user.id, name, context, api: context.request };
}

export async function befriend(a: TestUser, b: TestUser) {
  const response = await a.api.post("/api/chat/contacts", { data: { userId: b.id } });
  expect(response.status(), await response.text()).toBe(201);
  const contact = await response.json();
  expect((await b.api.patch(`/api/chat/contacts/${contact.id}`, { data: { status: "ACCEPTED" } })).ok()).toBe(true);
}

export async function createConversation(owner: TestUser, members: TestUser[], kind = "GROUP") {
  for (const member of members) await befriend(owner, member);
  const response = await owner.api.post("/api/chat/conversations", { data: { name: "回归测试群", kind, userIds: members.map(member => member.id) } });
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()).id as string;
}
