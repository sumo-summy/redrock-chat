import { z } from "zod";
import { api, json, limit, readBody, requireUser } from "@/lib/http";
import { createConversationSummary } from "@/lib/ai-summary";

// Summarizes text supplied by the authenticated SDK client; never queries another
// user's OpenIM history with an administrator token.
const input = z.object({ title: z.string().max(100), messages: z.array(z.object({
  id: z.string().max(128), text: z.string().max(500), createdAt: z.string().datetime(), sender: z.object({ name: z.string().max(100) }),
})).min(1).max(120) });
export const POST = api(async request => {
  const user = await requireUser(request); limit(user.id);
  const body = input.parse(await readBody(request));
  const result = await createConversationSummary(body.title, body.messages, `openim-client:${user.id}`);
  return json({ ...result, notice: [result.notice, "仅分析当前设备提供的已加载文字消息；不代表完整历史。"].filter(Boolean).join(" ") });
});
