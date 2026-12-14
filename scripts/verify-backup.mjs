import { PGlite } from "@electric-sql/pglite";
import { existsSync, lstatSync, mkdtempSync, readdirSync, realpathSync } from "node:fs";
import { rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { copyTree } from "./files.mjs";

// Only read completed snapshots created by db:backup. PostgreSQL recovery writes
// its own metadata, so open a private copy, never the backup or the live data.
const root = resolve("backups");
const snapshots = readdirSync(root, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && /^chat-\d{4}-\d{2}-\d{2}T[\d-]+Z$/.test(entry.name))
  .map(entry => entry.name).sort();
const name = process.argv[2] || snapshots.at(-1);
if (!name || !snapshots.includes(name)) throw new Error("没有找到指定的完整快照，请先运行 npm run db:backup。");
const source = join(root, name);
if (!existsSync(join(source, "database", "PG_VERSION"))) throw new Error("快照缺少 PG_VERSION。");

function validFile(folder, file, size) {
  if (!/^[a-f0-9-]{36}\.[a-z0-9]+$/i.test(file)) return false;
  const stat = lstatSync(join(source, "uploads", folder, file), { throwIfNoEntry: false });
  return stat?.isFile() && (size === undefined ? stat.size > 0 : stat.size === size);
}

const work = mkdtempSync(join(root, ".verify-"));
try {
  copyTree(join(source, "database"), work, true);
  const db = new PGlite(work);
  try {
    const attachments = await db.query('SELECT "storedName", size FROM "Attachment"');
    const avatars = await db.query("SELECT image FROM \"User\" WHERE image LIKE '/api/chat/avatars/%'");
    const invalid = attachments.rows.filter(row => !validFile("messages", row.storedName, row.size)).length
      + avatars.rows.filter(row => !validFile("avatars", row.image.split("/").at(-1))).length;
    if (invalid) throw new Error(`发现 ${invalid} 个缺失或大小异常的附件或头像。`);
    await db.query('SELECT 1 FROM "Message" LIMIT 1');
    console.log(`${name} 恢复检查通过。已核对 ${attachments.rows.length} 个附件和 ${avatars.rows.length} 个头像。`);
  } finally { await db.close(); }
} finally {
  if (dirname(realpathSync(work)) !== realpathSync(root) || !lstatSync(work).isDirectory()) {
    throw new Error("临时目录位置异常，保留现场。");
  }
  await rm(work, { recursive: true, maxRetries: 2 });
  if (existsSync(work)) throw new Error("临时副本清理失败，请检查 " + work);
}
