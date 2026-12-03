import { db } from "./db";
import { logger } from "./logger";
import { ensureOpenIMUser, openIMConfigured } from "./openim-server";

// The account database remains authoritative. A provider outage must not turn a
// saved profile into a failed save; the next save/login/search retries the sync.
export async function syncSavedProfile(userId: string): Promise<string | undefined> {
  if (!openIMConfigured()) return;
  try {
    const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, name: true, image: true } });
    await ensureOpenIMUser(user);
  } catch (error) {
    logger.warn({ err: error, userId }, "openim_profile_sync_failed");
    return "资料已保存，聊天资料暂未同步；请在服务恢复后重新保存或重新连接。";
  }
}
