import { MessageType, SessionType } from "@openim/wasm-client-sdk";

const colors = [
  "#ef5b55",
  "#ef8354",
  "#46a28d",
  "#4e83e6",
  "#8b6edb",
  "#dd6d99",
];

export function mapOpenIMConversation(conversation) {
  return {
    id: conversation.conversationID,
    conversationID: conversation.conversationID,
    conversationType: conversation.conversationType,
    userID: conversation.userID,
    groupID: conversation.groupID,
    type: conversation.conversationType === SessionType.Single ? 1 : 2,
    name: conversation.showName || "未命名会话",
    initials: initialsOf(conversation.showName),
    avatar: conversation.faceURL,
    color: colorFor(conversation.conversationID),
    last:
      getMessageText(parseLatestMessage(conversation.latestMsg)) || "暂无消息",
    time: formatListTime(conversation.latestMsgSendTime),
    unread: conversation.unreadCount || 0,
    subtitle:
      conversation.conversationType === SessionType.Single ? "私聊" : "群聊",
    raw: conversation,
  };
}

export function mapOpenIMMessage(message, selfUserID) {
  const senderName = message.senderNickname || message.sendID || "成员";
  return {
    id: message.clientMsgID,
    clientMsgID: message.clientMsgID,
    self: message.sendID === selfUserID,
    sender: senderName,
    initials: initialsOf(senderName),
    avatar: message.senderFaceUrl,
    color: colorFor(message.sendID || senderName),
    content: getMessageText(message),
    time: formatMessageTime(message.sendTime || message.createTime),
    raw: message,
  };
}

export function findConversationForMessage(conversations, message, selfUserID) {
  if (message.groupID)
    return conversations.find((item) => item.groupID === message.groupID);
  const peerID =
    message.sendID === selfUserID ? message.recvID : message.sendID;
  return conversations.find((item) => item.userID === peerID);
}

function getMessageText(message) {
  if (!message) return "";
  if (message.contentType === MessageType.TextMessage)
    return message.textElem?.content || message.content || "";
  if (message.contentType === MessageType.PictureMessage) return "[图片]";
  if (message.contentType === MessageType.VoiceMessage) return "[语音]";
  if (message.contentType === MessageType.FileMessage) return "[文件]";
  return "[暂不支持的消息]";
}

function parseLatestMessage(value) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return { content: value };
  }
}

function initialsOf(name = "") {
  return name.trim().slice(0, 2) || "聊";
}

function colorFor(value = "") {
  const hash = [...value].reduce(
    (sum, character) => sum + character.charCodeAt(0),
    0,
  );
  return colors[hash % colors.length];
}

function formatListTime(timestamp) {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  const now = new Date();
  if (date.toDateString() === now.toDateString())
    return formatMessageTime(timestamp);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

function formatMessageTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
