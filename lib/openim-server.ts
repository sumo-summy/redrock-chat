// Server-only adapter. Administrator credentials never leave this module.
import { mvpWorkspace } from "./chat-mode";
type Profile = { id: string; name: string; image?: string | null };
type ApiResult<T> = { errCode: number; data: T };
let adminCache: { key: string; token: string; expires: number } | undefined;
const registering = new Map<string, Promise<void>>();

export function openIMConfigured() {
  return !mvpWorkspace() && Boolean(process.env.OPENIM_API_URL && process.env.OPENIM_WS_URL && process.env.OPENIM_ADMIN_ID && process.env.OPENIM_SECRET);
}

function config() {
  if (!openIMConfigured()) throw new Error("OpenIM 未配置");
  return { api: process.env.OPENIM_API_URL!.replace(/\/$/, ""), ws: process.env.OPENIM_WS_URL!, admin: process.env.OPENIM_ADMIN_ID!, secret: process.env.OPENIM_SECRET! };
}

async function call<T>(path: string, body: unknown, token?: string): Promise<T> {
  const response = await fetch(`${config().api}${path}`, {
    method: "POST", headers: { "Content-Type": "application/json", operationID: crypto.randomUUID(), ...(token ? { token } : {}) },
    body: JSON.stringify(body), signal: AbortSignal.timeout(8000), cache: "no-store",
  });
  if (!response.ok) throw new Error(`OpenIM HTTP ${response.status}`);
  const result = await response.json() as ApiResult<T>;
  if (result.errCode !== 0) {
    adminCache = undefined;
    throw new Error(`OpenIM error ${result.errCode}`);
  }
  return result.data;
}

async function adminToken() {
  const c = config();
  const key = `${c.api}:${c.admin}:${c.secret}`;
  if (adminCache?.key === key && adminCache.expires > Date.now()) return adminCache.token;
  const data = await call<{ token: string; expireTimeSeconds: number }>("/auth/get_admin_token", { secret: c.secret, userID: c.admin });
  if (!data.token) throw new Error("OpenIM 管理凭证无效");
  adminCache = { key, token: data.token, expires: Date.now() + Math.max(0, Math.min(data.expireTimeSeconds || 60, 3600) - 30) * 1000 };
  return data.token;
}

// Trusted server-side maintenance only. Never expose a generic administrator proxy route.
export async function openIMAdminCall<T>(path: string, body: unknown): Promise<T> {
  return call<T>(path, body, await adminToken());
}

export async function ensureOpenIMUser(user: Profile) {
  const key = `${config().api}:${user.id}`;
  const existing = registering.get(key);
  // Serialize different profile snapshots too; coalescing by ID can lose edits.
  const work = (existing ?? Promise.resolve()).catch(() => undefined).then(async () => {
    const token = await adminToken();
    const profile = { userID: user.id, nickname: user.name, faceURL: user.image ? new URL(user.image, process.env.BETTER_AUTH_URL || "http://127.0.0.1:3000").href : "" };
    const lookup = () => call<{ usersInfo?: { userID: string; nickname?: string; faceURL?: string }[] }>("/user/get_users_info", { userIDs: [user.id] }, token);
    const current = (await lookup()).usersInfo?.find(item => item.userID === user.id);
    if (current) {
      if (current.nickname !== profile.nickname || (current.faceURL || "") !== profile.faceURL) {
        await call("/user/update_user_info_ex", { userInfo: profile }, token);
      }
      return;
    }
    try {
      await call("/user/user_register", { users: [profile] }, token);
    } catch (error) {
      // Another request/process may have registered this same application account.
      if (!(await lookup()).usersInfo?.some(item => item.userID === user.id)) throw error;
      await call("/user/update_user_info_ex", { userInfo: profile }, token);
    }
  }).finally(() => { if (registering.get(key) === work) registering.delete(key); });
  registering.set(key, work);
  return work;
}

export async function createOpenIMSession(user: Profile) {
  await ensureOpenIMUser(user);
  const c = config();
  const data = await call<{ token: string; expireTimeSeconds: number }>("/auth/get_user_token", { userID: user.id, platformID: 5 }, await adminToken());
  if (!data.token) throw new Error("OpenIM 用户凭证无效");
  return { userID: user.id, token: data.token, platformID: 5, apiAddr: c.api, wsAddr: c.ws, notificationSender: c.admin };
}

export async function deliverOpenIMEvent(users: Profile[], event: unknown) {
  const c = config();
  const receipts = [];
  // Only backend-authorized recipients are supplied; SDK clients cannot impersonate this sender.
  for (const user of users) {
    await ensureOpenIMUser(user);
    const receipt = await call<{ serverMsgID: string; clientMsgID: string }>("/msg/send_msg", {
      sendID: c.admin, recvID: user.id, groupID: "", senderNickname: "一起聊", senderFaceURL: "", senderPlatformID: 10,
      content: { data: JSON.stringify({ app: "simple-chat", version: 1, event }), description: "会话更新", extension: "" },
      contentType: 110, sessionType: 1, isOnlineOnly: false, notOfflinePush: true, sendTime: Date.now(),
    }, await adminToken());
    receipts.push(receipt);
  }
  return receipts;
}
