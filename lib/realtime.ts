import { db } from "./db";
import { logger } from "./logger";
import { deliverOpenIMEvent, openIMConfigured } from "./openim-server";

export type RealtimeEvent = {
  type: "message" | "conversation" | "contact" | "typing" | "presence" | "presence-snapshot";
  conversationId?: string;
  userId?: string;
  userName?: string;
  text?: string;
  typing?: boolean;
  online?: boolean;
  userIds?: string[];
};

const encoder = new TextEncoder();
const frame = (event: RealtimeEvent) => encoder.encode(`data: ${JSON.stringify(event)}\n\n`);
const jsonPayload = (event: RealtimeEvent) => JSON.parse(JSON.stringify(event));

export async function publishToUsers(userIds: Iterable<string>, event: RealtimeEvent, exceptUserId?: string) {
  const recipients = [...new Set(userIds)].filter(userId => userId !== exceptUserId);
  if (!recipients.length) return;
  if (openIMConfigured() && ["message", "conversation", "contact"].includes(event.type)) {
    try {
      const users = await db.user.findMany({ where: { id: { in: recipients } }, select: { id: true, name: true, image: true } });
      await deliverOpenIMEvent(users, event);
    } catch { logger.warn({ eventType: event.type }, "openim_delivery_failed"); }
  }
  try {
    await db.realtimeEvent.createMany({ data: recipients.map(recipientId => ({ recipientId, payload: jsonPayload(event) })) });
    if (Math.random() < 0.02) await db.realtimeEvent.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 5 * 60_000) } } });
  } catch (error) {
    // Business writes have already committed. Do not report a false send failure.
    // Periodic HTTP reconciliation remains necessary; this queue is not an outbox.
    logger.warn({ err: error, eventType: event.type }, "realtime_publish_failed");
  }
}

export async function publishToAll(event: RealtimeEvent, exceptUserId?: string) {
  const activeSince = new Date(Date.now() - 25_000);
  const users = await db.presence.findMany({ where: { lastSeen: { gte: activeSince } }, select: { userId: true } });
  await publishToUsers(users.map(user => user.userId), event, exceptUserId);
}

export async function realtimeResponse(userId: string, signal: AbortSignal) {
  let cursor = (await db.realtimeEvent.findFirst({ where: { recipientId: userId }, orderBy: { id: "desc" }, select: { id: true } }))?.id ?? 0n;
  await db.presence.upsert({ where: { userId }, create: { userId }, update: { lastSeen: new Date() } });
  let eventTimer: ReturnType<typeof setInterval> | undefined;
  let presenceTimer: ReturnType<typeof setInterval> | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let expiry: ReturnType<typeof setTimeout> | undefined;
  let pumping = false;
  let updatingPresence = false;
  let closed = false;
  let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
  const disconnect = () => {
    if (closed) return; closed = true;
    if (eventTimer) clearInterval(eventTimer);
    if (presenceTimer) clearInterval(presenceTimer);
    if (heartbeat) clearInterval(heartbeat);
    if (expiry) clearTimeout(expiry);
    signal.removeEventListener("abort", disconnect);
    try { controller?.close(); } catch { /* Reader may already have cancelled. */ }
  };
  const stream = new ReadableStream<Uint8Array>({
    start(next) {
      controller = next;
      const sendPresence = async () => {
        if (closed || updatingPresence) return;
        updatingPresence = true;
        try {
          await db.presence.upsert({ where: { userId }, create: { userId }, update: { lastSeen: new Date() } });
          const activeSince = new Date(Date.now() - 25_000);
          const online = await db.presence.findMany({ where: { lastSeen: { gte: activeSince } }, select: { userId: true } });
          if (!closed) next.enqueue(frame({ type: "presence-snapshot", userIds: online.map(item => item.userId) }));
        } catch { /* 下一次心跳重试 */ }
        finally { updatingPresence = false; }
      };
      const pump = async () => {
        if (closed || pumping) return; pumping = true;
        try {
          const rows = await db.realtimeEvent.findMany({ where: { recipientId: userId, id: { gt: cursor } }, orderBy: { id: "asc" }, take: 100 });
          if (closed) return;
          for (const row of rows) { next.enqueue(frame(row.payload as RealtimeEvent)); cursor = row.id; }
        } catch { /* 短轮询仍会同步持久化业务数据 */ }
        finally { pumping = false; }
      };
      void sendPresence(); void pump();
      eventTimer = setInterval(pump, 350);
      presenceTimer = setInterval(sendPresence, 10_000);
      heartbeat = setInterval(() => { try { next.enqueue(encoder.encode(": keepalive\n\n")); } catch { disconnect(); } }, 20_000);
      signal.addEventListener("abort", disconnect, { once: true });
      // EventSource reconnects and rechecks authentication, including revoked sessions.
      expiry = setTimeout(disconnect, 5 * 60_000);
      if (signal.aborted) disconnect();
    },
    cancel: disconnect,
  });
  return new Response(stream, { headers: {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  } });
}
