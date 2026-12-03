import type { RealtimeEvent } from "./realtime";

export function decodeOpenIMEvent(message: { sendID?: string; customElem?: { data?: string } }, trustedSender: string): RealtimeEvent | null {
  if (message.sendID !== trustedSender || !message.customElem?.data) return null;
  try {
    const payload = JSON.parse(message.customElem.data);
    if (payload.app !== "simple-chat" || payload.version !== 1 || !payload.event) return null;
    const event = payload.event;
    if (!["message", "conversation", "contact", "typing"].includes(event.type)) return null;
    for (const key of ["conversationId", "userId", "userName", "text"]) if (event[key] !== undefined && typeof event[key] !== "string") return null;
    return event as RealtimeEvent;
  } catch { return null; }
}
