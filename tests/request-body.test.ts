import { expect, it, vi } from "vitest";
import { BodyTooLargeError, readLimitedBytes } from "../lib/request-body";

function streamed(chunks: string[], headers: HeadersInit = {}) {
  const cancel = vi.fn();
  const body = new ReadableStream<Uint8Array>({
    pull(controller) { const next = chunks.shift(); if (next === undefined) controller.close(); else controller.enqueue(new TextEncoder().encode(next)); },
    cancel,
  });
  const init: RequestInit & { duplex: string } = { method: "POST", body, headers, duplex: "half" };
  return { request: new Request("http://localhost/upload", init), cancel };
}
it.each([new Headers(), new Headers({ "Content-Length": "1" })])("无长度或虚假长度的分块上传超过限制时中止读取", async headers => {
  const { request, cancel } = streamed(["1234", "5678", "910"], headers);
  await expect(readLimitedBytes(request, 5)).rejects.toBeInstanceOf(BodyTooLargeError);
  expect(cancel).toHaveBeenCalledOnce();
});
it("按实际 UTF-8 字节限制，边界内保留完整内容", async () => {
  const { request } = streamed(["你", "好"]);
  expect(new TextDecoder().decode(await readLimitedBytes(request, 6))).toBe("你好");
  await expect(readLimitedBytes(streamed(["你好"]).request, 5)).rejects.toBeInstanceOf(BodyTooLargeError);
});
