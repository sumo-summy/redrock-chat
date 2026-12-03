import type { Message } from "./types";

export type MessagePage = { messages: Message[]; hasMore: boolean };
export type FetchMessagePage = (before?: string) => Promise<MessagePage>;

export function compareMessages(a: Pick<Message, "createdAt" | "id">, b: Pick<Message, "createdAt" | "id">) {
  return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

function uniqueMessages(messages: Message[]) {
  return [...new Map(messages.map(message => [message.id, message])).values()].sort(compareMessages);
}

// Refresh the complete visible window, including edits/recalls in older pages.
// Walk back to the old boundary so reconnects with more than 50 new messages do not leave gaps.
export async function loadMessageWindow(fetchPage: FetchMessagePage, previous: Message[], older = false): Promise<MessagePage> {
  if (older && previous.length) {
    const page = await fetchPage(previous[0].id);
    return { messages: uniqueMessages([...previous, ...page.messages]), hasMore: page.hasMore };
  }
  let page = await fetchPage();
  let messages = page.messages;
  const boundary = previous[0];
  while (boundary && page.hasMore && page.messages.length && compareMessages(page.messages[0], boundary) > 0) {
    const cursor = page.messages[0];
    page = await fetchPage(cursor.id);
    if (page.messages.length && compareMessages(page.messages[0], cursor) >= 0) throw new Error("消息分页未前进，请重试");
    messages = [...page.messages, ...messages];
  }
  return { messages: uniqueMessages(messages), hasMore: page.hasMore };
}

export function messageDateLabel(value: string, now = new Date()) {
  const date = new Date(value);
  return date.toDateString() === now.toDateString() ? "今天" : date.toLocaleDateString("zh-CN");
}
