import { useMemo, useRef, useState } from "react";
import { AppModal } from "./components/feedback/AppModal";
import { Sidebar } from "./components/layout/Sidebar";
import {
  currentUser,
  documents,
  initialMessages,
  initialSessions,
  members,
} from "./data/mockData";
import { ChatView } from "./features/chat/ChatView";
import { ContactsView } from "./features/contacts/ContactsView";
import { DocumentsView } from "./features/documents/DocumentsView";
import { ProfileView } from "./features/profile/ProfileView";
import "./App.css";

function App() {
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
  const messageEndRef = useRef(null);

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

  function openSession(sessionId) {
    setActiveSessionId(sessionId);
    setSessions((items) =>
      items.map((session) =>
        session.id === sessionId ? { ...session, unread: 0 } : session,
      ),
    );
    // API: GET /api/v1/sessions/:id/messages?page=1&page_size=20
    // OpenIM: getAdvancedHistoryMessageListReverse / getAdvancedHistoryMessageList
  }

  function sendMessage() {
    const content = draft.trim();
    if (!content) return;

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

  function startPrivateChat(member) {
    // API: POST /api/v1/sessions, body: { type: 1, user_id: member.id }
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

  function createGroup() {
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

  function logout() {
    notify("演示模式：已标注退出接口接入点");
    setModal(null);
    // API: POST /api/v1/auth/logout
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
