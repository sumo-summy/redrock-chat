import type { Message } from "./types";

type GroupMessage = Pick<Message, "senderId" | "createdAt">;

export function startsMessageGroup(message: GroupMessage, previous?: GroupMessage) {
  return !previous || previous.senderId !== message.senderId ||
    new Date(previous.createdAt).toDateString() !== new Date(message.createdAt).toDateString();
}
