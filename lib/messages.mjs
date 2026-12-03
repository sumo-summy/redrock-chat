// 只在服务端使用：SQLite 是一个保存在磁盘上的数据库文件。
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";

export function openMessageStore(filename) {
  mkdirSync(dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename, { timeout: 5000 });

  // 建表只在第一次运行时生效，不会清空已有记录。
  // seq 是数据库生成的序号；id 是前端生成的唯一消息标识。
  db.exec(`
    CREATE TABLE IF NOT EXISTS messages (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      senderId TEXT NOT NULL,
      nickname TEXT NOT NULL CHECK(length(nickname) BETWEEN 1 AND 12),
      text TEXT NOT NULL CHECK(length(text) BETWEEN 1 AND 500),
      createdAt INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // 数据库身份也保存到磁盘，重启服务不会改变它。
  db.prepare("INSERT INTO settings (key, value) VALUES ('instanceId', ?) ON CONFLICT(key) DO NOTHING")
    .run(randomUUID());
  const instanceId = db.prepare("SELECT value FROM settings WHERE key = 'instanceId'").get().value;

  return {
    getSnapshot() {
      // DESC：新消息优先；LIMIT：最多读取 100 条。旧记录仍留在数据库。
      const rows = db.prepare("SELECT * FROM messages ORDER BY seq DESC LIMIT 100").all();
      const version = rows[0]?.seq ?? 0;
      // 聊天页面按从旧到新的顺序显示；内部序号无需暴露给页面。
      const messages = rows.reverse().map(({ seq, ...message }) => message);
      return { messages, version, instanceId };
    },

    saveMessage(message) {
      // ? 是参数占位符。用户输入作为数据传入，不拼接进 SQL。
      // UNIQUE + ON CONFLICT 保证同一个消息 ID 不会写入两次。
      const result = db.prepare(`
        INSERT INTO messages (id, senderId, nickname, text, createdAt)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(id) DO NOTHING
      `).run(message.id, message.senderId, message.nickname, message.text, Date.now());

      if (result.changes === 0) {
        const existing = db.prepare("SELECT * FROM messages WHERE id = ?").get(message.id);
        if (existing.senderId !== message.senderId || existing.nickname !== message.nickname || existing.text !== message.text) {
          const error = new Error("消息 ID 已被其他内容使用，请刷新页面后重试。");
          error.code = "MESSAGE_CONFLICT";
          throw error;
        }
      }
      return result.changes > 0;
    },

    close() { db.close(); },
  };
}

// 按需打开一次连接；globalThis 避免开发时热更新反复打开数据库。
export function getMessageStore() {
  if (!globalThis.simpleChatDatabase) {
    const filename = resolve(process.env.CHAT_DB_PATH || "data/chat.sqlite");
    globalThis.simpleChatDatabase = openMessageStore(filename);
  }
  return globalThis.simpleChatDatabase;
}
