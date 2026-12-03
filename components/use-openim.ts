"use client";
import { useEffect, useRef, useState } from "react";
import type { getSDK, MessageItem, WSEvent } from "@openim/wasm-client-sdk";
import type { RealtimeEvent } from "../lib/realtime";
import { decodeOpenIMEvent } from "../lib/openim-event";

type SDK = ReturnType<typeof getSDK>;
export type OpenIMConnection = "unconfigured" | "connecting" | "connected" | "fallback" | "signed-out";
let runtimePromise: Promise<void> | undefined;
let lifecycle: Promise<unknown> = Promise.resolve();

function loadRuntime() {
  if ((window as unknown as { Go?: unknown }).Go) return Promise.resolve();
  if (!runtimePromise) runtimePromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/openim/wasm_exec.js";
    script.onload = () => resolve();
    script.onerror = () => { script.remove(); runtimePromise = undefined; reject(new Error("OpenIM runtime failed")); };
    document.head.appendChild(script);
  });
  return runtimePromise;
}

export function useOpenIM(userId: string | undefined, onEvent: (event: RealtimeEvent) => void) {
  const [state, setState] = useState<OpenIMConnection>("unconfigured");
  const eventRef = useRef(onEvent); eventRef.current = onEvent;
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let sdk: SDK | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let connectionTimeout: ReturnType<typeof setTimeout> | undefined;
    let dispose: (() => void) | undefined;
    let attempting = false;
    const abort = new AbortController();
    const schedule = () => {
      if (cancelled) return;
      setState("fallback");
      if (!retry) retry = setTimeout(() => { retry = undefined; enqueue(); }, 30000);
    };
    async function connect() {
      if (cancelled || attempting) return;
      attempting = true;
      try {
        setState("connecting");
        dispose?.(); dispose = undefined;
        if (sdk) await sdk.logout().catch(() => undefined);
        const response = await fetch("/api/openim/session", { method: "POST", signal: AbortSignal.any([abort.signal, AbortSignal.timeout(45000)]), cache: "no-store" });
        if (!response.ok) throw new Error("OpenIM session unavailable");
        const session = await response.json();
        if (cancelled) return;
        if (!session.configured) { setState("unconfigured"); return; }
        await loadRuntime();
        const { getSDK, SdkEvent } = await import("@openim/wasm-client-sdk");
        if (cancelled) return;
        sdk = getSDK({ coreWasmPath: "/openim/openIM.wasm", sqlWasmPath: "/openim/sql-wasm.wasm" });
        const receive = ({ data }: WSEvent<MessageItem[]>) => {
          if (cancelled) return;
          for (const message of data || []) {
            const event = decodeOpenIMEvent(message, session.notificationSender);
            if (event) eventRef.current(event);
          }
        };
        const connected = () => {
          if (cancelled) return;
          clearTimeout(connectionTimeout); clearTimeout(retry); retry = undefined;
          setState("connected");
          eventRef.current({ type: "conversation" });
          eventRef.current({ type: "message" });
        };
        const kicked = () => { clearTimeout(retry); retry = undefined; clearTimeout(connectionTimeout); if (!cancelled) setState("signed-out"); };
        const connecting = () => { if (!cancelled) setState("connecting"); };
        sdk.on(SdkEvent.OnRecvNewMessages, receive);
        sdk.on(SdkEvent.OnConnectSuccess, connected);
        sdk.on(SdkEvent.OnConnectFailed, schedule);
        sdk.on(SdkEvent.OnConnecting, connecting);
        sdk.on(SdkEvent.OnUserTokenExpired, schedule);
        sdk.on(SdkEvent.OnUserTokenInvalid, schedule);
        sdk.on(SdkEvent.OnKickedOffline, kicked);
        dispose = () => {
          sdk?.off(SdkEvent.OnRecvNewMessages, receive);
          sdk?.off(SdkEvent.OnConnectSuccess, connected);
          sdk?.off(SdkEvent.OnConnectFailed, schedule);
          sdk?.off(SdkEvent.OnConnecting, connecting);
          sdk?.off(SdkEvent.OnUserTokenExpired, schedule);
          sdk?.off(SdkEvent.OnUserTokenInvalid, schedule);
          sdk?.off(SdkEvent.OnKickedOffline, kicked);
        };
        connectionTimeout = setTimeout(schedule, 20000);
        await sdk.login({ userID: session.userID, token: session.token, platformID: session.platformID, apiAddr: session.apiAddr, wsAddr: session.wsAddr, logLevel: 2, isLogStandardOutput: false });
      } catch { schedule(); }
      finally { attempting = false; }
    }
    function enqueue() { lifecycle = lifecycle.catch(() => undefined).then(connect); }
    enqueue();
    return () => {
      cancelled = true; abort.abort(); clearTimeout(retry); clearTimeout(connectionTimeout);
      lifecycle = lifecycle.catch(() => undefined).then(async () => { dispose?.(); await sdk?.logout().catch(() => undefined); });
    };
  }, [userId]);
  return state;
}
