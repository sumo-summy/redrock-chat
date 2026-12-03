import type { getSDK, MessageItem } from "@openim/wasm-client-sdk";
import { messageText } from "./native-message";
import { documentMessage } from "./document-card";

type NotificationSDK = Pick<ReturnType<typeof getSDK>, "getOneConversation" | "getSelfUserInfo">;
type Environment = { enabled: () => boolean; show: (title: string, options: NotificationOptions) => void };

export function createNativeNotifier(userID: string, sdk: NotificationSDK, environment: Environment) {
  const seen = new Set<string>();
  return async (messages: MessageItem[], live: boolean) => {
    // Remember suppressed events too, so duplicate delivery after focus changes
    // cannot turn an already-read/offline message into a new notification.
    const fresh = messages.filter(message => {
      if (!message.clientMsgID || seen.has(message.clientMsgID)) return false;
      seen.add(message.clientMsgID);
      if (seen.size > 2000) seen.delete(seen.values().next().value!);
      return message.sendID !== userID && message.contentType >= 101 && message.contentType <= 119
        && (message.contentType !== 110 || documentMessage(message)?.mentions.includes(userID)) && !message.isRead;
    });
    if (!live || !fresh.length) return;
    try {
      if (!environment.enabled()) return;
      const self = await sdk.getSelfUserInfo();
      if (self.data.globalRecvMsgOpt !== 0) return;
      for (const message of fresh) {
        if (![1, 3].includes(message.sessionType)) continue;
        const sourceID = message.sessionType === 3 ? message.groupID : message.sendID;
        if (!sourceID) continue;
        const { data: conversation } = await sdk.getOneConversation({
          sourceID, sessionType: message.sessionType,
        });
        if (conversation.recvMsgOpt !== 0 || !environment.enabled()) continue;
        environment.show(message.senderNickname || conversation.showName || "一起聊", {
          body: messageText(message), tag: `openim:${userID}:${message.clientMsgID}`,
        });
      }
    } catch { /* Notifications are optional; failures must not disrupt message sync. */ }
  };
}
