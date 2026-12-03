import { describe, expect, it, vi } from "vitest";
import type { ConversationItem, MessageItem, SelfUserInfo, SdkResponse } from "@openim/wasm-client-sdk";
import { createNativeNotifier } from "../lib/native-notifications";

const message = (id: string, fields: Partial<MessageItem> = {}) => ({ clientMsgID: id, sendID: "friend", senderNickname: "好友", sessionType: 1, contentType: 101, textElem: { content: "新消息" }, ...fields }) as MessageItem;
function setup() {
  const sdk = {
    getSelfUserInfo: vi.fn(async () => ({ data: { globalRecvMsgOpt: 0 } }) as SdkResponse<SelfUserInfo>),
    getOneConversation: vi.fn(async () => ({ data: { recvMsgOpt: 0, showName: "好友" } }) as SdkResponse<ConversationItem>),
  };
  const enabled = vi.fn(() => true), show = vi.fn();
  return { sdk, enabled, show, notify: createNativeNotifier("self", sdk, { enabled, show }) };
}

describe("原生桌面通知", () => {
  it("只提醒一次实时消息，不提醒本人、已读、撤回或桥接消息", async () => {
    const { notify, show } = setup();
    const incoming = message("live");
    await notify([incoming, message("self", { sendID: "self" }), message("read", { isRead: true }), message("revoke", { contentType: 2101 }), message("bridge", { contentType: 110 })], true);
    await notify([incoming], true);
    expect(show).toHaveBeenCalledExactlyOnceWith("好友", { body: "新消息", tag: "openim:self:live" });
  });
  it("离线补收和页面可见时收到的消息不会在重复事件中补弹", async () => {
    const { notify, enabled, show } = setup();
    await notify([message("offline")], false);
    enabled.mockReturnValue(false);
    await notify([message("visible")], true);
    enabled.mockReturnValue(true);
    await notify([message("offline"), message("visible")], true);
    expect(show).not.toHaveBeenCalled();
  });
  it.each([1, 2])("会话接收设置 %s 抑制提醒", async recvMsgOpt => {
    const { notify, sdk, show } = setup();
    sdk.getOneConversation.mockResolvedValue({ data: { recvMsgOpt } } as SdkResponse<ConversationItem>);
    await notify([message("muted", { sessionType: 3, groupID: "group" })], true);
    expect(sdk.getOneConversation).toHaveBeenCalledWith({ sourceID: "group", sessionType: 3 });
    expect(show).not.toHaveBeenCalled();
  });
  it("全局免打扰抑制提醒", async () => {
    const { notify, sdk, show } = setup();
    sdk.getSelfUserInfo.mockResolvedValue({ data: { globalRecvMsgOpt: 2 } } as SdkResponse<SelfUserInfo>);
    await notify([message("muted")], true);
    expect(show).not.toHaveBeenCalled();
  });
  it("异步查询完成后重新检查页面状态，SDK 失败不影响收消息", async () => {
    const { notify, sdk, enabled, show } = setup();
    sdk.getOneConversation.mockImplementationOnce(async () => { enabled.mockReturnValue(false); return { data: { recvMsgOpt: 0 } } as SdkResponse<ConversationItem>; });
    await notify([message("focus")], true);
    expect(show).not.toHaveBeenCalled();
    enabled.mockReturnValue(true);
    sdk.getSelfUserInfo.mockRejectedValue(new Error("offline"));
    await expect(notify([message("failed")], true)).resolves.toBeUndefined();
  });
});
