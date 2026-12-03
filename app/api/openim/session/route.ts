import { api, HttpError, json, limit, requireUser } from "@/lib/http";
import { createOpenIMSession, openIMConfigured } from "@/lib/openim-server";
import { db } from "@/lib/db";
import { nativeOpenIM } from "@/lib/chat-mode";

export const runtime = "nodejs";
export const POST = api(async request => {
  const user = await requireUser(request);
  limit(user.id);
  if (!openIMConfigured()) return json({ configured: false });
  try {
    const profile = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { id: true, name: true, image: true } });
    return json({ configured: true, ...await createOpenIMSession(profile) });
  } catch {
    throw new HttpError(503, nativeOpenIM() ? "OpenIM 暂时无法连接，请在服务恢复后重新连接" : "OpenIM 暂时无法连接，聊天将使用备用同步通道");
  }
});
