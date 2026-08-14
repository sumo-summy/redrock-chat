import { useEffect, useMemo, useRef, useState } from "react";
import { AppModal } from "./components/feedback/AppModal";
import { Sidebar } from "./components/layout/Sidebar";
import {
  documents,
  initialMessages,
  initialSessions,
  members,
} from "./data/mockData";
import { LoginView } from "./features/auth/LoginView";
import { useAuth } from "./features/auth/useAuth";
import { ChatView } from "./features/chat/ChatView";
import {
  findConversationForMessage,
  mapOpenIMConversation,
  mapOpenIMMessage,
} from "./features/chat/openimMappers";
import { ContactsView } from "./features/contacts/ContactsView";
import { DocumentsView } from "./features/documents/DocumentsView";
import { ProfileView } from "./features/profile/ProfileView";
import { openIM, SessionType } from "./services/openim";
import { getOpenIMCredentials, isOpenIMEnabled } from "./services/openimConfig";
import "./App.css";

const openIMEnabled = isOpenIMEnabled();

function App() {
  const auth = useAuth();

  if (auth.status !== "authenticated") {
    return (
      <LoginView
        status={auth.status}
        error={auth.error}
        allowAuthBypass={auth.allowAuthBypass}
        onLogin={auth.login}
        onEnterDemo={auth.enterDemo}
      />
    );
  }

  return <WorkspaceApp currentUser={auth.user} onAuthLogout={auth.logout} />;
}

function WorkspaceApp({ currentUser, onAuthLogout }) {
  const [activeModule, setActiveModule] = useState("message");
  const [sessions, setSessions] = useState(initialSessions);
  const [activeSessionId, setActiveSessionId] = useState(101);
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [sessionQuery, setSessionQuery] = useState("");
  const [memberQuery, setMemberQuery] = useState("");
  const [position, setPosition] = useState("全部");
  const [selectedMember, setSelectedMember] = useState(members[0]);
  const [documentQuery, setDocumentQuery] = useState("");
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState("");
  const [connectionStatus, setConnectionStatus] = useState(
    openIMEnabled ? "connecting" : "mock",
  );
  const messageEndRef = useRef(null);
  const sessionsRef = useRef(sessions);

  useEffect(() => {
    sessionsRef.current = sessions;
  }, [sessions]);

  useEffect(() => {
    if (!openIMEnabled) return undefined;

    let disposed = false;

    async function loadConversations() {
      const rawConversations = await openIM.getConversations();
      if (disposed) return;
      const mapped = rawConversations.map(mapOpenIMConversation);
      if (mapped.length > 0) {
        setSessions(mapped);
        setActiveSessionId((current) =>
          mapped.some((item) => item.id === current) ? current : mapped[0].id,
        );
      }
    }

    function mergeConversations(rawConversations) {
      const changed = rawConversations.map(mapOpenIMConversation);
      setSessions((items) => {
        const byID = new Map(items.map((item) => [item.id, item]));
        changed.forEach((item) => byID.set(item.id, item));
        return [...byID.values()].sort(
          (left, right) =>
            (right.raw?.latestMsgSendTime || 0) -
            (left.raw?.latestMsgSendTime || 0),
        );
      });
    }

    async function receiveMessages(rawMessages) {
      let needsConversationRefresh = false;
      rawMessages.forEach((rawMessage) => {
        const conversation = findConversationForMessage(
          sessionsRef.current,
          rawMessage,
          openIM.userID,
        );
        if (!conversation) {
          needsConversationRefresh = true;
          return;
        }

        const message = mapOpenIMMessage(rawMessage, openIM.userID);
        setMessages((items) => ({
          ...items,
          [conversation.id]: appendUnique(items[conversation.id], message),
        }));
      });
      if (needsConversationRefresh) await loadConversations();
    }

    const unsubscribeConnection = openIM.subscribeToConnection((event) => {
      if (disposed) return;
      setConnectionStatus(event.status);
      if (event.error) notify(event.error.message);
    });
    const unsubscribeConversations =
      openIM.subscribeToConversations(mergeConversations);
    const unsubscribeMessages = openIM.subscribeToMessages(receiveMessages);

    openIM
      .connect(getOpenIMCredentials())
      .then(loadConversations)
      .catch((error) => {
        if (!disposed) {
          setConnectionStatus("error");
          notify(error.message);
        }
      });

    return () => {
      disposed = true;
      unsubscribeConnection();
      unsubscribeConversations();
      unsubscribeMessages();
    };
  }, []);

  const activeSession = sessions.find(
    (session) => session.id === activeSessionId,
  );
  const filteredSessions = sessions.filter((session) =>
    `${session.name}${session.last}`
      .toLowerCase()
      .includes(sessionQuery.toLowerCase()),
  );
  const filteredMembers = members.filter(
    (member) =>
      (position === "全部" || member.position === position) &&
      member.name.includes(memberQuery),
  );
  const filteredDocuments = documents.filter((document) =>
    document.title.toLowerCase().includes(documentQuery.toLowerCase()),
  );
  const totalUnread = useMemo(
    () => sessions.reduce((sum, session) => sum + session.unread, 0),
    [sessions],
  );

  function notify(text) {
    setToast(text);
    window.setTimeout(() => setToast(""), 2200);
  }

  async function openSession(sessionId) {
    setActiveSessionId(sessionId);
    setSessions((items) =>
      items.map((session) =>
        session.id === sessionId ? { ...session, unread: 0 } : session,
      ),
    );
    if (!openIMEnabled) return;
    const session = sessionsRef.current.find((item) => item.id === sessionId);
    if (!session?.conversationID) return;
    try {
      const history = await openIM.getHistory(session.conversationID);
      setMessages((items) => ({
        ...items,
        [sessionId]: history.messageList
          .map((message) => mapOpenIMMessage(message, openIM.userID))
          .reverse(),
      }));
      await openIM.markConversationRead(session.conversationID);
    } catch (error) {
      notify(error.message);
    }
  }

  async function sendMessage() {
    const content = draft.trim();
    if (!content) return;

    if (openIMEnabled && activeSession?.raw) {
      try {
        const rawMessage = await openIM.sendText(activeSession.raw, content);
        const message = mapOpenIMMessage(rawMessage, openIM.userID);
        setMessages((items) => ({
          ...items,
          [activeSessionId]: appendUnique(items[activeSessionId], message),
        }));
        setDraft("");
        window.setTimeout(
          () => messageEndRef.current?.scrollIntoView({ behavior: "smooth" }),
          10,
        );
      } catch (error) {
        notify(error.message);
      }
      return;
    }

    const message = {
      id: Date.now(),
      self: true,
      sender: currentUser.name,
      initials: currentUser.initials,
      color: currentUser.color,
      content,
      time: new Date().toLocaleTimeString("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }),
    };

    setMessages((items) => ({
      ...items,
      [activeSessionId]: [...(items[activeSessionId] || []), message],
    }));
    setSessions((items) =>
      items.map((session) =>
        session.id === activeSessionId
          ? { ...session, last: content, time: "刚刚" }
          : session,
      ),
    );
    setDraft("");
    window.setTimeout(
      () => messageEndRef.current?.scrollIntoView({ behavior: "smooth" }),
      10,
    );
    // API: POST /api/v1/sessions/:id/messages, body: { type: 1, content }
    // OpenIM: createTextMessage(content), then sendMessage({ recvID/groupID, message })
  }

  async function startPrivateChat(member) {
    if (openIMEnabled) {
      try {
        const sourceID = String(member.openimUserID || member.id);
        const rawConversation = await openIM.getConversation(
          sourceID,
          SessionType.Single,
        );
        const conversation = mapOpenIMConversation(rawConversation);
        setSessions((items) => [
          conversation,
          ...items.filter((item) => item.id !== conversation.id),
        ]);
        setActiveSessionId(conversation.id);
        setActiveModule("message");
        return;
      } catch (error) {
        notify(error.message);
        return;
      }
    }

    let target = sessions.find(
      (session) => session.type === 1 && session.name === member.name,
    );
    if (!target) {
      target = {
        id: Date.now(),
        type: 1,
        name: member.name,
        initials: member.initials,
        color: member.color,
        last: "开始一段新对话",
        time: "刚刚",
        unread: 0,
        subtitle: `${member.department} · ${member.position}`,
      };
      setSessions((items) => [target, ...items]);
      setMessages((items) => ({ ...items, [target.id]: [] }));
    }
    setActiveSessionId(target.id);
    setActiveModule("message");
    setModal(null);
  }

  async function createGroup() {
    if (openIMEnabled) {
      try {
        const group = await openIM.createGroup(
          "新项目讨论组",
          members
            .slice(0, 3)
            .map((member) => String(member.openimUserID || member.id)),
        );
        const rawConversation = await openIM.getConversation(
          group.groupID,
          SessionType.Group,
        );
        const conversation = mapOpenIMConversation(rawConversation);
        setSessions((items) => [conversation, ...items]);
        setActiveSessionId(conversation.id);
        setModal(null);
      } catch (error) {
        notify(error.message);
      }
      return;
    }

    const group = {
      id: Date.now(),
      type: 2,
      name: "新项目讨论组",
      initials: "新",
      color: "#ef5b55",
      last: "群聊已创建",
      time: "刚刚",
      unread: 0,
      subtitle: "4 位成员",
    };
    setSessions((items) => [group, ...items]);
    setMessages((items) => ({ ...items, [group.id]: [] }));
    setActiveSessionId(group.id);
    setModal(null);
    // API: POST /api/v1/sessions, body: { type: 2, name, member_ids }
  }

  async function logout() {
    try {
      if (openIMEnabled) await openIM.logout();
    } catch (error) {
      console.warn("OpenIM logout failed; continuing business logout", error);
    } finally {
      await onAuthLogout();
      setModal(null);
    }
  }

  return (
    <div className="app-shell">
      <Sidebar
        activeModule={activeModule}
        currentUser={currentUser}
        totalUnread={totalUnread}
        onNavigate={setActiveModule}
      />

      {activeModule === "message" && (
        <ChatView
          filteredSessions={filteredSessions}
          activeSession={activeSession}
          activeSessionId={activeSessionId}
          messages={messages}
          draft={draft}
          query={sessionQuery}
          totalUnread={totalUnread}
          connectionStatus={connectionStatus}
          endRef={messageEndRef}
          onQueryChange={(event) => setSessionQuery(event.target.value)}
          onOpenSession={openSession}
          onDraftChange={(event) => setDraft(event.target.value)}
          onSendMessage={sendMessage}
          onOpenModal={setModal}
        />
      )}

      {activeModule === "contact" && (
        <ContactsView
          members={members}
          filteredMembers={filteredMembers}
          selectedMember={selectedMember}
          query={memberQuery}
          position={position}
          onQueryChange={(event) => setMemberQuery(event.target.value)}
          onPositionChange={setPosition}
          onSelectMember={(member) => {
            setSelectedMember(member); /* API: GET /api/v1/members/:id */
          }}
          onStartChat={startPrivateChat}
        />
      )}

      {activeModule === "document" && (
        <DocumentsView
          documents={filteredDocuments}
          selectedDocument={selectedDocument}
          query={documentQuery}
          onQueryChange={(event) => setDocumentQuery(event.target.value)}
          onSelectDocument={(document) => {
            setSelectedDocument(document); /* API: GET /api/v1/documents/:id */
          }}
          onBack={() => setSelectedDocument(null)}
        />
      )}

      {activeModule === "profile" && (
        <ProfileView
          currentUser={currentUser}
          onLogout={() => setModal("logout")}
        />
      )}

      {modal && (
        <AppModal
          type={modal}
          activeSession={activeSession}
          members={members}
          onClose={() => setModal(null)}
          onCreateGroup={createGroup}
          onLogout={logout}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

export default App;

function appendUnique(messages = [], message) {
  return messages.some((item) => item.id === message.id)
    ? messages
    : [...messages, message];
}
