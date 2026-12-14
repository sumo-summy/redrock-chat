"use client";

import { Knowledge } from './knowledge';
import Link from "next/link";
import { ArrowUp, ChatCircle, List, MagnifyingGlass, Plus, SignOut, SquaresFour, Stop, X } from "@phosphor-icons/react/dist/ssr";
import { memo, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import AuthScreen from "@/components/auth-screen";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { readSse, type AiChat, type AiEvent, type AiTurn } from "@/lib/ai-stream";
import { authClient } from "@/lib/auth-client";
import { createChatStore, initialChatState } from "./store";
import { ChatActions, CopyAnswer } from "./chat-actions";

const endpoint = "/api/ai/chats";
type Detail = { chat: AiChat; turns: AiTurn[]; hasOlder: boolean };

const Answer = memo(function Answer({ text }: { text: string }) {
  return <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
    img: ({ alt, src }) => typeof src === "string" && src
      ? <a href={src} target="_blank" rel="noreferrer">{alt || "查看图片"}</a> : <span>{alt}</span>,
    a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>,
  }}>{text}</ReactMarkdown>;
});

function mergeChats(existing: AiChat[], page: AiChat[]) {
  const ids = new Set(existing.map(chat => chat.id));
  return [...existing, ...page.filter(chat => !ids.has(chat.id))];
}

async function responseError(response: Response) {
  const body = await response.json().catch(() => null);
  return new Error(body?.error || "请求失败，请重试。");
}

function saveLocation(id?: string) {
  history.replaceState(null, "", id ? `/?chat=${encodeURIComponent(id)}` : "/");
}

type PageProps = { initialId?: string; configured: boolean };

export default function AiChatPage({ initialId, configured }: PageProps) {
  const { data, error, isPending } = authClient.useSession();
  if (isPending || error) return <main className="grid min-h-dvh place-items-center" role="status">{error ? "无法读取登录状态，请刷新后重试。" : "正在读取登录状态…"}</main>;
  if (!data?.user) return <AuthScreen />;
  return <AiWorkspace key={data.user.id} initialId={initialId} configured={configured} name={data.user.name} />;
}

function AiWorkspace({ initialId, name, configured }: PageProps & { name: string }) {
  const [useAiChat] = useState(createChatStore);
  const chats = useAiChat(state => state.chats);
  const current = useAiChat(state => state.current);
  const turns = useAiChat(state => state.turns);
  const loading = useAiChat(state => state.loading);
  const streaming = useAiChat(state => state.streaming);
  const error = useAiChat(state => state.error);
  const [draft, setDraft] = useState("");
  const [navOpen, setNavOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [moreChats, setMoreChats] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);
  const [paging, setPaging] = useState(false);
  const drafts = useRef(new Map<string, string>());
  const scrollAnchor = useRef<number | null>(null);
  const menu = useRef<HTMLButtonElement>(null);
  const closeMenu = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const currentLoad = useRef<AbortController | null>(null);
  const currentStream = useRef<AbortController | null>(null);
  const following = useRef(true);
  const last = turns.at(-1);
  const pending = last?.status === "GENERATING";
  const filtered = chats.filter(chat => chat.title.toLowerCase().includes(query.trim().toLowerCase()));

  function changeDraft(value: string, id = current?.id || "") {
    if (value) drafts.current.set(id, value);
    else drafts.current.delete(id);
    setDraft(value);
  }

  async function openChat(id: string) {
    currentLoad.current?.abort();
    const load = new AbortController();
    currentLoad.current = load;
    useAiChat.setState({ loading: true, error: "" });
    try {
      const response = await fetch(`${endpoint}?id=${encodeURIComponent(id)}`, { signal: load.signal });
      if (!response.ok) throw await responseError(response);
      const data = await response.json() as Detail;
      if (load.signal.aborted) return;
      following.current = true;
      useAiChat.setState({ current: data.chat, turns: data.turns });
      saveLocation(data.chat.id);
      setHasOlder(data.hasOlder);
      setDraft(drafts.current.get(data.chat.id) || "");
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
        if (boot.signal.aborted) return;
        setMoreChats(history.length === 50);
        useAiChat.setState(state => ({ chats: mergeChats(state.chats, history) }));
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

  useLayoutEffect(() => {
    const el = feed.current;
    if (!el) return;
    if (scrollAnchor.current !== null) {
      el.scrollTop = el.scrollHeight - scrollAnchor.current;
      scrollAnchor.current = null;
    } else if (following.current) el.scrollTop = el.scrollHeight;
  }, [turns, current?.id]);

  useEffect(() => {
    if (!navOpen) return;
    closeMenu.current?.focus();
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNavOpen(false);
        requestAnimationFrame(() => menu.current?.focus());
      }
    };
    const wide = window.matchMedia("(min-width: 721px)");
    const close = () => { if (wide.matches) setNavOpen(false); };
    wide.addEventListener("change", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("keydown", escape);
      wide.removeEventListener("change", close);
    };
  }, [navOpen]);

  // A refresh or another tab can leave the last turn running on the server.
  useEffect(() => {
    if (!pending || streaming || !current || loading) return;
    const id = current.id;
    const check = new AbortController();
    let timer: number;
    async function refresh() {
      try {
        const response = await fetch(`${endpoint}?id=${id}`, { signal: check.signal });
        if (response.status === 401 || response.status === 404) {
          if (!check.signal.aborted) useAiChat.setState({ error: "当前会话已不可用，请重新登录或打开其他会话。" });
          return;
        }
        if (!response.ok) throw await responseError(response);
        const { turns: recent, hasOlder: older } = await response.json() as Detail;
        if (check.signal.aborted) return;
        if (recent.at(-1)?.id !== last?.id) {
          setHasOlder(older);
          useAiChat.setState({ turns: recent, error: "" });
          return;
        }
        const saved = recent.find(turn => turn.id === last?.id);
        if (saved && saved.status !== "GENERATING") {
          useAiChat.setState(state => ({ turns: state.turns.map(turn => turn.id === saved.id ? saved : turn), error: "" }));
          return;
        }
      } catch (cause) {
        if (check.signal.aborted) return;
        useAiChat.setState({ error: (cause as Error).message });
      }
      timer = window.setTimeout(refresh, 3000);
    }
    timer = window.setTimeout(refresh, 1500);
    return () => { check.abort(); window.clearTimeout(timer); };
  }, [current, last?.id, pending, streaming, loading, useAiChat]);

  async function loadMore(history: boolean) {
    if (paging || loading || streaming) return;
    const before = history ? chats.at(-1)?.id : turns[0]?.id;
    if (!before) return;
    setPaging(true);
    try {
      const response = await fetch(`${endpoint}?before=${before}${history ? "" : "&id=" + current?.id}`);
      if (!response.ok) throw await responseError(response);
      if (history) {
        const batch = await response.json() as AiChat[];
        setMoreChats(batch.length === 50);
        useAiChat.setState(state => ({ chats: mergeChats(state.chats, batch) }));
      } else {
        const data = await response.json() as Detail;
        if (useAiChat.getState().current?.id !== data.chat.id) return;
        if (feed.current) scrollAnchor.current = feed.current.scrollHeight - feed.current.scrollTop;
        setHasOlder(data.hasOlder);
        useAiChat.setState(state => ({ turns: [...data.turns, ...state.turns] }));
      }
    } catch (cause) { useAiChat.setState({ error: (cause as Error).message }); }
    finally { setPaging(false); }
  }

  async function changeChat(title: string | null) {
    if (!current) return;
    const id = current.id;
    const response = title === null
      ? await fetch(`${endpoint}?id=${id}`, { method: "DELETE" })
      : await fetch(endpoint, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, title }) });
    if (!response.ok) throw await responseError(response);
    if (title === null) {
      drafts.current.delete(id);
      useAiChat.setState(state => ({ chats: state.chats.filter(chat => chat.id !== id) }));
      newChat();
    } else {
      const chat = await response.json() as AiChat;
      useAiChat.setState(state => ({ current: chat, chats: mergeChats([chat], state.chats) }));
    }
    setQuery("");
  }

  function newChat() {
    if (currentStream.current) return;
    currentLoad.current?.abort();
    currentLoad.current = null;
    useAiChat.setState({ current: null, turns: [], error: "", loading: false });
    saveLocation();
    setHasOlder(false);
    setDraft(drafts.current.get("") || "");
    setQuery("");
    setNavOpen(false);
    requestAnimationFrame(() => input.current?.focus());
  }

  async function submit(action: "send" | "retry") {
    const { current: session, loading: opening } = useAiChat.getState();
    if (!configured || currentStream.current || opening || pending || paging || (action === "send" && !draft.trim())) return;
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
        if (currentStream.current !== controller || controller.signal.aborted) break;
        const event = JSON.parse(packet) as AiEvent;
        if (event.type === "start") {
          activeId = event.turn.id;
          useAiChat.setState(state => ({
            current: event.chat,
            chats: mergeChats([event.chat], state.chats),
            turns: [...state.turns.filter(turn => turn.id !== event.turn.id), event.turn],
          }));
          saveLocation(event.chat.id);
          if (action === "send") {
            const next = drafts.current.get(session?.id || "");
            drafts.current.delete(session?.id || "");
            changeDraft(next && next !== draft ? next : "", event.chat.id);
            setQuery("");
          }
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
        <Button ref={closeMenu} variant="ghost" size="icon" className="ai-mobile-control" aria-label="关闭侧栏" onClick={() => setNavOpen(false)}><X size={18} /></Button>
      </div>
      <Button variant="outline" className="justify-start" disabled={streaming} onClick={newChat}><Plus size={18} />新对话</Button>
      {chats.length > 0 && <label className="ai-search">
        <MagnifyingGlass size={16} aria-hidden="true" />
        <input type="search" aria-label="搜索会话" placeholder="搜索会话" value={query} onChange={event => setQuery(event.target.value)} />
      </label>}
      <section className="ai-history min-h-0 flex-1 overflow-y-auto" aria-labelledby="ai-history-heading">
        <h2 id="ai-history-heading">历史会话</h2>
        {chats.length === 0 ? <p>发送消息后，会话会保存在这里。</p> : filtered.length === 0 ? <p>已加载的会话中没有匹配项。</p> : filtered.map(chat =>
          <Button key={chat.id} variant="ghost" title={chat.title} disabled={streaming || loading}
            aria-current={current?.id === chat.id ? "page" : undefined}
            className="ai-history-link w-full justify-start" onClick={() => void openChat(chat.id)}>
            <span className="truncate">{chat.title}</span>
          </Button>
        )}
        {moreChats && <Button variant="ghost" className="w-full" disabled={paging || streaming || loading} onClick={() => void loadMore(true)}>加载更多会话</Button>}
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
    <section className="ai-main" inert={navOpen}>
      <header className="ai-topbar flex items-center gap-3">
        <Button ref={menu} variant="ghost" size="icon" className="ai-mobile-control" aria-label="打开会话侧栏" aria-expanded={navOpen} aria-controls="ai-history" onClick={() => setNavOpen(true)}><List size={22} /></Button>
        <span className="truncate">{current?.title || "AI 对话"}</span>
        <Knowledge />
        {current && <ChatActions key={current.id} chat={current} turns={turns} disabled={loading || streaming || paging || pending} hasOlder={hasOlder} onChange={changeChat} />}
      </header>
      <div ref={feed} className="ai-feed" aria-label="对话内容" onScroll={event => {
        const el = event.currentTarget;
        following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      }}>
        <div className="ai-content">
          {!loading && hasOlder && <Button className="ai-earlier" variant="outline" disabled={streaming || paging} onClick={() => void loadMore(false)}>加载更早的消息</Button>}
          {loading ? <p role="status">正在加载会话…</p> : turns.length === 0 ? <div className="ai-empty">
            <h1>今天想聊什么？</h1>
            <p>从一个问题开始，或选个任务试试。</p>
            <div className="ai-starters">
              {[
                ["整理会议记录", "请将以下会议记录整理为结论、待办事项和待确认的问题。\n\n"],
                ["拆解开发任务", "请帮我把以下需求拆解成开发步骤和验收标准。\n\n"],
                ["润色团队通知", "请帮我将以下内容改写为简短、清楚的团队通知。\n\n"],
              ].map(([label, prompt]) => <Button key={label} variant="outline" onClick={() => {
                changeDraft(prompt + draft);
                input.current?.focus();
              }} disabled={draft.length + prompt.length > 4000}>{label}</Button>)}
            </div>
          </div> : turns.map(turn => <article className="ai-turn" key={turn.id}>
            <p className="ai-question">{turn.question}</p>
            <div className="ai-answer">
              <div className="ai-speaker">AI</div>
              {turn.answer ? <Answer text={turn.answer} /> : turn.status === "GENERATING" ? <p role="status">正在生成回复…</p> : null}
              {turn.status === "STOPPED" && <p className="ai-tone">已停止生成</p>}
              {turn.status === "FAILED" && <p className="ai-tone">回复未完成</p>}
              {turn.answer && turn.status !== "GENERATING" && <CopyAnswer text={turn.answer} />}
              {turn.id === last?.id && (turn.status === "STOPPED" || turn.status === "FAILED") &&
                <Button variant="outline" disabled={!configured || streaming || loading || paging} onClick={() => void submit("retry")}>重试回复</Button>}
            </div>
          </article>)}
        </div>
      </div>
      <footer className="ai-composer">
        <div className="ai-content">
          {error && <p role="alert" className="ai-error">{error}</p>}
          {!configured && <p role="status" className="ai-config-note">AI 服务尚未配置，暂时无法发送。你可以先进入<Link href="/workspace">团队工作区</Link>聊天或编辑文档。</p>}
          {streaming && <span className="sr-only" role="status">正在生成回复</span>}
          <form className="ai-form flex items-end gap-3" onSubmit={send}>
            <Textarea ref={input} aria-label="输入消息" placeholder="输入你的问题…" rows={2} maxLength={4000}
              value={draft} onChange={event => changeDraft(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                  event.preventDefault();
                  void submit("send");
                }
              }} />
            {streaming ? <Button key="stop" size="icon" type="button" aria-label="停止生成" onClick={() => currentStream.current?.abort()}><Stop size={20} weight="fill" /></Button>
              : <Button key="send" size="icon" type="submit" aria-label="发送消息" disabled={!configured || loading || paging || pending || !draft.trim()}><ArrowUp size={21} weight="bold" /></Button>}
          </form>
          <div className="ai-composer-note"><span>Enter 发送，Shift + Enter 换行</span><span>{draft.length} / 4000</span></div>
        </div>
      </footer>
    </section>
  </main>;
}
