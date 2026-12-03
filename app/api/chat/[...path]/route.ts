import { db } from "@/lib/db";
import { api, HttpError, json, limit, logger, membership, readBody, requireUser } from "@/lib/http";
import { canManage, canRecall, conversationInput, messageInput, pairKey, profileInput, reactionEmoji } from "@/lib/validation";
import { createConversationSummary } from "@/lib/ai-summary";
import { publishToUsers, realtimeResponse, type RealtimeEvent } from "@/lib/realtime";
import { z } from "zod";
import { mvpWorkspace, nativeOpenIM } from "@/lib/chat-mode";
import { syncSavedProfile } from "@/lib/profile-sync";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const publicUser = { id: true, name: true, bio: true, image: true } as const;

async function notifyConversation(conversationId: string, event: RealtimeEvent, exceptUserId?: string) {
  try {
    const members = await db.member.findMany({ where: { conversationId }, select: { userId: true } });
    await publishToUsers(members.map(member => member.userId), { ...event, conversationId }, exceptUserId);
  } catch (error) {
    logger.warn({ err: error, conversationId }, "conversation_notification_failed");
  }
}

async function ensureNotBlocked(firstUserId: string, secondUserId: string) {
  const blocked = await db.block.findFirst({ where: { OR: [{ blockerId: firstUserId, blockedId: secondUserId }, { blockerId: secondUserId, blockedId: firstUserId }] }, select: { blockerId: true } });
  if (blocked) throw new HttpError(403, "双方存在拉黑关系，无法进行私聊");
}

async function ensureDirectConversationAllowed(kind: string, conversationId: string, userId: string) {
  if (kind !== "DIRECT") return;
  const other = await db.member.findFirst({ where: { conversationId, userId: { not: userId } }, select: { userId: true } });
  if (other) await ensureNotBlocked(userId, other.userId);
}

// 一个入口按资源分发，所有分支都先验证会话；资源内部再检查成员权限。
const handler = api(async (request) => {
  const user = await requireUser(request);
  const url = new URL(request.url);
  const [resource, id, action] = url.pathname.replace("/api/chat/", "").split("/");
  const method = request.method;
  if (nativeOpenIM() && method !== "GET" && resource !== "profile") {
    throw new HttpError(409, "旧聊天数据已归档，请在 OpenIM 聊天中操作");
  }
  if (method !== "GET") limit(user.id);

  if (resource === "events" && method === "GET") return realtimeResponse(user.id, request.signal);

  if (resource === "profile") {
    if (method === "GET") return json(await db.user.findUnique({ where: { id: user.id }, select: { ...publicUser, email: true } }));
    if (method === "PATCH") {
      const profile = await db.user.update({ where: { id: user.id }, data: profileInput.parse(await readBody(request)), select: publicUser });
      const notice = await syncSavedProfile(user.id);
      // Native clients receive OpenIM profile events; legacy clients use this event.
      if (!nativeOpenIM()) await publishToUsers([user.id], { type: "conversation" });
      return json({ ...profile, notice });
    }
  }
  if (resource === "users" && method === "GET") {
    const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
    if (!q) return json([]);
    return json(await db.user.findMany({ where: { id: { not: user.id }, OR: [{ name: { contains: q, mode: "insensitive" } }, { email: q.toLowerCase() }] }, select: publicUser, take: 20 }));
  }
  if (resource === "users" && id && action === "block" && (method === "POST" || method === "DELETE")) {
    if (id === user.id || !await db.user.findUnique({ where: { id }, select: { id: true } })) throw new HttpError(400, "用户不存在");
    if (method === "DELETE") await db.block.deleteMany({ where: { blockerId: user.id, blockedId: id } });
    else await db.block.upsert({ where: { blockerId_blockedId: { blockerId: user.id, blockedId: id } }, create: { blockerId: user.id, blockedId: id }, update: {} });
    await publishToUsers([user.id, id], { type: "contact" });
    return json({ ok: true });
  }
  if (resource === "blocks" && method === "GET") return json(await db.block.findMany({ where: { blockerId: user.id }, include: { blocked: { select: publicUser } }, orderBy: { createdAt: "desc" } }));
  if (resource === "integrations" && id === "openim" && method === "GET") {
    return json({
      apiConfigured: Boolean(process.env.OPENIM_API_URL),
      wsConfigured: Boolean(process.env.OPENIM_WS_URL),
      serverCredentialsConfigured: Boolean(process.env.OPENIM_ADMIN_ID && process.env.OPENIM_SECRET),
      transport: "SSE 实时推送 + PostgreSQL 持久化",
    });
  }
  if (resource === "contacts") {
    if (method === "GET") {
      const rows = await db.contact.findMany({ where: { OR: [{ requesterId: user.id }, { recipientId: user.id }] }, orderBy: { createdAt: "desc" } });
      const otherIds = rows.map(row => row.requesterId === user.id ? row.recipientId : row.requesterId);
      const blocks = otherIds.length ? await db.block.findMany({
        where: { OR: [
          { blockerId: user.id, blockedId: { in: otherIds } },
          { blockedId: user.id, blockerId: { in: otherIds } },
        ] },
        select: { blockerId: true, blockedId: true },
      }) : [];
      const blockedPairs = new Set(blocks.map(block => pairKey(block.blockerId, block.blockedId)));
      const visibleRows = rows.filter(row => !blockedPairs.has(row.pairKey));
      const people = await db.user.findMany({ where: { id: { in: visibleRows.map(row => row.requesterId === user.id ? row.recipientId : row.requesterId) } }, select: publicUser });
      return json(visibleRows.map(row => ({ ...row, incoming: row.recipientId === user.id, person: people.find(p => p.id === (row.requesterId === user.id ? row.recipientId : row.requesterId)) })));
    }
    if (method === "POST") {
      const { userId } = z.object({ userId: z.string().min(1) }).parse(await readBody(request));
      if (userId === user.id || !await db.user.findUnique({ where: { id: userId } })) throw new HttpError(400, "用户不存在");
      await ensureNotBlocked(user.id, userId);
      const key = pairKey(user.id, userId);
      const existing = await db.contact.findUnique({ where: { pairKey: key } });
      if (existing) throw new HttpError(409, "已经添加或发送过申请，可先移除后重新申请");
      const contact = await db.contact.create({ data: { pairKey: key, requesterId: user.id, recipientId: userId } });
      await publishToUsers([user.id, userId], { type: "contact" });
      return json(contact, 201);
    }
    if (method === "PATCH" || method === "DELETE") {
      const contact = await db.contact.findUnique({ where: { id } });
      if (!contact || ![contact.requesterId, contact.recipientId].includes(user.id)) throw new HttpError(404, "申请不存在");
      if (method === "DELETE") { await db.contact.delete({ where: { id } }); await publishToUsers([contact.requesterId, contact.recipientId], { type: "contact" }); return json({ ok: true }); }
      if (contact.recipientId !== user.id || contact.status !== "PENDING") throw new HttpError(403, "只有接收方可以处理待办申请");
      const { status } = z.object({ status: z.enum(["ACCEPTED", "REJECTED"]) }).parse(await readBody(request));
      const updated = await db.contact.update({ where: { id }, data: { status } });
      await publishToUsers([contact.requesterId, contact.recipientId], { type: "contact" });
      return json(updated);
    }
  }
  if (resource === "conversations" && !id) {
    if (method === "GET") {
      const memberships = await db.member.findMany({ where: { userId: user.id }, include: { conversation: { include: {
        members: { include: { user: { select: publicUser } } },
        messages: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { text: true, deletedAt: true, createdAt: true, attachments: { select: { id: true } } } },
      } } } });
      const unreadCounts = await db.$queryRaw<{ conversationId: string; count: number }[]>`
        SELECT msg."conversationId", COUNT(*)::int AS count
        FROM "Message" msg
        JOIN "Member" member ON member."conversationId" = msg."conversationId" AND member."userId" = ${user.id}
        WHERE msg."senderId" <> ${user.id} AND msg."createdAt" > member."lastReadAt" AND msg."deletedAt" IS NULL
        GROUP BY msg."conversationId"
      `;
      const unreadByConversation = new Map(unreadCounts.map(row => [row.conversationId, row.count]));
      const rows = memberships.map(m => ({
        ...m.conversation, settings: { pinned: m.pinned, muted: m.muted, archived: m.archived, role: m.role },
        unread: unreadByConversation.get(m.conversationId) ?? 0,
      }));
      rows.sort((a, b) => Number(b.settings.pinned) - Number(a.settings.pinned) || b.updatedAt.getTime() - a.updatedAt.getTime());
      return json(rows);
    }
    if (method === "POST") {
      const input = conversationInput.parse(await readBody(request));
      const ids = [...new Set(input.userIds.filter(id => id !== user.id))];
      if (!ids.length || (input.kind === "DIRECT" && ids.length !== 1)) throw new HttpError(400, "私聊只能选择一位联系人");
      const accepted = await db.contact.findMany({ where: { status: "ACCEPTED", pairKey: { in: ids.map(id => pairKey(user.id, id)) } } });
      if (accepted.length !== ids.length) throw new HttpError(403, "请先添加并通过好友申请");
      const data = { name: input.name, kind: input.kind, members: { create: [{ userId: user.id, role: "OWNER" }, ...ids.map(userId => ({ userId, role: "MEMBER" }))] } };
      if (input.kind === "DIRECT") {
        await ensureNotBlocked(user.id, ids[0]);
        const key = pairKey(user.id, ids[0]);
        const conversation = await db.conversation.upsert({ where: { directKey: key }, update: {}, create: { ...data, directKey: key } });
        await db.member.update({ where: { conversationId_userId: { conversationId: conversation.id, userId: user.id } }, data: { archived: false } });
        await notifyConversation(conversation.id, { type: "conversation" });
        return json(conversation);
      }
      const conversation = await db.conversation.create({ data });
      await notifyConversation(conversation.id, { type: "conversation" });
      return json(conversation, 201);
    }
  }
  if (resource === "conversations" && id) {
    const member = await membership(user.id, id);
    if (action === "typing" && method === "POST") {
      await ensureDirectConversationAllowed(member.conversation.kind, id, user.id);
      const { typing } = z.object({ typing: z.boolean() }).parse(await readBody(request));
      await notifyConversation(id, { type: "typing", userId: user.id, userName: user.name, typing }, user.id);
      return json({ ok: true });
    }
    if (action === "settings" && method === "PATCH") {
      const data = z.object({ pinned: z.boolean().optional(), muted: z.boolean().optional(), archived: z.boolean().optional() }).parse(await readBody(request));
      const settings = await db.member.update({ where: { conversationId_userId: { conversationId: id, userId: user.id } }, data });
      await publishToUsers([user.id], { type: "conversation", conversationId: id });
      return json(settings);
    }
    if (action === "read" && method === "POST") {
      // 使用已展示消息的时间，而不是请求时间，避免误标记新到的未展示消息。
      const { messageId } = z.object({ messageId: z.string().min(1) }).parse(await readBody(request));
      const message = await db.message.findFirst({ where: { id: messageId, conversationId: id } });
      if (!message) throw new HttpError(404, "消息不存在");
      await db.member.updateMany({ where: { conversationId: id, userId: user.id, lastReadAt: { lt: message.createdAt } }, data: { lastReadAt: message.createdAt } });
      await notifyConversation(id, { type: "conversation" }, user.id);
      return json({ ok: true });
    }
    if (action === "summary" && method === "POST") {
      if (mvpWorkspace()) throw new HttpError(404, "当前工作区未启用会话摘要");
      const rows = await db.message.findMany({
        where: { conversationId: id, deletedAt: null },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 120,
        select: { id: true, text: true, createdAt: true, sender: { select: { name: true } } },
      });
      const title = member.conversation.kind === "DIRECT" ? "私聊" : member.conversation.name;
      return json(await createConversationSummary(title, rows.reverse(), id));
    }
    if (action === "members" && method === "POST") {
      if (!canManage(member.role) || member.conversation.kind !== "GROUP") throw new HttpError(403, "需要群管理权限");
      const { userId } = z.object({ userId: z.string().min(1) }).parse(await readBody(request));
      const contact = await db.contact.findUnique({ where: { pairKey: pairKey(user.id, userId) } });
      if (contact?.status !== "ACCEPTED") throw new HttpError(403, "只能邀请已通过申请的好友");
      const count = await db.member.count({ where: { conversationId: id } });
      if (count >= 50) throw new HttpError(400, "学习版群组最多 50 人");
      const added = await db.member.upsert({ where: { conversationId_userId: { conversationId: id, userId } }, create: { conversationId: id, userId }, update: {} });
      await notifyConversation(id, { type: "conversation" });
      return json(added);
    }
    if (action === "members" && (method === "DELETE" || method === "PATCH")) {
      const input = z.object({ userId: z.string().min(1), role: z.enum(["ADMIN", "MEMBER"]).optional() }).parse(await readBody(request));
      if (member.conversation.kind !== "GROUP") throw new HttpError(400, "私聊不能修改成员");
      const target = await membership(input.userId, id);
      if (target.role === "OWNER") throw new HttpError(403, "不能移除或降级群主；群主可解散群组");
      if (method === "PATCH") {
        if (member.role !== "OWNER" || !input.role) throw new HttpError(403, "只有群主能设置管理员");
        await db.member.update({ where: { conversationId_userId: { conversationId: id, userId: input.userId } }, data: { role: input.role } });
      } else {
        if (input.userId !== user.id && !(member.role === "OWNER" || (member.role === "ADMIN" && target.role === "MEMBER"))) throw new HttpError(403, "没有移除该成员的权限");
        await db.member.delete({ where: { conversationId_userId: { conversationId: id, userId: input.userId } } });
      }
      await db.auditLog.create({ data: { actorId: user.id, action: `member.${method.toLowerCase()}`, targetId: id } });
      await notifyConversation(id, { type: "conversation" });
      await publishToUsers([input.userId], { type: "conversation", conversationId: id });
      return json({ ok: true });
    }
    if (!action && method === "PATCH") {
      if (!canManage(member.role) || member.conversation.kind !== "GROUP") throw new HttpError(403, "需要群管理权限");
      const data = z.object({ name: z.string().trim().min(1).max(40), announcement: z.string().trim().max(1000) }).parse(await readBody(request));
      const conversation = await db.conversation.update({ where: { id }, data });
      await notifyConversation(id, { type: "conversation" });
      return json(conversation);
    }
    if (!action && method === "DELETE") {
      if (member.role !== "OWNER" || member.conversation.kind !== "GROUP") throw new HttpError(403, "只有群主能解散群组");
      const recipients = await db.member.findMany({ where: { conversationId: id }, select: { userId: true } });
      await db.$transaction([db.conversation.delete({ where: { id } }), db.auditLog.create({ data: { actorId: user.id, action: "group.dissolve", targetId: id } })]);
      await publishToUsers(recipients.map(item => item.userId), { type: "conversation", conversationId: id });
      return json({ ok: true });
    }
    if (action === "messages") {
      if (method === "GET") {
        const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
        const before = url.searchParams.get("before");
        const cursor = before ? await db.message.findFirst({ where: { id: before, conversationId: id } }) : null;
        if (before && !cursor) throw new HttpError(400, "分页位置不存在");
        const rows = await db.message.findMany({
          where: { conversationId: id, ...(q ? { text: { contains: q, mode: "insensitive" as const }, deletedAt: null } : {}),
            ...(cursor ? { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }] } : {}), },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 50,
          include: { sender: { select: publicUser }, attachments: { select: { id: true, fileName: true, mimeType: true, size: true } }, favorites: { where: { userId: user.id }, select: { userId: true } }, reactions: { select: { userId: true, emoji: true } } },
        });
        const quoted = await db.message.findMany({ where: { id: { in: rows.flatMap(m => m.quoteId ? [m.quoteId] : []) }, conversationId: id }, select: { id: true, text: true, deletedAt: true, sender: { select: { name: true } } } });
        return json({ messages: rows.reverse().map(m => ({ ...m, quote: quoted.find(q => q.id === m.quoteId) || null })), hasMore: rows.length === 50 });
      }
      if (method === "POST") {
        await ensureDirectConversationAllowed(member.conversation.kind, id, user.id);
        const data = messageInput.parse(await readBody(request));
        const { attachmentIds, ...messageData } = data;
        if (data.quoteId && !await db.message.findFirst({ where: { id: data.quoteId, conversationId: id } })) throw new HttpError(400, "引用消息不属于此会话");
        const existing = await db.message.findUnique({ where: { senderId_clientId: { senderId: user.id, clientId: data.clientId } }, include: { attachments: { select: { id: true } } } });
        if (existing) {
          const savedIds = existing.attachments.map(file => file.id).sort().join(":");
          if (existing.conversationId !== id || existing.text !== data.text || existing.quoteId !== (data.quoteId || null) || savedIds !== [...attachmentIds].sort().join(":")) throw new HttpError(409, "消息 ID 冲突");
          return json(existing);
        }
        const message = await db.$transaction(async tx => {
          const inserted = await tx.message.createMany({ data: [{ ...messageData, senderId: user.id, conversationId: id }], skipDuplicates: true });
          const saved = await tx.message.findUniqueOrThrow({ where: { senderId_clientId: { senderId: user.id, clientId: data.clientId } }, include: { attachments: { select: { id: true } } } });
          if (saved.conversationId !== id || saved.text !== data.text || saved.quoteId !== (data.quoteId || null)) throw new HttpError(409, "消息 ID 冲突");
          if (!inserted.count) {
            if (saved.attachments.map(file => file.id).sort().join(":") !== [...attachmentIds].sort().join(":")) throw new HttpError(409, "消息 ID 冲突");
            return saved;
          }
          if (attachmentIds.length) {
            const files = await tx.attachment.findMany({ where: { id: { in: attachmentIds }, uploaderId: user.id, messageId: null }, select: { id: true } });
            if (files.length !== attachmentIds.length) throw new HttpError(400, "附件不存在、已被使用或不属于当前用户");
          }
          if (attachmentIds.length) {
            const linked = await tx.attachment.updateMany({ where: { id: { in: attachmentIds }, uploaderId: user.id, messageId: null }, data: { messageId: saved.id } });
            if (linked.count !== attachmentIds.length) throw new HttpError(409, "附件已被其他消息使用");
          }
          await tx.conversation.update({ where: { id }, data: { updatedAt: new Date() } });
          await tx.member.updateMany({ where: { conversationId: id, userId: { not: user.id }, archived: true }, data: { archived: false } });
          return saved;
        });
        await notifyConversation(id, { type: "message", userId: user.id, userName: user.name, text: data.text || (attachmentIds.length ? "发送了附件" : "") });
        return json(message, 201);
      }
    }
  }
  if (resource === "messages" && id) {
    const message = await db.message.findUnique({ where: { id }, include: { sender: { select: { name: true } }, conversation: { select: { name: true } }, attachments: { select: { id: true } } } });
    if (!message) throw new HttpError(404, "消息不存在");
    await membership(user.id, message.conversationId);
    if (action === "favorite" && method === "POST") {
      if (message.deletedAt) throw new HttpError(400, "不能收藏已撤回消息");
      return json(await db.favorite.upsert({ where: { userId_messageId: { userId: user.id, messageId: id } }, create: { userId: user.id, messageId: id }, update: {} }));
    }
    if (action === "favorite" && method === "DELETE") { await db.favorite.deleteMany({ where: { userId: user.id, messageId: id } }); return json({ ok: true }); }
    if (action === "reaction" && (method === "POST" || method === "DELETE")) {
      if (message.deletedAt) throw new HttpError(400, "不能回应已撤回消息");
      const emoji = reactionEmoji.parse((await readBody(request)).emoji);
      if (method === "POST") await db.reaction.upsert({ where: { userId_messageId_emoji: { userId: user.id, messageId: id, emoji } }, create: { userId: user.id, messageId: id, emoji }, update: {} });
      else await db.reaction.deleteMany({ where: { userId: user.id, messageId: id, emoji } });
      await notifyConversation(message.conversationId, { type: "message", userId: user.id, userName: user.name });
      return json({ ok: true });
    }
    if (action === "forward" && method === "POST") {
      if (message.deletedAt) throw new HttpError(400, "不能转发已撤回消息");
      if (!message.text.trim() || message.attachments.length) throw new HttpError(400, "当前仅支持转发纯文字消息");
      const { conversationId } = z.object({ conversationId: z.string().min(1) }).parse(await readBody(request));
      const targetMember = await membership(user.id, conversationId);
      await ensureDirectConversationAllowed(targetMember.conversation.kind, conversationId, user.id);
      const forwarded = await db.$transaction(async tx => {
        const saved = await tx.message.create({ data: { clientId: crypto.randomUUID(), conversationId, senderId: user.id, text: message.text, forwardedFromId: message.id, forwardedFromName: message.sender.name, forwardedFromConversation: message.conversation.name } });
        await tx.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
        await tx.member.updateMany({ where: { conversationId, userId: { not: user.id }, archived: true }, data: { archived: false } });
        return saved;
      });
      await notifyConversation(conversationId, { type: "message", userId: user.id, userName: user.name, text: `转发了 ${message.sender.name} 的消息` });
      return json(forwarded, 201);
    }
    if (method === "DELETE" || method === "PATCH") {
      if (message.deletedAt || !canRecall(message.senderId, user.id, message.createdAt)) throw new HttpError(403, "只能在两分钟内编辑或撤回自己的消息");
      if (method === "DELETE") {
        await db.$transaction([db.message.update({ where: { id }, data: { text: "", deletedAt: new Date() } }), db.favorite.deleteMany({ where: { messageId: id } })]);
      } else {
        const { text } = z.object({ text: z.string().trim().min(1).max(2000) }).parse(await readBody(request));
        await db.message.update({ where: { id }, data: { text, editedAt: new Date() } });
      }
      await notifyConversation(message.conversationId, { type: "message", userId: user.id, userName: user.name });
      return json({ ok: true });
    }
  }
  if (resource === "favorites" && method === "GET") return json(await db.favorite.findMany({ where: { userId: user.id, message: { deletedAt: null, conversation: { members: { some: { userId: user.id } } } } }, include: { message: { include: { sender: { select: publicUser }, conversation: { select: { name: true } } } } }, orderBy: { createdAt: "desc" }, take: 100 }));
  if (resource === "audit" && method === "GET") return json(await db.auditLog.findMany({ where: { actorId: user.id }, orderBy: { createdAt: "desc" }, take: 50 }));
  throw new HttpError(404, "接口不存在");
});
export const GET = handler;
export const POST = handler;
export const PATCH = handler;
export const DELETE = handler;
