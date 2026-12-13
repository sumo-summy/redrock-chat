"use client";

import Link from "next/link";
import { ArrowUp, ChatCircle, List, Plus, SignOut, SquaresFour, Stop, X } from "@phosphor-icons/react/dist/ssr";
import { useEffect, useRef, useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import AuthScreen from "@/components/auth-screen";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { readSse, type AiChat, type AiEvent, type AiTurn } from "@/lib/ai-stream";
import { authClient } from "@/lib/auth-client";
import { initialChatState, useAiChat } from "./store";

const endpoint = "/api/ai/chats";

async function responseError(response: Response) {
  const body = await response.json().catch(() => null);
  return new Error(body?.error || "请求失败，请重试。");
}

function saveLocation(id?: string) {
  history.replaceState(null, "", id ? `/?chat=${encodeURIComponent(id)}` : "/");
}

export default function AiChatPage({ initialId }: { initialId?: string }) {
  const { data, error, isPending } = authClient.useSession();
  if (isPending || error) return <main className="grid min-h-dvh place-items-center" role="status">{error ? "无法读取登录状态，请刷新后重试。" : "正在读取登录状态…"}</main>;
  if (!data?.user) return <AuthScreen />;
  return <AiWorkspace key={data.user.id} initialId={initialId} name={data.user.name} />;
}

function AiWorkspace({ initialId, name }: { initialId?: string; name: string }) {
  const chats = useAiChat(state => state.chats);
  const current = useAiChat(state => state.current);
  const turns = useAiChat(state => state.turns);
  const loading = useAiChat(state => state.loading);
  const streaming = useAiChat(state => state.streaming);
  const error = useAiChat(state => state.error);
  const [draft, setDraft] = useState("");
  const [navOpen, setNavOpen] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const currentLoad = useRef<AbortController | null>(null);
  const currentStream = useRef<AbortController | null>(null);
  const following = useRef(true);
  const last = turns.at(-1);

  async function openChat(id: string) {
    currentLoad.current?.abort();
    const load = new AbortController();
    currentLoad.current = load;
    useAiChat.setState({ loading: true, error: "" });
    try {
      const response = await fetch(`${endpoint}?id=${encodeURIComponent(id)}`, { signal: load.signal });
      if (!response.ok) throw await responseError(response);
      const data = await response.json() as { chat: AiChat; turns: AiTurn[] };
      if (load.signal.aborted) return;
      following.current = true;
      useAiChat.setState({ current: data.chat, turns: data.turns });
      saveLocation(data.chat.id);
      setDraft("");
      setNavOpen(false);
    } catch (cause) {
      if (!load.signal.aborted) useAiChat.setState({ error: (cause as Error).message });
    } finally {
      if (currentLoad.current === load) {
        currentLoad.current = null;
        useAiChat.setState({ loading: false });
      }
    }
  }

  useEffect(() => {
    useAiChat.setState(initialChatState);
    const boot = new AbortController();
    void (async () => {
      try {
        const response = await fetch(endpoint, { signal: boot.signal });
        if (!response.ok) throw await responseError(response);
        const history = await response.json() as AiChat[];
        if (!boot.signal.aborted) useAiChat.setState(state => ({
          chats: [...state.chats, ...history.filter(chat => !state.chats.some(existing => existing.id === chat.id))].slice(0, 50),
        }));
      } catch (cause) {
        if (!boot.signal.aborted) useAiChat.setState({ error: (cause as Error).message });
      }
    })();
    if (initialId) void openChat(initialId);
    return () => {
      boot.abort();
      currentLoad.current?.abort();
      currentLoad.current = null;
      currentStream.current?.abort();
      currentStream.current = null;
    };
  }, [initialId]);

  useEffect(() => {
    if (following.current && feed.current) feed.current.scrollTop = feed.current.scrollHeight;
  }, [turns, current?.id]);

  function newChat() {
    if (currentStream.current) return;
    currentLoad.current?.abort();
    currentLoad.current = null;
    useAiChat.setState({ current: null, turns: [], error: "", loading: false });
    saveLocation();
    setDraft("");
    setNavOpen(false);
    input.current?.focus();
  }

  async function submit(action: "send" | "retry") {
    const { current: session, loading: opening } = useAiChat.getState();
    if (currentStream.current || opening || (action === "send" && !draft.trim())) return;
    const chatId = session?.id || crypto.randomUUID();
    const controller = new AbortController();
    currentStream.current = controller;
    following.current = true;
    useAiChat.setState({ streaming: true, error: "" });
    let frame = 0;
    let buffer = "";
    let activeId: string | undefined;
    let finished = false;
    const flush = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      const text = buffer;
      buffer = "";
      if (text && activeId && currentStream.current === controller) {
        useAiChat.setState(state => ({
          turns: state.turns.map(turn => turn.id === activeId ? { ...turn, answer: turn.answer + text } : turn),
        }));
      }
    };
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "send" ? { action, chatId, question: draft.trim() } : { action, chatId }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) throw await responseError(response);
      for await (const packet of readSse(response.body)) {
        const event = JSON.parse(packet) as AiEvent;
        if (event.type === "start") {
          activeId = event.turn.id;
          useAiChat.setState(state => ({
            current: event.chat,
            chats: [event.chat, ...state.chats.filter(chat => chat.id !== event.chat.id)].slice(0, 50),
            turns: [...state.turns.filter(turn => turn.id !== event.turn.id), event.turn].slice(-50),
          }));
          saveLocation(event.chat.id);
          if (action === "send") setDraft("");
        } else if (event.type === "delta") {
          buffer += event.text;
          if (!frame) frame = requestAnimationFrame(flush);
        } else if (event.type === "finish") {
          flush();
          finished = true;
          useAiChat.setState(state => ({
            turns: state.turns.map(turn => turn.id === event.turn.id ? event.turn : turn),
            error: event.error || "",
          }));
        }
      }
      if (!finished) throw new Error("连接意外中断，可以重试。");
    } catch (cause) {
      flush();
      if (currentStream.current === controller) {
        useAiChat.setState(state => ({
          error: controller.signal.aborted ? "" : (cause as Error).message,
          turns: state.turns.map(turn => turn.id === activeId
            ? { ...turn, status: controller.signal.aborted ? "STOPPED" : "FAILED" } : turn),
        }));
      }
    } finally {
      if (currentStream.current === controller) {
        currentStream.current = null;
        useAiChat.setState({ streaming: false });
      }
    }
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit("send");
  }

  return <main className="ai-shell">
    {navOpen && <button type="button" aria-label="关闭会话侧栏" className="ai-mobile-overlay" onClick={() => setNavOpen(false)} />}
    <aside id="ai-history" className={`ai-sidebar flex flex-col gap-4 ${navOpen ? "ai-sidebar-open" : ""}`} aria-label="会话侧栏">
      <div className="flex items-center justify-between gap-2">
        <div className="ai-brand flex items-center gap-2"><ChatCircle aria-hidden="true" size={21} weight="fill" />RedRockChat</div>
        <Button variant="ghost" size="icon" className="ai-mobile-control" aria-label="关闭侧栏" onClick={() => setNavOpen(false)}><X size={18} /></Button>
      </div>
      <Button variant="outline" className="justify-start" disabled={streaming} onClick={newChat}><Plus size={18} />新对话</Button>
      <section className="ai-history min-h-0 flex-1 overflow-y-auto" aria-labelledby="ai-history-heading">
        <h2 id="ai-history-heading">历史会话</h2>
        {chats.length === 0 ? <p>发送第一条消息后，会话会保存在这里。</p> : chats.map(chat =>
          <Button key={chat.id} variant="ghost" title={chat.title} disabled={streaming || loading}
            aria-current={current?.id === chat.id ? "page" : undefined}
            className="ai-history-link w-full justify-start" onClick={() => void openChat(chat.id)}>
            <span className="truncate">{chat.title}</span>
          </Button>
        )}
      </section>
      <div className="ai-sidebar-footer grid gap-2">
        <Button asChild variant="ghost" className="justify-start"><Link href="/workspace"><SquaresFour size={18} />团队工作区</Link></Button>
        <div className="flex items-center justify-between gap-2 px-3">
          <span className="truncate text-sm">{name}</span>
          <Button variant="ghost" size="icon" aria-label="退出登录" onClick={() => void authClient.signOut().then(result => {
            if (result.error) throw new Error(result.error.message);
            location.assign("/");
          }).catch(() => useAiChat.setState({ error: "退出失败，请重试。" }))}><SignOut size={18} /></Button>
        </div>
      </div>
    </aside>
    <section className="ai-main">
      <header className="ai-topbar flex items-center gap-3">
        <Button variant="ghost" size="icon" className="ai-mobile-control" aria-label="打开会话侧栏" aria-expanded={navOpen} aria-controls="ai-history" onClick={() => setNavOpen(true)}><List size={22} /></Button>
        <span className="truncate">{current?.title || "AI 对话"}</span>
      </header>
      <div ref={feed} className="ai-feed" aria-label="对话内容" onScroll={event => {
        const el = event.currentTarget;
        following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      }}>
        <div className="ai-content">
          {loading ? <p role="status">正在加载会话…</p> : turns.length === 0 ? <div className="ai-empty">
            <h1>今天想聊什么？</h1>
            <p>提一个问题，或从一个想法开始。</p>
          </div> : turns.map(turn => <article className="ai-turn" key={turn.id}>
            <p className="ai-question">{turn.question}</p>
            <div className="ai-answer">
              <div className="ai-speaker">AI</div>
              {turn.answer ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{turn.answer}</ReactMarkdown> : turn.status === "GENERATING" ? <p role="status">正在生成回复…</p> : null}
              {turn.status === "STOPPED" && <p className="ai-tone">已停止生成</p>}
              {turn.status === "FAILED" && <p className="ai-tone">回复未完成</p>}
              {turn.id === last?.id && (turn.status === "STOPPED" || turn.status === "FAILED") &&
                <Button variant="outline" disabled={streaming || loading} onClick={() => void submit("retry")}>重试回复</Button>}
            </div>
          </article>)}
        </div>
      </div>
      <footer className="ai-composer">
        <div className="ai-content">
          {error && <p role="alert" className="ai-error">{error}</p>}
          {streaming && <span className="sr-only" role="status">正在生成回复</span>}
          <form className="ai-form flex items-end gap-3" onSubmit={send}>
            <Textarea ref={input} aria-label="输入消息" placeholder="输入你的问题…" rows={2} maxLength={4000}
              value={draft} onChange={event => setDraft(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                  event.preventDefault();
                  void submit("send");
                }
              }} />
            {streaming ? <Button key="stop" size="icon" type="button" aria-label="停止生成" onClick={() => currentStream.current?.abort()}><Stop size={20} weight="fill" /></Button>
              : <Button key="send" size="icon" type="submit" aria-label="发送消息" disabled={loading || !draft.trim()}><ArrowUp size={21} weight="bold" /></Button>}
          </form>
        </div>
      </footer>
    </section>
  </main>;
}
