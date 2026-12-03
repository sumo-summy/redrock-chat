// 接口层：接收 HTTP 请求、验证输入、调用数据库、返回 JSON。
import { getMessageStore } from "../../lib/messages.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET：读取公共聊天室的最近 100 条消息。
export async function GET() {
  try {
    return Response.json(getMessageStore().getSnapshot(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[messages:GET] 数据库读取失败", error);
    return Response.json({ error: "暂时无法读取消息，请稍后重试。" }, { status: 500 });
  }
}

// POST：验证一条消息，再保存到数据库。
export async function POST(request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return Response.json({ error: "请使用 application/json 发送消息。" }, { status: 415 });
  }
  let body;
  try {
    const text = await request.text();
    if (text.length > 4000) {
      return Response.json({ error: "消息太长了。" }, { status: 413 });
    }
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "消息格式不正确。" }, { status: 400 });
  }

  const nickname = typeof body?.nickname === "string" ? body.nickname.trim() : "";
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  const senderId = body?.senderId;
  const id = body?.id;

  if (!nickname || nickname.length > 12 || !text || text.length > 500) {
    return Response.json({ error: "昵称需要 1～12 个字符，消息需要 1～500 个字符。" }, { status: 400 });
  }
  if (typeof senderId !== "string" || senderId.length > 64 || !senderId ||
      typeof id !== "string" || id.length > 64 || !id) {
    return Response.json({ error: "消息标识不正确，请重新进入房间。" }, { status: 400 });
  }

  try {
    const store = getMessageStore();
    const created = store.saveMessage({ id, senderId, nickname, text });
    return Response.json(store.getSnapshot(), {
      status: created ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error.code === "MESSAGE_CONFLICT") {
      return Response.json({ error: error.message }, { status: 409 });
    }
    // 详细错误只写到服务端终端，不把数据库路径等内部信息返回给浏览器。
    console.error("[messages:POST] 数据库写入失败", error);
    return Response.json({ error: "暂时无法保存消息，请稍后重试。" }, { status: 500 });
  }
}
