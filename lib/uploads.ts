import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";

const mimeExtensions: Record<string, string> = {
  "image/jpeg": ".jpg", "image/png": ".png", "image/gif": ".gif", "image/webp": ".webp",
  "application/pdf": ".pdf", "text/plain": ".txt", "application/zip": ".zip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
};
export const messageMimeTypes = new Set(Object.keys(mimeExtensions));
export const avatarMimeTypes = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);

export async function saveUpload(file: File, folder: "messages" | "avatars", maxBytes: number, allowed: Set<string>) {
  if (!file.size || file.size > maxBytes) throw new Error(`文件大小必须在 1 B 到 ${Math.round(maxBytes / 1024 / 1024)} MB 之间`);
  if (!allowed.has(file.type)) throw new Error("不支持这种文件类型");
  const extension = mimeExtensions[file.type] || extname(file.name).toLowerCase();
  const storedName = `${crypto.randomUUID()}${extension}`;
  // Runtime user files belong on a persistent volume, never in the build trace.
  const directory = join(/*turbopackIgnore: true*/ process.env.CHAT_UPLOAD_DIR || join(process.cwd(), "data", "uploads"), folder);
  await mkdir(/*turbopackIgnore: true*/ directory, { recursive: true });
  await writeFile(/*turbopackIgnore: true*/ join(/*turbopackIgnore: true*/ directory, storedName), new Uint8Array(await file.arrayBuffer()));
  return { storedName, fileName: file.name.replace(/[\\/\0]/g, "_").slice(0, 180) || `file${extension}`, mimeType: file.type, size: file.size };
}

export function readUpload(folder: "messages" | "avatars", storedName: string) {
  if (!/^[a-f0-9-]{36}\.[a-z0-9]+$/i.test(storedName)) throw new Error("文件名无效");
  return readFile(/*turbopackIgnore: true*/ join(/*turbopackIgnore: true*/ process.env.CHAT_UPLOAD_DIR || join(process.cwd(), "data", "uploads"), folder, storedName));
}

export async function removeUpload(folder: "messages" | "avatars", storedName: string) {
  if (!/^[a-f0-9-]{36}\.[a-z0-9]+$/i.test(storedName)) return;
  await unlink(/*turbopackIgnore: true*/ join(/*turbopackIgnore: true*/ process.env.CHAT_UPLOAD_DIR || join(process.cwd(), "data", "uploads"), folder, storedName)).catch(() => undefined);
}

export function contentDisposition(fileName: string, inline: boolean) {
  return `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}
