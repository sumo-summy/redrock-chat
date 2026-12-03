import { auth } from "./auth";
import { db } from "./db";
import { ZodError } from "zod";
import { logger } from "./logger";
import { BodyTooLargeError, readLimitedBytes } from "./request-body";
export { logger } from "./logger";
export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export async function requireUser(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) throw new HttpError(401, "请先登录");
  return session.user;
}
export function checkOrigin(request: Request) {
  if (["GET", "HEAD"].includes(request.method)) return;
  const origin = request.headers.get("origin");
  if (origin !== (process.env.BETTER_AUTH_URL || "http://127.0.0.1:3000")) throw new HttpError(403, "请求来源不被允许");
}
export async function readBody(request: Request) {
  if (!request.headers.get("content-type")?.includes("application/json")) throw new HttpError(415, "请提交 JSON");
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "缺少请求内容");
  let size = 0; const chunks: Uint8Array[] = [];
  while (true) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > 16000) { await reader.cancel(); throw new HttpError(413, "请求过大"); } chunks.push(value); }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { throw new HttpError(400, "JSON 格式不正确"); }
}
export async function membership(userId: string, conversationId: string) {
  const member = await db.member.findUnique({ where: { conversationId_userId: { conversationId, userId } }, include: { conversation: true } });
  if (!member) throw new HttpError(403, "你不是此会话成员");
  return member;
}
export async function readUploadForm(request: Request, maxBytes: number) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data;")) throw new HttpError(415, "请提交文件表单");
  try {
    const bytes = await readLimitedBytes(request, maxBytes);
    return await new Response(new Uint8Array(bytes), { headers: { "Content-Type": request.headers.get("content-type")! } }).formData();
  } catch (error) {
    if (error instanceof BodyTooLargeError) throw new HttpError(413, "上传内容过大");
    throw new HttpError(400, "文件表单格式不正确");
  }
}
export function json(data: unknown, status = 200) { return Response.json(data, { status, headers: { "Cache-Control": "no-store" } }); }
export function api(handler: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    const requestId = crypto.randomUUID();
    try { checkOrigin(request); const response = await handler(request); response.headers.set("X-Request-ID", requestId); return response; }
    catch (error) {
      const status = error instanceof HttpError ? error.status : error instanceof ZodError ? 400 : 500;
      const message = error instanceof HttpError ? error.message : error instanceof ZodError ? error.issues[0]?.message || "输入不正确" : "服务暂时不可用，请稍后重试";
      if (status === 500) logger.error({ requestId, err: error }, "api_failure");
      const response = json({ error: message, requestId }, status);
      response.headers.set("X-Request-ID", requestId);
      return response;
    }
  };
}
const buckets = new Map<string, { count: number; until: number }>();
export function limit(userId: string) {
  const now = Date.now();
  if (buckets.size > 10000) for (const [key, value] of buckets) if (value.until < now) buckets.delete(key);
  const entry = buckets.get(userId);
  if (!entry || entry.until < now) { buckets.set(userId, { count: 1, until: now + 60000 }); return; }
  if (++entry.count > 90) throw new HttpError(429, "操作太频繁，请稍后再试");
}
