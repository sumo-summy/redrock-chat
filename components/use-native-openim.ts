"use client";
import { useEffect, useState } from "react";
import type { getSDK, SdkEventData, SdkEventEnvelope } from "@openim/wasm-client-sdk";
import { createNativeNotifier } from "@/lib/native-notifications";

export type NativeSDK = ReturnType<typeof getSDK>;
let lifecycle: Promise<unknown> = Promise.resolve();
let runtime: Promise<void> | undefined;
function loadRuntime() {
  if ((window as unknown as { Go?: unknown }).Go) return Promise.resolve();
  return runtime ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script"); script.src = "/openim/wasm_exec.js";
    script.onload = () => resolve();
    script.onerror = () => { runtime = undefined; script.remove(); reject(new Error("无法加载 OpenIM 运行组件")); };
    document.head.appendChild(script);
  });
}

export function useNativeOpenIM(userID: string) {
  const [sdk, setSDK] = useState<NativeSDK>();
  const [status, setStatus] = useState("正在连接 OpenIM");
  const [ready, setReady] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let cancelled = false;
    let client: NativeSDK | undefined;
    const removers: (() => void)[] = [];
    const abort = new AbortController();
    const refresh = () => { if (!cancelled) setRevision(value => value + 1); };
    lifecycle = lifecycle.catch(() => undefined).then(async () => {
      if (cancelled) return;
      try {
        const response = await fetch("/api/openim/session", { method: "POST", signal: AbortSignal.any([abort.signal, AbortSignal.timeout(45000)]) });
        const session = await response.json();
        if (!response.ok || !session.configured) throw new Error(session.error || "请先配置并启动 OpenIM 服务");
        await loadRuntime();
        const { getSDK, SdkEvent } = await import("@openim/wasm-client-sdk");
        if (cancelled) return;
        client = getSDK({ coreWasmPath: "/openim/openIM.wasm", sqlWasmPath: "/openim/sql-wasm.wasm" });
        const on = <E extends typeof SdkEvent[keyof typeof SdkEvent]>(event: E, handler: (data: SdkEventEnvelope<SdkEventData<E>>) => void) => {
          client!.on(event, handler); removers.push(() => client?.off(event, handler));
        };
        let synchronized = false;
        const notify = createNativeNotifier(userID, client, {
          enabled: () => !cancelled && synchronized && document.hidden && typeof Notification !== "undefined"
            && Notification.permission === "granted" && localStorage.getItem("chat-notifications") === "on",
          show: (title, options) => { new Notification(title, options); },
        });
        on(SdkEvent.OnSyncServerStart, () => { synchronized = false; });
        on(SdkEvent.OnSyncServerFinish, () => { synchronized = true; });
        on(SdkEvent.OnRecvNewMessages, event => { void notify(event.data, synchronized); });
        on(SdkEvent.OnRecvOfflineNewMessages, event => { void notify(event.data, false); });
        const connected = () => { if (!cancelled) { setReady(true); setStatus("OpenIM 已连接"); refresh(); } };
        const unavailable = (message: string) => () => { synchronized = false; if (!cancelled) { setReady(false); setStatus(message); } };
        on(SdkEvent.OnConnectSuccess, connected);
        on(SdkEvent.OnConnecting, unavailable("正在重新连接 OpenIM"));
        on(SdkEvent.OnConnectFailed, unavailable("OpenIM 连接失败，请检查服务后重新连接"));
        on(SdkEvent.OnKickedOffline, unavailable("当前账号已在另一设备登录，请重新连接"));
        on(SdkEvent.OnUserTokenExpired, unavailable("OpenIM 凭证已过期，请重新连接"));
        on(SdkEvent.OnUserTokenInvalid, unavailable("OpenIM 凭证无效，请重新连接"));
        for (const event of [SdkEvent.OnRecvNewMessages, SdkEvent.OnRecvOfflineNewMessages, SdkEvent.OnConversationChanged,
          SdkEvent.OnNewConversation, SdkEvent.OnSyncServerFinish, SdkEvent.OnFriendAdded, SdkEvent.OnFriendDeleted,
          SdkEvent.OnFriendApplicationAdded, SdkEvent.OnFriendApplicationAccepted, SdkEvent.OnFriendApplicationRejected,
          SdkEvent.OnFriendInfoChanged, SdkEvent.OnSelfInfoUpdated,
          SdkEvent.OnJoinedGroupAdded, SdkEvent.OnJoinedGroupDeleted, SdkEvent.OnGroupInfoChanged, SdkEvent.OnGroupMemberAdded,
          SdkEvent.OnGroupMemberDeleted, SdkEvent.OnGroupMemberInfoChanged, SdkEvent.OnGroupDismissed, SdkEvent.OnRecvC2CReadReceipt,
          SdkEvent.OnNewRecvMessageRevoked, SdkEvent.OnRecvMessageRevoked, SdkEvent.OnBlackAdded, SdkEvent.OnBlackDeleted]) on(event, refresh);
        await client.login({ ...session, logLevel: 2, isLogStandardOutput: false });
        if (!cancelled) { setSDK(client); connected(); }
      } catch (error) {
        if (!cancelled) { setReady(false); setStatus(error instanceof Error ? error.message : "OpenIM 登录失败，请重新连接"); }
      }
    });
    return () => {
      cancelled = true; abort.abort();
      lifecycle = lifecycle.catch(() => undefined).then(async () => { removers.forEach(remove => remove()); await client?.logout().catch(() => undefined); });
    };
  }, [userID]);
  return { sdk, ready, status, revision };
}
