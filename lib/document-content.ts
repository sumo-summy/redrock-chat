import * as Y from "yjs";
import { documentDb as db } from "./document-db";

export async function loadDocument(id: string) {
  const doc = new Y.Doc();
  try {
    const updates = await db.documentUpdate.findMany({ where: { documentId: id }, orderBy: { id: "asc" } });
    for (const update of updates) Y.applyUpdate(doc, update.data);
    return doc;
  } catch (error) { doc.destroy(); throw error; }
}
export async function documentSnapshot(id: string, actorId: string, reason: string) {
  const doc = await loadDocument(id);
  try {
    const content = doc.getText("markdown").toString();
    const last = await db.documentVersion.findFirst({ where: { documentId: id }, orderBy: { createdAt: "desc" } });
    if (last?.content === content && reason !== "manual") return last;
    return await db.documentVersion.create({ data: { documentId: id, actorId, content, reason } });
  } finally { doc.destroy(); }
}
export async function restoreDocument(id: string, actorId: string, versionId: string) {
  const version = await db.documentVersion.findFirst({ where: { id: versionId, documentId: id } });
  if (!version) return null;
  const doc = await loadDocument(id);
  try {
    const text = doc.getText("markdown");
    const previous = text.toString();
    const vector = Y.encodeStateVector(doc);
    doc.transact(() => { text.delete(0, text.length); text.insert(0, version.content); });
    const data = Y.encodeStateAsUpdate(doc, vector);
    await db.$transaction([
      db.documentVersion.create({ data: { documentId: id, actorId, content: previous, reason: "before-restore" } }),
      db.documentUpdate.create({ data: { documentId: id, actorId, data: new Uint8Array(data) } }),
      db.documentVersion.create({ data: { documentId: id, actorId, content: version.content, reason: "restore" } }),
      db.collabDocument.update({ where: { id }, data: { updatedAt: new Date() } }),
      db.auditLog.create({ data: { actorId, targetId: id, action: `document.restore:${versionId}` } }),
    ]);
    return version;
  } finally { doc.destroy(); }
}
