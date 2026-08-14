import { Avatar } from "../../components/common/Avatar";
import { Icon } from "../../components/common/Icon";
import { SearchField } from "../../components/common/SearchField";

export function ChatView({
  filteredSessions,
  activeSession,
  activeSessionId,
  messages,
  draft,
  query,
  totalUnread,
  connectionStatus,
  endRef,
  onQueryChange,
  onOpenSession,
  onDraftChange,
  onSendMessage,
  onOpenModal,
}) {
  return (
    <main className="workspace">
      <section className="panel-list sessions-panel">
        <div className="panel-heading">
          <div>
            <h1>消息</h1>
            <p>{totalUnread ? `${totalUnread} 条未读消息` : "所有消息已读"}</p>
          </div>
          <button
            className="round-action"
            onClick={() => onOpenModal("group")}
            title="新建群聊"
          >
            <Icon name="plus" size={19} />
          </button>
        </div>
        <SearchField
          value={query}
          onChange={onQueryChange}
          placeholder="搜索会话"
        />
        <div className="list-scroll">
          {filteredSessions.map((session) => (
            <SessionItem
              key={session.id}
              session={session}
              active={session.id === activeSessionId}
              onClick={() => onOpenSession(session.id)}
            />
          ))}
        </div>
      </section>

      <section className="chat-panel">
        <ChatHeader
          activeSession={activeSession}
          connectionStatus={connectionStatus}
          onOpenModal={onOpenModal}
        />
        <MessageList
          messages={messages[activeSessionId] || []}
          activeSession={activeSession}
          endRef={endRef}
        />
        <MessageComposer
          draft={draft}
          recipient={activeSession.name}
          onDraftChange={onDraftChange}
          onSend={onSendMessage}
        />
      </section>
    </main>
  );
}

function SessionItem({ session, active, onClick }) {
  return (
    <button
      className={`session-item ${active ? "active" : ""}`}
      onClick={onClick}
    >
      <Avatar item={session} />
      <span className="session-copy">
        <strong>{session.name}</strong>
        <em>{session.last}</em>
      </span>
      <span className="session-meta">
        <time>{session.time}</time>
        {session.unread > 0 && (
          <b>{session.unread > 99 ? "99+" : session.unread}</b>
        )}
      </span>
    </button>
  );
}

function ChatHeader({ activeSession, connectionStatus, onOpenModal }) {
  const statusText = {
    mock: activeSession.subtitle,
    connecting: "OpenIM 连接中…",
    connected: activeSession.subtitle,
    error: "OpenIM 连接失败",
    expired: "OpenIM 凭证已过期",
    kicked: "账号已在其他设备登录",
  }[connectionStatus];

  return (
    <header className="chat-header">
      <div className="chat-person">
        <Avatar item={activeSession} />
        <div>
          <h2>{activeSession.name}</h2>
          <p>
            <span
              className={`status-dot ${connectionStatus === "error" || connectionStatus === "expired" || connectionStatus === "kicked" ? "error" : ""}`}
            />
            {statusText}
          </p>
        </div>
      </div>
      <div className="header-actions">
        <button title="历史记录" onClick={() => onOpenModal("history")}>
          <Icon name="history" />
        </button>
        <button title="更多">
          <Icon name="more" />
        </button>
      </div>
    </header>
  );
}

function MessageList({ messages, activeSession, endRef }) {
  return (
    <div className="message-area">
      <div className="date-divider">
        <span>今天</span>
      </div>
      {messages.map((message) => (
        <div
          className={`message-row ${message.self ? "self" : ""}`}
          key={message.id}
        >
          <Avatar item={message} size={34} />
          <div className="message-content">
            {!message.self && activeSession.type === 2 && (
              <span className="sender-name">{message.sender}</span>
            )}
            <div className="bubble">{message.content}</div>
            <time>{message.time}</time>
          </div>
        </div>
      ))}
      <div ref={endRef} />
    </div>
  );
}

function MessageComposer({ draft, recipient, onDraftChange, onSend }) {
  function handleKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      onSend();
    }
  }

  return (
    <div className="composer">
      <div className="composer-tools">
        <button title="表情">
          <Icon name="smile" size={19} />
        </button>
        <span>Enter 发送 · Shift + Enter 换行</span>
      </div>
      <div className="composer-row">
        <textarea
          value={draft}
          onChange={onDraftChange}
          onKeyDown={handleKeyDown}
          placeholder={`发送消息给 ${recipient}`}
          rows="2"
        />
        <button
          className="send-button"
          disabled={!draft.trim()}
          onClick={onSend}
        >
          <Icon name="send" size={18} />
          发送
        </button>
      </div>
    </div>
  );
}
