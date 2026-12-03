import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { startsMessageGroup } from "../lib/message-group";
import MessageFrame from "../components/message-frame";
import type { Message } from "../lib/types";

const message = (senderId: string, createdAt = "2026-10-03T09:00:00+08:00") => ({
  senderId, createdAt, sender: { id: senderId, name: senderId, image: null },
}) as Message;

describe("群聊发送者标识", () => {
  it("连续同人只在组首显示头像名称，换人后重新显示", () => {
    const messages = [message("苏"), message("苏"), message("林"), message("苏")];
    const html = messages.map((item, index) => renderToStaticMarkup(createElement(MessageFrame, {
      message: item, previous: messages[index - 1], own: item.senderId === "苏", group: true, searching: false, children: "消息正文",
    }))).join("");
    expect((html.match(/class="message-sender"/g) || [])).toHaveLength(3);
    expect((html.match(/class="avatar\s+message-avatar"/g) || [])).toHaveLength(3);
    expect((html.match(/消息正文/g) || [])).toHaveLength(4);
    expect(html).toContain("group-continuation");
  });

  it("跨日期和历史窗口首条重新显示标识", () => {
    expect(startsMessageGroup(message("苏"))).toBe(true);
    expect(startsMessageGroup(message("苏", "2026-10-04T09:00:00+08:00"), message("苏"))).toBe(true);
    expect(startsMessageGroup(message("苏"), message("苏"))).toBe(false);
  });

  it("搜索结果每条保留身份，私聊不添加群聊标识", () => {
    const props = { message: message("苏"), previous: message("苏"), own: false, searching: true, children: "正文" };
    const search = renderToStaticMarkup(createElement(MessageFrame, { ...props, group: true }));
    expect(search).toContain('class="message-sender"');
    const direct = renderToStaticMarkup(createElement(MessageFrame, { ...props, group: false }));
    expect(direct).not.toContain('class="message-sender"');
    expect(direct).not.toContain('message-avatar-slot');
  });
});
