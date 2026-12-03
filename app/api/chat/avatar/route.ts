import { db } from "@/lib/db";
import { api, HttpError, json, limit, readUploadForm, requireUser } from "@/lib/http";
import { avatarMimeTypes, removeUpload, saveUpload } from "@/lib/uploads";
import { syncSavedProfile } from "@/lib/profile-sync";
import { openIMConfigured } from "@/lib/openim-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = api(async request => {
  const user = await requireUser(request);
  limit(user.id);
  const form = await readUploadForm(request, 3 * 1024 * 1024);
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "请选择头像图片");
  let saved: Awaited<ReturnType<typeof saveUpload>>;
  try { saved = await saveUpload(file, "avatars", 2 * 1024 * 1024, avatarMimeTypes); }
  catch (error) { throw new HttpError(400, (error as Error).message); }
  const image = `/api/chat/avatars/${saved.storedName}`;
  const previous = await db.user.findUnique({ where: { id: user.id }, select: { image: true } });
  try { await db.user.update({ where: { id: user.id }, data: { image } }); }
  catch (error) { await removeUpload("avatars", saved.storedName); throw error; }
  const oldName = previous?.image?.startsWith("/api/chat/avatars/") ? previous.image.split("/").at(-1) : undefined;
  const notice = await syncSavedProfile(user.id);
  // OpenIM historical messages may still contain the previous avatar URL.
  if (oldName && !openIMConfigured()) await removeUpload("avatars", oldName);
  return json({ image, notice });
});
