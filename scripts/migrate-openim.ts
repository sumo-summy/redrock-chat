import env from "@next/env";
import { mkdirSync, readFileSync, existsSync, writeFileSync, renameSync, openSync, closeSync, unlinkSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
env.loadEnvConfig(root);
const { db } = await import("../lib/db");
const { ensureOpenIMUser, openIMAdminCall } = await import("../lib/openim-server");
const directory = resolve(root, "data/openim-migration");
mkdirSync(directory, { recursive: true });
const journalPath = resolve(directory, "journal.json");
type Entry = { state: "pending" | "done"; result?: unknown };
const journal: Record<string, Entry> = existsSync(journalPath) ? JSON.parse(readFileSync(journalPath, "utf8")) : {};
function save() { writeFileSync(`${journalPath}.tmp`, JSON.stringify(journal, null, 2)); renameSync(`${journalPath}.tmp`, journalPath); }
async function once(key: string, action: () => Promise<unknown>) {
  if (journal[key]?.state === "done") return;
  if (journal[key]?.state === "pending") throw new Error(`上次写入结果不确定：${key}。请核对 OpenIM 后再处理 journal，禁止盲目重试。`);
  journal[key] = { state: "pending" }; save();
  const result = await action();
  journal[key] = { state: "done", result }; save();
}
let lock: number | undefined;
try {
  lock = openSync(resolve(directory, "migration.lock"), "wx");
  const databaseURL = new URL(process.env.DATABASE_URL!);
  const target = { api: process.env.OPENIM_API_URL, database: `${databaseURL.hostname}:${databaseURL.port}${databaseURL.pathname}` };
  if (journal.__target && JSON.stringify(journal.__target.result) !== JSON.stringify(target)) throw new Error("迁移日志属于不同数据库或 OpenIM 地址，请停止并核对配置。");
  if (process.argv.includes("--apply") && !journal.__target) { journal.__target = { state: "done", result: target }; save(); }
  const snapshot = await db.$transaction(async tx => ({
    users: await tx.user.findMany({ select: { id: true, name: true, image: true } }),
    contacts: await tx.contact.findMany(), blocks: await tx.block.findMany(),
    conversations: await tx.conversation.findMany({ include: { members: true, messages: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], include: { attachments: true } } } }),
  }), { isolationLevel: "RepeatableRead" });
  const counts = { users: snapshot.users.length, contacts: snapshot.contacts.length, conversations: snapshot.conversations.length, messages: snapshot.conversations.reduce((n,c)=>n+c.messages.length,0) };
  console.log(JSON.stringify({ mode: process.argv.includes("--apply") ? "apply" : "plan", ...counts }));
  if (process.argv.includes("--apply")) {
    const snapshotPath = resolve(directory, `source-${Date.now()}.json`);
    writeFileSync(snapshotPath, JSON.stringify(snapshot, null, 2), { flag: "wx" });
    console.log(`源数据快照：${snapshotPath}`);
    for (const user of snapshot.users) await once(`user:${user.id}`, () => ensureOpenIMUser(user));
    for (const contact of snapshot.contacts) {
      if (contact.status !== "ACCEPTED") continue;
      await once(`friend:${contact.id}`, () => openIMAdminCall("/friend/import_friend", { ownerUserID: contact.requesterId, friendUserIDs: [contact.recipientId] }));
    }
    for (const block of snapshot.blocks) await once(`block:${block.blockerId}:${block.blockedId}`, () => openIMAdminCall("/friend/add_black", { ownerUserID: block.blockerId, blackUserID: block.blockedId }));
    for (const conversation of snapshot.conversations) {
      const groupID = `legacy${conversation.id}`;
      if (conversation.kind === "GROUP") {
        const owner = conversation.members.find(m=>m.role==="OWNER");
        if (!owner) throw new Error(`群 ${conversation.id} 缺少群主`);
        await once(`group:${conversation.id}`, () => openIMAdminCall("/group/create_group", {
          ownerUserID: owner.userId,
          adminUserIDs: conversation.members.filter(m=>m.role==="ADMIN").map(m=>m.userId),
          memberUserIDs: conversation.members.filter(m=>m.role==="MEMBER").map(m=>m.userId),
          groupInfo: { groupID, groupName: conversation.name, notification: conversation.announcement, groupType: 2, ex: JSON.stringify({ legacyConversationID: conversation.id }) },
          sendMessage: false,
        }));
      }
      for (const message of conversation.messages) {
        const sender = snapshot.users.find(u=>u.id===message.senderId);
        if (!sender) throw new Error("原消息发送者缺失");
        const recvID = conversation.kind === "GROUP" ? "" : conversation.members.find(m=>m.userId!==sender.id)?.userId;
        if (recvID === undefined) throw new Error("旧私聊缺少另一位成员");
        const text = message.deletedAt ? "[历史消息已撤回]" : `${message.text}${message.attachments.length ? "\n[历史附件请在「旧记录」中查看]" : ""}`;
        await once(`message:${message.id}`, () => openIMAdminCall("/msg/send_msg", {
          sendID: sender.id, recvID, groupID: conversation.kind==="GROUP"?groupID:"", senderNickname: sender.name, senderFaceURL: "", senderPlatformID: 10,
          content: { content: text || "[历史消息]" }, contentType: 101, sessionType: conversation.kind==="GROUP"?3:1,
          sendTime: message.createdAt.getTime(), notOfflinePush: true, isOnlineOnly: false, ex: JSON.stringify({ legacyMessageID: message.id }),
        }));
      }
    }
    console.log("迁移完成；源数据库未删除。旧引用、附件、收藏及回应保留在只读旧记录中。历史未读状态以 OpenIM 同步结果为准。");
  }
} finally {
  await db.$disconnect();
  if (lock !== undefined) { closeSync(lock); unlinkSync(resolve(directory, "migration.lock")); }
}
