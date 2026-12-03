import type { ReactNode } from "react";
import type { Message } from "../lib/types";
import { startsMessageGroup } from "../lib/message-group";
import Avatar from "./avatar";

type MessageFrameProps = {
  message: Message;
  previous?: Message;
  own: boolean;
  group: boolean;
  searching: boolean;
  children: ReactNode;
};

export default function MessageFrame({ message, previous, own, group, searching, children }: MessageFrameProps) {
  const start = searching || startsMessageGroup(message, previous);
  return <article
    className={`chat-message ${own ? "own" : ""} ${group ? "has-identity" : ""} ${start ? "group-start" : "group-continuation"}`}
    aria-label={`${message.sender.name}的消息`}
  >
    {group && <div className="message-avatar-slot" aria-hidden="true">
      {start && <Avatar name={message.sender.name} image={message.sender.image} className="message-avatar"/>}
    </div>}
    <div className="message-stack">
      {group && start && <strong className="message-sender" title={message.sender.name}>{message.sender.name}</strong>}
      {children}
    </div>
  </article>;
}
