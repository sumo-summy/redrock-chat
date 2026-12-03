import { db } from "@/lib/db";
import { api, HttpError, requireUser } from "@/lib/http";
import { contentDisposition, readUpload } from "@/lib/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return api(async innerRequest => {
    const user = await requireUser(innerRequest);
    const { id } = await context.params;
    const attachment = await db.attachment.findUnique({ where: { id }, include: { message: { select: { deletedAt: true, conversation: { select: { members: { where: { userId: user.id }, select: { userId: true } } } } } } } });
    if (!attachment || (attachment.message ? attachment.message.deletedAt || !attachment.message.conversation.members.length : attachment.uploaderId !== user.id)) throw new HttpError(404, "文件不存在或无权访问");
    let bytes: Buffer;
    try { bytes = await readUpload("messages", attachment.storedName); } catch { throw new HttpError(404, "文件不存在"); }
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": attachment.mimeType,
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": contentDisposition(attachment.fileName, attachment.mimeType.startsWith("image/")),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    } });
  })(request);
}
