import * as Y from "yjs";
import { z } from "zod";
import { api, json, readBody, requireUser } from "@/lib/http";
import { documentDb as db } from "@/lib/document-db";
import { documentGroups, documentRole, documentMembers, type DocumentMember } from "@/lib/document-access";
import { loadDocument } from "@/lib/document-content";
import { sendDocumentMessage } from "@/lib/document-message";

export const runtime = "nodejs";
export const GET = api(async request => {
  const user = await requireUser(request);
  const groups = await documentGroups(user.id);
  const params = new URL(request.url).searchParams;
  const query = (params.get("q") || "").slice(0, 100).toLocaleLowerCase();
  const groupId = params.get("group");
  const documents = await db.collabDocument.findMany({
    where: { groupId: { in: groups.filter(g => !groupId || g.id === groupId).map(g => g.id) }, deletedAt: null },
    orderBy: { updatedAt: "desc" },
    include: { presence: { where: { lastSeen: { gt: new Date(Date.now() - 45000) } }, select: { userId: true } } },
  });
  const matches = [];
  const memberCache = new Map<string, DocumentMember[]>();
  for (const document of documents) {
    let snippet = "";
    if (query) {
      const doc = await loadDocument(document.id);
      try {
        const content = doc.getText("markdown").toString();
        const index = content.toLocaleLowerCase().indexOf(query);
        if (!document.title.toLocaleLowerCase().includes(query) && index < 0) continue;
        if (index >= 0) snippet = content.slice(Math.max(0, index - 35), index + query.length + 70);
      } finally { doc.destroy(); }
    }
    const { presence, ...metadata } = document;
    const ids = new Set(presence.map(p => p.userId));
    if (ids.size && !memberCache.has(document.groupId)) memberCache.set(document.groupId, await documentMembers(document.groupId));
    const editors = (memberCache.get(document.groupId) || []).filter(m => ids.has(m.id)).map(m => m.name);
    matches.push({ ...metadata, groupName: groups.find(g => g.id === document.groupId)?.name, online: ids.size, snippet, editors });
  }
  return json({ documents: matches, groups });
});

export const POST = api(async request => {
  const user = await requireUser(request);
  const { body, ...input } = z.object({ groupId: z.string().min(1).max(200), title: z.string().trim().min(1).max(100), body: z.string().trim().min(1).max(10000).optional() }).parse(await readBody(request));
  await documentRole(user.id, input.groupId);
  const doc = new Y.Doc();
  doc.getText("markdown").insert(0, body ?? `# ${input.title}\n\n在这里和群成员一起记录想法。\n`);
  const content = doc.getText("markdown").toString();
  const update = Y.encodeStateAsUpdate(doc); doc.destroy();
  const document = await db.collabDocument.create({ data: {
    ...input, creatorId: user.id,
    updates: { create: { actorId: user.id, data: new Uint8Array(update) } },
    versions: { create: { actorId: user.id, content, reason: "create" } },
  } });
  let warning: string | undefined;
  try { await sendDocumentMessage(user, input.groupId, document.id); }
  catch { warning = "文档已创建，群聊卡片发送失败；可在文档内重新分享。"; }
  return json({ document, warning }, 201);
});
