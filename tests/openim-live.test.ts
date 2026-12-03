import { expect, it } from "vitest";

it.skipIf(process.env.OPENIM_LIVE_TEST !== "1")("真实 OpenIM 注册、用户凭证、双客户端 WebSocket 投递", async () => {
  const { default: env } = await import("@next/env");
  env.loadEnvConfig(process.cwd());
  const { createOpenIMSession, deliverOpenIMEvent } = await import("../lib/openim-server");
  const users = [{ id: "chatIntegrationProbeA", name: "接入验证 A" }, { id: "chatIntegrationProbeB", name: "接入验证 B" }];
  const sessions = await Promise.all(users.map(createOpenIMSession));
  const marker = `openim-probe-${crypto.randomUUID()}`;
  const sockets: WebSocket[] = [];
  try {
    const received = await Promise.all(sessions.map(async session => {
      const url = new URL("/msg_gateway", session.wsAddr);
      url.search = new URLSearchParams({ sendID: session.userID, token: session.token, platformID: "5", operationID: crypto.randomUUID(), isMsgResp: "false", isBackground: "false" }).toString();
      const socket = new WebSocket(url); sockets.push(socket);
      socket.binaryType = "arraybuffer";
      const delivered = new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("OpenIM delivery timeout")), 15000);
        socket.addEventListener("message", event => {
          const text = typeof event.data === "string" ? event.data : new TextDecoder().decode(event.data);
          let decoded = "";
          try { decoded = Buffer.from(JSON.parse(text).data || "", "base64").toString(); } catch { /* Not a JSON frame. */ }
          // Go/Gob frames contain the protobuf payload directly; JSON frames base64-encode it.
          if (text.includes(marker) || decoded.includes(marker)) { clearTimeout(timer); resolve(text); }
        });
        socket.addEventListener("error", () => { clearTimeout(timer); reject(new Error("OpenIM WebSocket error")); });
      });
      // Attach a handler immediately; connection failure must not leak an unhandled rejection.
      void delivered.catch(() => undefined);
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("OpenIM connection timeout")), 10000);
        socket.addEventListener("open", () => { clearTimeout(timer); resolve(); }, { once: true });
        socket.addEventListener("error", (event) => { clearTimeout(timer); reject(new Error("OpenIM connection failed: " + (event as ErrorEvent).message)); }, { once: true });
      });
      return { delivered };
    }));
    // WebSocket open precedes propagation into the push workers' online-user cache.
    await new Promise(resolve => setTimeout(resolve, 3000));
    const receipts = await deliverOpenIMEvent(users, { type: "message", conversationId: "integration-probe", text: marker });
    expect(receipts).toHaveLength(2);
    expect(receipts.every(receipt => Boolean(receipt.serverMsgID))).toBe(true);
    const frames = await Promise.all(received.map(item => item.delivered));
    expect(frames).toHaveLength(2);
  } finally { sockets.forEach(socket => socket.close()); }
}, 45000);
