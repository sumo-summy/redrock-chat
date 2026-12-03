import { z } from "zod";

export const reactionEmoji = z.enum(["👍", "❤️", "😂", "😮"]);
export const messageInput = z.object({
  clientId: z.string().uuid(),
  text: z.string().trim().max(2000),
  quoteId: z.string().max(100).optional(),
  attachmentIds: z.array(z.string().min(1).max(100)).max(5).default([]),
}).refine(data => data.text.length > 0 || data.attachmentIds.length > 0, { message: "消息或附件至少填写一项" });
export const conversationInput = z.object({ name: z.string().trim().min(1).max(40), kind: z.enum(["GROUP", "DIRECT"]), userIds: z.array(z.string().min(1).max(100)).min(1).max(30) });
export const profileInput = z.object({ name: z.string().trim().min(1).max(30), bio: z.string().trim().max(160) });
export function pairKey(a: string, b: string) { return [a, b].sort().join(":"); }
export function canManage(role: string) { return role === "OWNER" || role === "ADMIN"; }
export function canRecall(senderId: string, userId: string, createdAt: Date, now = Date.now()) { return senderId === userId && now - createdAt.getTime() <= 120000; }
