import { db } from "./db";
import { documentDb } from "./document-db";
import { nativeOpenIM } from "./chat-mode";
import { HttpError, membership } from "./http";
import { openIMAdminCall } from "./openim-server";

export type DocumentMember = { id: string; name: string; image?: string | null; role: number; imOnline?: boolean };
export async function withDocumentOnlineStatus(members: DocumentMember[]) {
  if (!nativeOpenIM()) return members;
  try {
    const statuses = new Map<string, boolean>();
    for (let offset = 0; offset < members.length; offset += 100) {
      const response = await openIMAdminCall<{ userID: string; status: number }[]>("/user/get_users_online_status", { userIDs: members.slice(offset, offset + 100).map(m => m.id) });
      // The upstream response can include connection tokens. Only keep ID and status.
      response.forEach(s => statuses.set(s.userID, s.status === 1));
    }
    return members.map(m => ({ ...m, imOnline: statuses.get(m.id) }));
  } catch { return members; }
}
export async function documentGroups(userId: string) {
  if (nativeOpenIM()) {
    const all: { id: string; name: string }[] = [];
    for (let pageNumber = 1; ; pageNumber++) {
      const result = await openIMAdminCall<{ groups?: { groupID: string; groupName: string }[] }>("/group/get_joined_group_list", { fromUserID: userId, pagination: { pageNumber, showNumber: 100 } });
      const groups = result.groups || [];
      all.push(...groups.map(g => ({ id: g.groupID, name: g.groupName })));
      if (groups.length < 100) return all;
    }
  }
  const result = await db.member.findMany({ where: { userId, conversation: { kind: "GROUP" } }, include: { conversation: true } });
  return result.map(m => ({ id: m.conversationId, name: m.conversation.name }));
}
export async function documentRole(userId: string, groupId: string) {
  if (nativeOpenIM()) {
    const result = await openIMAdminCall<{ members?: { userID: string; roleLevel: number }[] }>("/group/get_group_members_info", { groupID: groupId, userIDs: [userId] });
    const member = result.members?.find(m => m.userID === userId);
    if (!member) throw new HttpError(403, "你不是此群成员");
    return member.roleLevel;
  }
  const member = await membership(userId, groupId);
  if (member.conversation.kind !== "GROUP") throw new HttpError(403, "仅群聊支持协作文档");
  return member.role === "OWNER" ? 100 : member.role === "ADMIN" ? 60 : 20;
}
export async function documentMembers(groupId: string): Promise<DocumentMember[]> {
  if (nativeOpenIM()) {
    const all: DocumentMember[] = [];
    for (let pageNumber = 1; ; pageNumber++) {
      const result = await openIMAdminCall<{ members?: { userID: string; nickname: string; faceURL: string; roleLevel: number }[] }>("/group/get_group_member_list", { groupID: groupId, pagination: { pageNumber, showNumber: 100 }, filter: 0 });
      const members = result.members || [];
      all.push(...members.map(m => ({ id: m.userID, name: m.nickname, image: m.faceURL, role: m.roleLevel })));
      if (members.length < 100) return all;
    }
  }
  const result = await db.member.findMany({ where: { conversationId: groupId }, include: { user: true } });
  return result.map(m => ({ id: m.userId, name: m.user.name, image: m.user.image, role: m.role === "OWNER" ? 100 : m.role === "ADMIN" ? 60 : 20 }));
}
export async function documentAccess(userId: string, id: string, owner = false) {
  const document = await documentDb.collabDocument.findUnique({ where: { id } });
  if (!document) throw new HttpError(404, "文档不存在");
  const role = await documentRole(userId, document.groupId);
  if (document.deletedAt) throw new HttpError(410, "文档已删除");
  if (owner && role < 60) throw new HttpError(403, "仅群主和管理员可管理文档");
  return { document, role };
}
