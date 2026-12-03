import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decodeOpenIMEvent } from "../lib/openim-event";

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("CHAT_WORKSPACE", "extended");
  vi.stubEnv("OPENIM_API_URL", "http://openim.test");
  vi.stubEnv("OPENIM_WS_URL", "ws://openim.test");
  vi.stubEnv("OPENIM_ADMIN_ID", "admin");
  vi.stubEnv("OPENIM_SECRET", "private-secret");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("OpenIM 接入边界", () => {
  it("已有用户同步新昵称和绝对头像地址，相同资料不重复更新", async () => {
    let saved = { userID: "alice", nickname: "旧名", faceURL: "" };
    const updates: unknown[] = [];
    vi.stubEnv("BETTER_AUTH_URL", "http://127.0.0.1:3000");
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      const path = new URL(url).pathname;
      if (path.endsWith("update_user_info_ex")) { saved = JSON.parse(init.body as string).userInfo; updates.push(saved); }
      return Response.json({ errCode: 0, data: path.endsWith("get_admin_token") ? { token: "admin", expireTimeSeconds: 3600 } : path.endsWith("get_users_info") ? { usersInfo: [saved] } : {} });
    }));
    const { ensureOpenIMUser } = await import("../lib/openim-server");
    const profile = { id: "alice", name: "新名", image: "/api/chat/avatars/new.png" };
    await ensureOpenIMUser(profile);
    await ensureOpenIMUser(profile);
    expect(updates).toEqual([{ userID: "alice", nickname: "新名", faceURL: "http://127.0.0.1:3000/api/chat/avatars/new.png" }]);
    // Concurrent edits must not be silently coalesced by user ID.
    await Promise.all([ensureOpenIMUser({ ...profile, name: "第二次" }), ensureOpenIMUser({ ...profile, name: "第三次", image: null })]);
    expect(saved).toEqual({ userID: "alice", nickname: "第三次", faceURL: "" });
  });
  it("用户凭证只对应当前账号，不返回管理凭证", async () => {
    const calls: { path: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      const path = new URL(url).pathname;
      calls.push({ path, body: JSON.parse(init.body as string) });
      const data = path.endsWith("get_admin_token") ? { token: "admin-private", expireTimeSeconds: 3600 } : path.endsWith("get_users_info") ? { usersInfo: [] } : path.endsWith("get_user_token") ? { token: "user-public", expireTimeSeconds: 3600 } : {};
      return Response.json({ errCode: 0, data });
    }));
    const { createOpenIMSession } = await import("../lib/openim-server");
    const result = await createOpenIMSession({ id: "alice", name: "小林" });
    expect(result.userID).toBe("alice");
    expect(result.token).toBe("user-public");
    expect(JSON.stringify(result)).not.toMatch(/admin-private|private-secret/);
    expect(calls.find(call => call.path.endsWith("get_user_token"))?.body).toEqual({ userID: "alice", platformID: 5 });
  });

  it("服务失败不会伪造成功的用户凭证", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ errCode: 1001 })));
    const { createOpenIMSession } = await import("../lib/openim-server");
    await expect(createOpenIMSession({ id: "alice", name: "小林" })).rejects.toThrow("OpenIM error");
  });

  it("仅接受管理发送者投递的本项目事件", () => {
    const data = JSON.stringify({ app: "simple-chat", version: 1, event: { type: "message", conversationId: "group-1", text: "你好" } });
    expect(decodeOpenIMEvent({ sendID: "admin", customElem: { data } }, "admin")?.text).toBe("你好");
    expect(decodeOpenIMEvent({ sendID: "attacker", customElem: { data } }, "admin")).toBeNull();
    expect(decodeOpenIMEvent({ sendID: "admin", customElem: { data: "not JSON" } }, "admin")).toBeNull();
    expect(decodeOpenIMEvent({ sendID: "admin", customElem: { data: data.replace('"conversationId":"group-1"', '"conversationId":{}') } }, "admin")).toBeNull();
  });
});
