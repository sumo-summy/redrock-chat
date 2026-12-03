export function documentMessage(message: { contentType?: number; customElem?: { data?: string } }) {
  if (message.contentType !== 110) return null;
  try {
    const data = JSON.parse(message.customElem?.data || "");
    if (data.app !== "collab-documents" || data.version !== 1 || typeof data.documentId !== "string" || data.documentId.length > 200 || !data.documentId) return null;
    return { id: data.documentId as string, commentId: typeof data.commentId === "string" ? data.commentId as string : undefined, mentions: Array.isArray(data.mentions) ? data.mentions.filter((id: unknown) => typeof id === "string") as string[] : [] };
  } catch { return null; }
}
export function legacyDocumentMessage(text: string) {
  if (!text.startsWith("[协作文档] /?document=")) return null;
  const params = new URLSearchParams(text.slice("[协作文档] /?".length));
  const id = params.get("document");
  return id ? { id, commentId: params.get("comment") || undefined } : null;
}
