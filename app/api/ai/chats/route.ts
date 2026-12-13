import { z } from "zod";
import { db } from "@/lib/db";
import { api, HttpError, json, limit, logger, readBody, requireUser } from "@/lib/http";
import { aiProvider, streamAnswer } from "@/lib/ai-provider";
import { type AiEvent, type AiTurn } from "@/lib/ai-stream";

export const runtime = "nodejs";
const chatSelect = { id: true, title: true, updatedAt: true } as const;
const turnSelect = { id: true, question: true, answer: true, status: true } as const;
const recentFirst = [{ createdAt: "desc" }, { id: "desc" }] as const;
const payload = z.discriminatedUnion("action", [
  z.object({ action: z.literal("send"), chatId: z.string().uuid(), question: z.string().trim().min(1).max(4000) }),
  z.object({ action: z.literal("retry"), chatId: z.string().uuid() }),
]);

export const GET = api(async request => {
  const user = await requireUser(request);
  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    return json(await db.aiChat.findMany({
      where: { userId: user.id }, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], take: 50, select: chatSelect,
    }));
  }
  const chat = await db.aiChat.findFirst({
    where: { id, userId: user.id },
    select: { ...chatSelect, generationExpiresAt: true, turns: { select: turnSelect, orderBy: [...recentFirst], take: 50 } },
  });
  if (!chat) throw new HttpError(404, "找不到这个会话");
  const { turns, generationExpiresAt, ...metadata } = chat;
  const running = generationExpiresAt && generationExpiresAt > new Date();
  return json({ chat: metadata, turns: turns.reverse().map(turn =>
    turn.status === "GENERATING" && !running ? { ...turn, status: "FAILED" } : turn
  ) });
});

export const POST = api(async request => {
  const user = await requireUser(request);
  const input = payload.parse(await readBody(request));
  limit(`ai-chat:${user.id}`);
  const provider = aiProvider();
  const generationId = crypto.randomUUID();
  const now = new Date();
  const expires = new Date(now.getTime() + 140_000);
  const started = await db.$transaction(async tx => {
    let chat = await tx.aiChat.findFirst({ where: { id: input.chatId, userId: user.id }, select: chatSelect });
    if (!chat && input.action === "send") {
      const inserted = await tx.aiChat.createMany({
        data: [{ id: input.chatId, userId: user.id, title: Array.from(input.question.replace(/\s+/g, " ")).slice(0, 28).join("") }],
        skipDuplicates: true,
      });
      if (!inserted.count) throw new HttpError(404, "找不到这个会话，请新建对话");
      chat = await tx.aiChat.findUniqueOrThrow({ where: { id: input.chatId }, select: chatSelect });
    }
    if (!chat) throw new HttpError(404, "找不到这个会话");
    const lock = await tx.aiChat.updateMany({
      where: { id: chat.id, userId: user.id, OR: [{ generationId: null }, { generationExpiresAt: { lte: now } }] },
      data: { generationId, generationExpiresAt: expires },
    });
    if (!lock.count) throw new HttpError(409, "这段会话正在生成，请稍后重试");
    await tx.aiTurn.updateMany({ where: { chatId: chat.id, status: "GENERATING" }, data: { status: "FAILED" } });
    let turn;
    if (input.action === "send") {
      turn = await tx.aiTurn.create({ data: { chatId: chat.id, question: input.question }, select: turnSelect });
    } else {
      const last = await tx.aiTurn.findFirst({ where: { chatId: chat.id }, orderBy: [...recentFirst], select: turnSelect });
      if (!last || last.status === "COMPLETE") throw new HttpError(409, "没有可重试的回复");
      turn = await tx.aiTurn.update({ where: { id: last.id }, data: { status: "GENERATING", answer: "" }, select: turnSelect });
    }
    const history = await tx.aiTurn.findMany({
      where: { chatId: chat.id, status: "COMPLETE" }, orderBy: [...recentFirst], take: 12,
      select: { question: true, answer: true },
    });
    return { chat, turn, history: history.reverse() };
  });

  const stop = new AbortController();
  const signal = AbortSignal.any([request.signal, stop.signal, AbortSignal.timeout(120_000)]);
  const encoder = new TextEncoder();
  const chat = { ...started.chat, updatedAt: now.toISOString() };
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let answer = "";
      let status: AiTurn["status"] = "COMPLETE";
      let error: string | undefined;
      const emit = (event: AiEvent) => {
        if (stop.signal.aborted) return;
        try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)); }
        catch { stop.abort(); }
      };
      emit({ type: "start", chat, turn: started.turn });
      try {
        const history = started.history.flatMap(turn => [
          { role: "user" as const, content: turn.question },
          { role: "assistant" as const, content: turn.answer.slice(0, 4000) },
        ]);
        for await (const text of streamAnswer(provider, [...history, { role: "user", content: started.turn.question }], signal)) {
          signal.throwIfAborted();
          if (answer.length + text.length > 50_000) throw new Error("回复超过长度限制，可以重试或缩小问题范围。");
          answer += text;
          emit({ type: "delta", text });
        }
        if (!answer.trim()) throw new Error("模型没有返回文字，可以重试。");
      } catch (cause) {
        status = stop.signal.aborted || request.signal.aborted ? "STOPPED" : "FAILED";
        if (status === "FAILED") {
          error = signal.aborted ? "模型响应超时，可以重试。"
            : cause instanceof Error && /^模型|^回复/.test(cause.message) ? cause.message : "生成失败，可以重试。";
        }
      }
      let turn: AiTurn = { ...started.turn, answer, status };
      try {
        await db.$transaction(async tx => {
          const released = await tx.aiChat.updateMany({
            where: { id: chat.id, generationId }, data: { generationId: null, generationExpiresAt: null },
          });
          if (!released.count) return;
          turn = await tx.aiTurn.update({ where: { id: turn.id }, data: { answer, status }, select: turnSelect });
        });
      } catch {
        logger.error({ chatId: chat.id }, "ai_chat_save_failed");
        error = "回复保存失败，稍后打开会话可以重试。";
        turn = { ...turn, status: "FAILED" };
      }
      emit({ type: "finish", turn, error });
      try { controller.close(); } catch { /* The browser closed the stream. */ }
    },
    cancel() { stop.abort(); },
  });
  return new Response(stream, { headers: {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store, no-transform",
    "X-Accel-Buffering": "no",
  } });
});
