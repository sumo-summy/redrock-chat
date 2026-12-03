import { db } from "@/lib/db";
import { api, HttpError, json, limit, readUploadForm, requireUser } from "@/lib/http";
import { nativeOpenIM } from "@/lib/chat-mode";
import { messageMimeTypes, removeUpload, saveUpload } from "@/lib/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = api(async request => {
  const user = await requireUser(request);
  if (nativeOpenIM()) throw new HttpError(409, "旧聊天数据已归档，请在 OpenIM 聊天中上传附件");
  limit(user.id);
  const form = await readUploadForm(request, 11 * 1024 * 1024);
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "请选择文件");
  let saved: Awaited<ReturnType<typeof saveUpload>>;
  try { saved = await saveUpload(file, "messages", 10 * 1024 * 1024, messageMimeTypes); }
  catch (error) { throw new HttpError(400, (error as Error).message); }
  try {
    return json(await db.attachment.create({ data: { ...saved, uploaderId: user.id }, select: { id: true, fileName: true, mimeType: true, size: true } }), 201);
  } catch (error) {
    await removeUpload("messages", saved.storedName);
    throw error;
  }
});
