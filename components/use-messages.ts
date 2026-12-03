"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { request } from "@/lib/client-api";
import { loadMessageWindow, type MessagePage } from "@/lib/message-window";

export function useMessages(conversationId: string, query: string, visible: boolean, connected: boolean, onError: (message: string) => void) {
  const [page, setPage] = useState<MessagePage>({ messages: [], hasMore: false });
  const [loading, setLoading] = useState(false);
  const context = useRef({ visible, connected });
  context.current = { visible, connected };
  const loader = useRef<(older?: boolean) => Promise<void>>(async () => {});

  useEffect(() => {
    let disposed = false;
    let state: MessagePage = { messages: [], hasMore: false };
    let lastRead = "";
    let running: Promise<void> | null = null;
    let refreshAgain = false;
    let timer: ReturnType<typeof setTimeout>;
    const abort = new AbortController();
    setPage(state);
    setLoading(false);

    const load = async (older = false): Promise<void> => {
      if (!conversationId || disposed) return;
      if (running) {
        // An event may arrive after the active request took its snapshot.
        if (!older) refreshAgain = true;
        return running;
      }
      setLoading(true);
      running = (async () => {
        let loadOlder = older;
        do {
          refreshAgain = false;
          const next = await loadMessageWindow(before => request<MessagePage>(
            `conversations/${conversationId}/messages?q=${encodeURIComponent(query)}${before ? `&before=${encodeURIComponent(before)}` : ""}`,
            "GET", undefined, { signal: abort.signal },
          ), state.messages, loadOlder);
          if (disposed) return;
          state = next;
          setPage(next);
          const last = next.messages.at(-1);
          if (!loadOlder && !query && context.current.visible && document.visibilityState === "visible" && last && lastRead !== last.id) {
            await request(`conversations/${conversationId}/read`, "POST", { messageId: last.id }, { signal: abort.signal });
            lastRead = last.id;
          }
          loadOlder = false;
        } while (refreshAgain && !disposed);
      })();
      try { await running; }
      catch (error) { if (!disposed) throw error; }
      finally { running = null; if (!disposed) setLoading(false); }
    };
    loader.current = load;
    const tick = async () => {
      try { await load(); } catch (error) { onError((error as Error).message); }
      if (!disposed) timer = setTimeout(tick, context.current.connected ? 15_000 : 2_000);
    };
    void tick();
    return () => { disposed = true; abort.abort(); clearTimeout(timer); };
  }, [conversationId, query, onError]);

  const loadMessages = useCallback((older = false) => loader.current(older), []);
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") void loadMessages().catch(error => onError(error.message)); };
    if (visible) refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [visible, loadMessages, onError]);
  return { ...page, loading, loadMessages };
}
