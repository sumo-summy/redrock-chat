"use client"; // 旧学习版保留，不参与新版路由。

import { useEffect, useRef, useState } from "react";

export default function ChatPage() {
  // 1. useState 保存会影响页面显示的数据。
  const [nickname, setNickname] = useState("");
  const [user, setUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const messageList = useRef(null);
  const input = useRef(null);
  const version = useRef(-1);
  const serverInstance = useRef(null);
  const pendingMessage = useRef(null);

  // 多个请求可能先后返回。版本号保证较旧的数据不会覆盖较新的数据。
  function showMessages(data) {
    if (data.instanceId !== serverInstance.current || data.version > version.current) {
      serverInstance.current = data.instanceId;
      version.current = data.version;
      setMessages(data.messages);
    }
  }

  // 2. 进入房间后，每秒从后端获取消息。这种方式叫“轮询”。
  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    let timer;

    async function loadMessages() {
      try {
        const response = await fetch("/api/messages", {
          cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
        });
        if (!response.ok) throw new Error("获取消息失败");
        const data = await response.json();
        if (!controller.signal.aborted) {
          showMessages(data);
          setConnected(true);
        }
      } catch {
        if (!controller.signal.aborted) setConnected(false);
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(loadMessages, 1000);
      }
    }

    loadMessages();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [user]);

  // 有新消息时，滚动到聊天记录底部。
  useEffect(() => {
    const list = messageList.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages]);

  // 3. 昵称只是本地演示身份，不是注册或账号登录。
  function joinRoom(event) {
    event.preventDefault();
    if (!nickname.trim()) return;
    version.current = -1;
    setUser({ id: crypto.randomUUID(), nickname: nickname.trim() });
  }

  // 4. 点击发送后，把消息交给后端。成功才清空输入框。
  async function sendMessage(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setError("");

    // 发送失败后重试同样的内容，会沿用 ID，避免保存两遍。
    if (pendingMessage.current?.text !== text) {
      pendingMessage.current = {
        id: crypto.randomUUID(), senderId: user.id, nickname: user.nickname, text,
      };
    }
    try {
      const response = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pendingMessage.current),
        signal: AbortSignal.timeout(10000),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "发送失败");
      showMessages(data);
      setDraft("");
      pendingMessage.current = null;
    } catch (err) {
      setError(err.name === "TimeoutError" ? "发送超时，内容已保留，请重试。" : `${err.message || "发送失败"} 内容已保留。`);
    } finally {
      setSending(false);
      input.current?.focus();
    }
  }

  // 5. JSX 描述页面长什么样。还没进入房间时，先显示昵称表单。
  if (!user) {
    return (
      <main className="welcome">
        <section className="welcome-card">
          <span className="logo" aria-hidden="true">聊</span>
          <p className="eyebrow">NEXT.JS · 第一个聊天版本</p>
          <h1>一起聊。</h1>
          <p className="intro">取个昵称，发出你的第一条消息。</p>
          <form onSubmit={joinRoom} className="join-form">
            <label htmlFor="nickname">你的昵称</label>
            <input id="nickname" value={nickname} onChange={(event) => setNickname(event.target.value)} placeholder="例如：小林" maxLength={12} autoComplete="off" required />
            <button disabled={!nickname.trim()}>进入公共聊天室 <span aria-hidden="true">→</span></button>
          </form>
          <div className="try-note"><strong>一个人也能试</strong><p>打开两个窗口，用不同昵称加入，互相发送消息。</p></div>
          <p className="fine-print">本地学习版 · 无需注册 · 未接入 OpenIM 或 AI</p>
        </section>
      </main>
    );
  }

  return (
    <main className="chat-shell">
      <aside className="sidebar">
        <div className="brand"><span className="logo small">聊</span> 一起聊</div>
        <p className="section-label">聊天室</p>
        <div className="room-item"><span className="hash">#</span><div><strong>公共聊天室</strong><p>从一句你好开始</p></div><span className="room-dot" /></div>
        <div className="sidebar-tip"><strong>试着和另一个窗口聊聊</strong><p>在另一个窗口打开同一网址，输入不同昵称，即可接收这里的消息。</p></div>
        <div className="profile"><span className="user-avatar">{user.nickname.slice(0, 1)}</span><div><strong>{user.nickname}</strong><p>当前昵称 · 刷新可重选</p></div></div>
      </aside>
      <section className="chat-room" aria-label="公共聊天室">
        <header className="chat-header"><div><h1><span>#</span> 公共聊天室</h1><p>所有进入这个房间的人都能看到消息</p></div><span className={`status ${connected ? "online" : ""}`} role="status">{connected ? "已连接" : "正在连接…"}</span></header>
        <div className="notice">学习版：每秒同步 · 显示最近 100 条 · 消息已保存到本地数据库</div>
        <div className="messages" ref={messageList} role="log" aria-label="聊天记录" aria-live="polite">
          {messages.length === 0 && <div className="empty"><span className="empty-icon">#</span><h2>这里还很安静</h2><p>发一句“你好”，开始这段对话吧。</p></div>}
          {messages.map((message) => (
            <div key={message.id} className={`message ${message.senderId === user.id ? "mine" : ""}`}>
              <div className="message-meta"><strong>{message.nickname}{message.senderId === user.id ? "（我）" : ""}</strong><time>{new Date(message.createdAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}</time></div>
              <div className="bubble">{message.text}</div>
            </div>
          ))}
        </div>
        <footer className="composer">
          {error && <p className="error" role="alert">{error}</p>}
          <form onSubmit={sendMessage}>
            <label htmlFor="message" className="sr-only">消息内容</label>
            <input id="message" ref={input} value={draft} onChange={(event) => setDraft(event.target.value)} readOnly={sending} maxLength={500} placeholder="说点什么…" autoComplete="off" />
            <button disabled={!draft.trim() || sending}>{sending ? "发送中…" : "发送 ↑"}</button>
          </form>
          <div className="composer-hint"><span>Enter 发送 · 纯文字，简单一点</span><span>{draft.length} / 500</span></div>
        </footer>
      </section>
    </main>
  );
}
