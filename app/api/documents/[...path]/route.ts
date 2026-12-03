import { z } from "zod";
import { api, HttpError, json, readBody, requireUser } from "@/lib/http";
import { documentDb as db } from "@/lib/document-db";
import { documentAccess, documentMembers, documentRole, withDocumentOnlineStatus } from "@/lib/document-access";
import { documentSnapshot, loadDocument, restoreDocument } from "@/lib/document-content";
import { sendDocumentMessage } from "@/lib/document-message";

export const runtime = "nodejs";
function parts(request: Request) { return new URL(request.url).pathname.split("/").slice(3).map(decodeURIComponent); }
const anchor = z.object({ start: z.string().max(2048), end: z.string().max(2048) });

export const GET = api(async request => {
  const user = await requireUser(request);
  const [id, action] = parts(request);
  // Deleted metadata remains readable by current group members for historical cards.
  const document = await db.collabDocument.findUnique({ where: { id } });
  if (!document) throw new HttpError(404, "文档不存在");
  const role = await documentRole(user.id, document.groupId);
  if (action === "preview") {
    if (document.deletedAt) throw new HttpError(410, "文档已删除");
    const doc = await loadDocument(id);
    try {
      const creator = await documentMembers(document.groupId);
      return json({ document, creatorName: creator.find(member => member.id === document.creatorId)?.name, content: doc.getText("markdown").toString() });
    } finally { doc.destroy(); }
  }
  if (document.deletedAt) return json({ document, deleted: true });
  if (action === "versions") {
    const versions = await db.documentVersion.findMany({ where: { documentId: id }, orderBy: { createdAt: "desc" } });
    return json({ versions, members: await documentMembers(document.groupId) });
  }
  const members = await withDocumentOnlineStatus(await documentMembers(document.groupId));
  const comments = await db.documentComment.findMany({ where: { documentId: id }, orderBy: { createdAt: "asc" } });
  const presence = await db.documentPresence.findMany({ where: { documentId: id, lastSeen: { gt: new Date(Date.now() - 45000) } }, select: { userId: true } });
  return json({ document, role, members, comments, online: new Set(presence.map(p => p.userId)).size, websocketUrl: process.env.DOCUMENT_WS_URL || process.env.NEXT_PUBLIC_DOCUMENT_WS_URL });
});

export const POST = api(async request => {
  const user = await requireUser(request);
  const [id, action] = parts(request);
  const { document } = await documentAccess(user.id, id, action === "restore");
  if (action === "snapshot") return json(await documentSnapshot(id, user.id, "manual"), 201);
  if (action === "restore") {
    const input = z.object({ versionId: z.string().max(100) }).parse(await readBody(request));
    const version = await restoreDocument(id, user.id, input.versionId);
    if (!version) throw new HttpError(404, "版本不存在");
    return json({ restored: true });
  }
  if (action === "share") { await sendDocumentMessage(user, document.groupId, id, undefined, [], true); return json({ sent: true }); }
  if (action === "comments") {
    const input = z.object({ text: z.string().trim().min(1).max(2000), quote: z.string().max(500).default(""), anchor, mentions: z.array(z.string().max(200)).max(50).default([]), parentId: z.string().max(100).optional() }).parse(await readBody(request));
    const members = await documentMembers(document.groupId);
    if (input.mentions.some(id => !members.some(m => m.id === id))) throw new HttpError(400, "只能提及当前群成员");
    if (input.parentId && !await db.documentComment.findFirst({ where: { id: input.parentId, documentId: id, parentId: null } })) throw new HttpError(400, "回复的评论不存在");
    const comment = await db.documentComment.create({ data: { ...input, documentId: id, actorId: user.id } });
    let warning: string | undefined;
    if (input.mentions.length) {
      try { await sendDocumentMessage(user, document.groupId, id, comment.id, input.mentions); }
      catch { warning = "评论已保存，但群聊提及通知发送失败。"; }
    }
    return json({ comment, warning }, 201);
  }
  throw new HttpError(404, "操作不存在");
});

export const PATCH = api(async request => {
  const user = await requireUser(request);
  const [id, action, commentId] = parts(request);
  const { role } = await documentAccess(user.id, id, !action);
  if (action === "comments" && commentId) {
    const input = z.object({ resolved: z.boolean() }).parse(await readBody(request));
    const result = await db.documentComment.updateMany({ where: { id: commentId, documentId: id, parentId: null }, data: input });
    if (!result.count) throw new HttpError(404, "评论不存在");
    return json({ updated: true, role });
  }
  if (action) throw new HttpError(404, "操作不存在");
  const input = z.object({ title: z.string().trim().min(1).max(100) }).parse(await readBody(request));
  const result = await db.$transaction([
    db.collabDocument.update({ where: { id }, data: input }),
    db.auditLog.create({ data: { actorId: user.id, targetId: id, action: "document.rename" } }),
  ]);
  return json(result[0]);
});

export const DELETE = api(async request => {
  const user = await requireUser(request);
  const [id, action, commentId] = parts(request);
  const { role } = await documentAccess(user.id, id, !action);
  if (action === "comments" && commentId) {
    const comment = await db.documentComment.findFirst({ where: { id: commentId, documentId: id } });
    if (!comment) throw new HttpError(404, "评论不存在");
    if (comment.actorId !== user.id && role < 60) throw new HttpError(403, "仅作者或管理员可删除评论");
    await db.documentComment.deleteMany({ where: { documentId: id, OR: [{ id: commentId }, { parentId: commentId }] } });
    return json({ deleted: true });
  }
  if (action) throw new HttpError(404, "操作不存在");
  await db.$transaction([
    db.collabDocument.update({ where: { id }, data: { deletedAt: new Date() } }),
    db.auditLog.create({ data: { actorId: user.id, targetId: id, action: "document.delete" } }),
  ]);
  return json({ deleted: true });
});
