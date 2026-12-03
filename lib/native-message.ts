import type { MessageItem } from "@openim/wasm-client-sdk";

export function messageText(message?: MessageItem): string {
  if (!message) return "";
  if (message.contentType === 2101) return "一条消息已撤回";
  return message.textElem?.content || message.quoteElem?.text || message.atTextElem?.text || message.advancedTextElem?.text
    || (message.pictureElem ? "[图片]" : message.fileElem ? `[文件] ${message.fileElem.fileName}` : message.notificationElem ? "会话信息已更新" : message.customElem?.description || "[消息]");
}
export function latestText(serialized: string) { try { return messageText(JSON.parse(serialized)); } catch { return "开始新的对话"; } }
export function mergeMessages(old: MessageItem[], next: MessageItem[]) {
  return [...new Map([...old, ...next].map(message => [message.clientMsgID, message])).values()]
    .sort((a, b) => a.sendTime - b.sendTime || a.seq - b.seq || a.clientMsgID.localeCompare(b.clientMsgID));
}
export function safeMediaURL(value?: string) {
  if (!value) return undefined;
  try { const url = new URL(value); return ["http:", "https:"].includes(url.protocol) ? url.href : undefined; } catch { return undefined; }
}
