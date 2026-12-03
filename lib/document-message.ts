import { nativeOpenIM } from "./chat-mode";
import { openIMAdminCall } from "./openim-server";
import { db } from "./db";
import { publishToUsers } from "./realtime";
import { HttpError } from "./http";

export async function sendDocumentMessage(user: { id: string; name: string; image?: string | null }, groupId: string, documentId: string, commentId?: string, mentions: string[] = [], reshare = false) {
  const data = { app: "collab-documents", version: 1, documentId, ...(commentId ? { commentId, mentions } : {}) };
  if (nativeOpenIM()) {
    await openIMAdminCall("/msg/send_msg", {
      sendID: user.id, recvID: "", groupID: groupId, senderNickname: user.name, senderFaceURL: user.image ? new URL(user.image, process.env.BETTER_AUTH_URL || "http://127.0.0.1:3000").href : "", senderPlatformID: 5,
      content: { data: JSON.stringify(data), description: commentId ? "文档评论提及" : "协作文档", extension: "" },
      contentType: 110, sessionType: 3, isOnlineOnly: false, notOfflinePush: false, sendTime: Date.now(),
    });
  } else {
    const text = `[协作文档] /?document=${encodeURIComponent(documentId)}${commentId ? `&comment=${encodeURIComponent(commentId)}` : ""}`;
    const members = await db.$transaction(async tx => {
      const members = await tx.member.findMany({ where: { conversationId: groupId }, select: { userId: true } });
      if (!members.some(member => member.userId === user.id)) throw new HttpError(403, "你不是此群成员");
      const message = await tx.message.create({ data: { conversationId: groupId, senderId: user.id, clientId: `document:${documentId}:${reshare ? crypto.randomUUID() : commentId || "create"}`, text } });
      await tx.conversation.update({ where: { id: groupId }, data: { updatedAt: message.createdAt } });
      return members;
    });
    await publishToUsers(members.map(member => member.userId), { type: "message", conversationId: groupId, userId: user.id, userName: user.name, text: "分享了一份文档" });
  }
}
