import { expect, it } from "vitest";
import type { MessageItem } from "@openim/wasm-client-sdk";
import { mergeMessages, messageText, safeMediaURL } from "../lib/native-message";
it("历史同步去重并用服务器状态覆盖本地消息", () => {
  const message = { clientMsgID: "a", sendTime: 10, seq: 1, isRead: false } as MessageItem;
  const result = mergeMessages([message], [{ ...message, isRead: true }, { ...message, clientMsgID: "b", sendTime: 9 }]);
  expect(result.map(item => item.clientMsgID)).toEqual(["b","a"]);
  expect(result[1].isRead).toBe(true);
});
it("撤回消息不展示残留正文，附件拒绝可执行 URL", () => {
  expect(messageText({ contentType:2101,textElem:{content:"secret"} } as MessageItem)).toBe("一条消息已撤回");
  expect(safeMediaURL("javascript:alert(1)")).toBeUndefined();
  expect(safeMediaURL("http://127.0.0.1/file")).toBe("http://127.0.0.1/file");
});
