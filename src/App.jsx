import { useMemo, useRef, useState } from "react";
import "./App.css";

const me = {
  id: 1,
  name: "林墨",
  initials: "林",
  department: "产品研发部",
  position: "部员",
  email: "linmo@redrock.team",
  color: "#ef5b55",
};

const initialSessions = [
  {
    id: 101,
    type: 2,
    name: "产品研发部",
    initials: "产",
    color: "#f05c52",
    last: "周洋：周五前完成评审",
    time: "10:42",
    unread: 3,
    subtitle: "12 位成员",
  },
  {
    id: 102,
    type: 1,
    name: "周洋",
    initials: "周",
    color: "#ef8354",
    last: "好的，我同步一下进度",
    time: "09:18",
    unread: 0,
    subtitle: "产品研发部 · 部长",
  },
  {
    id: 103,
    type: 2,
    name: "前端开发组",
    initials: "前",
    color: "#4e83e6",
    last: "陈昕：PR 已经提了",
    time: "昨天",
    unread: 8,
    subtitle: "8 位成员",
  },
  {
    id: 104,
    type: 1,
    name: "陈昕",
    initials: "陈",
    color: "#46a28d",
    last: "辛苦啦",
    time: "昨天",
    unread: 0,
    subtitle: "视觉设计部 · 部员",
  },
  {
    id: 105,
    type: 2,
    name: "26 届同学群",
    initials: "26",
    color: "#8b6edb",
    last: "欢迎新同学加入红岩网校",
    time: "周一",
    unread: 0,
    subtitle: "36 位成员",
  },
];

const initialMessages = {
  101: [
    {
      id: 1,
      sender: "周洋",
      initials: "周",
      color: "#ef8354",
      content: "大家上午好，新版聊天产品的 Web 端框架已经进入开发阶段。",
      time: "10:16",
    },
    {
      id: 2,
      sender: "陈昕",
      initials: "陈",
      color: "#46a28d",
      content: "视觉规范我已经整理到文档库了，组件间距以 8px 为基准。",
      time: "10:20",
    },
    {
      id: 3,
      self: true,
      sender: "林墨",
      initials: "林",
      color: "#ef5b55",
      content: "收到。我会先完成会话、通讯录、文档和个人中心四个主流程。",
      time: "10:24",
    },
    {
      id: 4,
      sender: "周洋",
      initials: "周",
      color: "#ef8354",
      content: "很好，第一版只支持文本消息即可，周五前完成评审。",
      time: "10:42",
    },
  ],
  102: [
    {
      id: 1,
      sender: "周洋",
      initials: "周",
      color: "#ef8354",
      content: "接口文档已经更新到 v1.1，有问题随时找我。",
      time: "09:12",
    },
    {
      id: 2,
      self: true,
      sender: "林墨",
      initials: "林",
      color: "#ef5b55",
      content: "好的，我同步一下进度。",
      time: "09:18",
    },
  ],
  103: [
    {
      id: 1,
      sender: "陈昕",
      initials: "陈",
      color: "#46a28d",
      content: "消息列表的空状态也补上了，PR 已经提了。",
      time: "昨天 18:30",
    },
  ],
  104: [
    {
      id: 1,
      sender: "陈昕",
      initials: "陈",
      color: "#46a28d",
      content: "图标资源我放在设计稿附件里了。",
      time: "昨天 16:06",
    },
  ],
  105: [
    {
      id: 1,
      sender: "系统",
      initials: "红",
      color: "#ef5b55",
      content: "欢迎新同学加入红岩网校工作站 🎉",
      time: "周一 20:00",
    },
  ],
};

const members = [
  {
    id: 2,
    name: "周洋",
    initials: "周",
    department: "产品研发部",
    position: "部长",
    email: "zhouyang@redrock.team",
    color: "#ef8354",
  },
  {
    id: 3,
    name: "陈昕",
    initials: "陈",
    department: "视觉设计部",
    position: "部员",
    email: "chenxin@redrock.team",
    color: "#46a28d",
  },
  {
    id: 4,
    name: "罗琪",
    initials: "罗",
    department: "站务部",
    position: "站长",
    email: "luoqi@redrock.team",
    color: "#8b6edb",
  },
  {
    id: 5,
    name: "张然",
    initials: "张",
    department: "产品研发部",
    position: "部员",
    email: "zhangran@redrock.team",
    color: "#4e83e6",
  },
  {
    id: 6,
    name: "何雨",
    initials: "何",
    department: "运营部",
    position: "部长",
    email: "heyu@redrock.team",
    color: "#dd6d99",
  },
  {
    id: 7,
    name: "徐帆",
    initials: "徐",
    department: "视觉设计部",
    position: "部员",
    email: "xufan@redrock.team",
    color: "#3d9b94",
  },
];

const docs = [
  {
    id: "doc-1",
    title: "Redrock Chat Web 端技术方案",
    creator: "林墨",
    updated: "2026-08-14 10:24",
    category: "产品研发知识库",
    icon: "code",
    content: [
      "项目目标",
      "构建一个清晰、可靠、可持续迭代的站内即时通讯 Web 应用。第一版本聚焦最小可用闭环，包括会话与文本消息、通讯录、文档只读和个人信息。",
      "技术架构",
      "Web 端使用 React 构建界面，业务请求统一由 service 层承接。即时通讯能力通过适配器接入 OpenIM Web SDK，组件不直接依赖 SDK。",
    ],
  },
  {
    id: "doc-2",
    title: "2026 秋季招新工作安排",
    creator: "何雨",
    updated: "2026-08-12 18:06",
    category: "运营知识库",
    icon: "calendar",
    content: [
      "工作安排",
      "本学期招新分为线上宣传、线下宣讲、面试与结果公示四个阶段。各部门负责人需在本周内确认值班安排。",
      "注意事项",
      "所有对外物料发布前须完成内容审核，请及时在工作群同步最新状态。",
    ],
  },
  {
    id: "doc-3",
    title: "前端代码规范 v2.3",
    creator: "张然",
    updated: "2026-08-10 15:40",
    category: "产品研发知识库",
    icon: "file",
    content: [
      "基本原则",
      "保持组件职责单一，命名表达业务含义；异步请求集中管理，页面层只处理展示状态。",
      "提交规范",
      "提交前运行 lint 与 build，提交信息使用明确的类型和简短描述。",
    ],
  },
  {
    id: "doc-4",
    title: "品牌视觉使用指南",
    creator: "陈昕",
    updated: "2026-08-08 11:22",
    category: "视觉设计知识库",
    icon: "image",
    content: [
      "品牌气质",
      "真诚、年轻、有行动力。界面以低饱和中性色为主，红岩红作为关键操作和品牌识别色。",
      "界面应用",
      "正文保持高对比可读性，强调色应克制使用，避免大面积高饱和色块。",
    ],
  },
];

function Icon({ name, size = 20 }) {
  const paths = {
    message: (
      <>
        <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" />
        <path d="M8 9h8M8 13h5" />
      </>
    ),
    users: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
    file: (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6M8 13h8M8 17h6" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    history: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <path d="M3 3v5h5M12 7v5l3 2" />
      </>
    ),
    more: (
      <>
        <circle cx="5" cy="12" r="1" fill="currentColor" />
        <circle cx="12" cy="12" r="1" fill="currentColor" />
        <circle cx="19" cy="12" r="1" fill="currentColor" />
      </>
    ),
    smile: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" />
      </>
    ),
    send: (
      <>
        <path d="m22 2-7 20-4-9-9-4z" />
        <path d="M22 2 11 13" />
      </>
    ),
    arrow: <path d="m9 18 6-6-6-6" />,
    logout: (
      <>
        <path d="M10 17l5-5-5-5M15 12H3" />
        <path d="M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5" />
      </>
    ),
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 8h.01" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
      </>
    ),
    image: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <circle cx="9" cy="9" r="2" />
        <path d="m21 15-5-5L5 21" />
      </>
    ),
    code: (
      <>
        <path d="m8 9-4 3 4 3M16 9l4 3-4 3M14 5l-4 14" />
      </>
    ),
    bell: (
      <>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
      </>
    ),
  };
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

function Avatar({ item, size = 42 }) {
  return (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        background: item.color,
        fontSize: size < 40 ? 13 : 15,
      }}
    >
      {item.initials}
    </span>
  );
}

function App() {
  const [module, setModule] = useState("message");
  const [sessions, setSessions] = useState(initialSessions);
  const [activeSessionId, setActiveSessionId] = useState(101);
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [sessionQuery, setSessionQuery] = useState("");
  const [memberQuery, setMemberQuery] = useState("");
  const [position, setPosition] = useState("全部");
  const [selectedMember, setSelectedMember] = useState(members[0]);
  const [docQuery, setDocQuery] = useState("");
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState("");
  const endRef = useRef(null);

  const active = sessions.find((s) => s.id === activeSessionId);
  const filteredSessions = sessions.filter((s) =>
    `${s.name}${s.last}`.toLowerCase().includes(sessionQuery.toLowerCase()),
  );
  const filteredMembers = members.filter(
    (m) =>
      (position === "全部" || m.position === position) &&
      m.name.includes(memberQuery),
  );
  const filteredDocs = docs.filter((d) =>
    d.title.toLowerCase().includes(docQuery.toLowerCase()),
  );
  const totalUnread = useMemo(
    () => sessions.reduce((sum, s) => sum + s.unread, 0),
    [sessions],
  );

  const notify = (text) => {
    setToast(text);
    window.setTimeout(() => setToast(""), 2200);
  };

  const openSession = (id) => {
    setActiveSessionId(id);
    setSessions((list) =>
      list.map((s) => (s.id === id ? { ...s, unread: 0 } : s)),
    );
    // API 接入点：GET /api/v1/sessions/:id/messages?page=1&page_size=20
    // OpenIM 替代：getAdvancedHistoryMessageListReverse / getAdvancedHistoryMessageList
  };

  const sendMessage = () => {
    const content = draft.trim();
    if (!content) return;
    const item = {
      id: Date.now(),
      self: true,
      sender: me.name,
      initials: me.initials,
      color: me.color,
      content,
      time: new Date().toLocaleTimeString("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }),
    };
    setMessages((all) => ({
      ...all,
      [activeSessionId]: [...(all[activeSessionId] || []), item],
    }));
    setSessions((list) =>
      list.map((s) =>
        s.id === activeSessionId ? { ...s, last: content, time: "刚刚" } : s,
      ),
    );
    setDraft("");
    window.setTimeout(
      () => endRef.current?.scrollIntoView({ behavior: "smooth" }),
      10,
    );
    // API 接入点：POST /api/v1/sessions/:id/messages，body: { type: 1, content }
    // OpenIM 替代：createTextMessage(content) 后 sendMessage({ recvID/groupID, message })
  };

  const startPrivateChat = (member) => {
    // API 接入点：POST /api/v1/sessions，body: { type: 1, user_id: member.id }
    let target = sessions.find((s) => s.type === 1 && s.name === member.name);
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
      setSessions((list) => [target, ...list]);
      setMessages((all) => ({ ...all, [target.id]: [] }));
    }
    setActiveSessionId(target.id);
    setModule("message");
    setModal(null);
  };

  const createGroup = () => {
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
    setSessions((list) => [group, ...list]);
    setMessages((all) => ({ ...all, [group.id]: [] }));
    setActiveSessionId(group.id);
    setModal(null);
    // API 接入点：POST /api/v1/sessions，body: { type: 2, name, member_ids }
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" aria-label="Redrock Chat">
          R
        </button>
        <nav>
          {[
            ["message", "message", "消息"],
            ["contact", "users", "通讯录"],
            ["document", "file", "文档"],
          ].map(([key, icon, label]) => (
            <button
              key={key}
              className={`nav-button ${module === key ? "active" : ""}`}
              onClick={() => setModule(key)}
            >
              <span className="nav-icon">
                <Icon name={icon} />
                {key === "message" && totalUnread > 0 && (
                  <i className="nav-dot" />
                )}
              </span>
              <small>{label}</small>
            </button>
          ))}
        </nav>
        <button
          className={`profile-button ${module === "profile" ? "active" : ""}`}
          onClick={() => setModule("profile")}
        >
          <Avatar item={me} size={36} />
          <span className="online-dot" />
        </button>
      </aside>
      {module === "message" && (
        <main className="workspace">
          <section className="panel-list sessions-panel">
            <div className="panel-heading">
              <div>
                <h1>消息</h1>
                <p>
                  {totalUnread ? `${totalUnread} 条未读消息` : "所有消息已读"}
                </p>
              </div>
              <button
                className="round-action"
                onClick={() => setModal("group")}
                title="新建群聊"
              >
                <Icon name="plus" size={19} />
              </button>
            </div>
            <label className="search">
              <Icon name="search" size={17} />
              <input
                value={sessionQuery}
                onChange={(e) => setSessionQuery(e.target.value)}
                placeholder="搜索会话"
              />
            </label>
            <div className="list-scroll">
              {filteredSessions.map((s) => (
                <button
                  className={`session-item ${s.id === activeSessionId ? "active" : ""}`}
                  key={s.id}
                  onClick={() => openSession(s.id)}
                >
                  <Avatar item={s} />
                  <span className="session-copy">
                    <strong>{s.name}</strong>
                    <em>{s.last}</em>
                  </span>
                  <span className="session-meta">
                    <time>{s.time}</time>
                    {s.unread > 0 && <b>{s.unread > 99 ? "99+" : s.unread}</b>}
                  </span>
                </button>
              ))}
            </div>
          </section>
          <section className="chat-panel">
            <header className="chat-header">
              <div className="chat-person">
                <Avatar item={active} />
                <div>
                  <h2>{active.name}</h2>
                  <p>
                    <span className="status-dot" />
                    {active.subtitle}
                  </p>
                </div>
              </div>
              <div className="header-actions">
                <button title="历史记录" onClick={() => setModal("history")}>
                  <Icon name="history" />
                </button>
                <button title="更多">
                  <Icon name="more" />
                </button>
              </div>
            </header>
            <div className="message-area">
              <div className="date-divider">
                <span>今天</span>
              </div>
              {(messages[activeSessionId] || []).map((msg) => (
                <div
                  className={`message-row ${msg.self ? "self" : ""}`}
                  key={msg.id}
                >
                  <Avatar item={msg} size={34} />
                  <div className="message-content">
                    {!msg.self && active.type === 2 && (
                      <span className="sender-name">{msg.sender}</span>
                    )}
                    <div className="bubble">{msg.content}</div>
                    <time>{msg.time}</time>
                  </div>
                </div>
              ))}
              <div ref={endRef} />
            </div>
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
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder={`发送消息给 ${active.name}`}
                  rows="2"
                />
                <button
                  className="send-button"
                  disabled={!draft.trim()}
                  onClick={sendMessage}
                >
                  <Icon name="send" size={18} />
                  发送
                </button>
              </div>
            </div>
          </section>
        </main>
      )}
      {module === "contact" && (
        <main className="workspace">
          <section className="panel-list contact-panel">
            <div className="panel-heading">
              <div>
                <h1>通讯录</h1>
                <p>{members.length} 位工作站成员</p>
              </div>
            </div>
            <label className="search">
              <Icon name="search" size={17} />
              <input
                value={memberQuery}
                onChange={(e) => setMemberQuery(e.target.value)}
                placeholder="搜索成员姓名"
              />
            </label>
            <div className="filter-chips">
              {["全部", "站长", "部长", "部员"].map((p) => (
                <button
                  className={position === p ? "active" : ""}
                  onClick={() => setPosition(p)}
                  key={p}
                >
                  {p}
                </button>
              ))}
            </div>
            <div className="list-scroll">
              {filteredMembers.map((m) => (
                <button
                  className={`member-item ${selectedMember.id === m.id ? "active" : ""}`}
                  key={m.id}
                  onClick={() => {
                    setSelectedMember(m); /* API：GET /api/v1/members/:id */
                  }}
                >
                  <Avatar item={m} />
                  <span>
                    <strong>{m.name}</strong>
                    <em>
                      {m.department} · {m.position}
                    </em>
                  </span>
                </button>
              ))}
            </div>
          </section>
          <section className="detail-panel member-detail">
            <div className="detail-card">
              <Avatar item={selectedMember} size={84} />
              <h2>{selectedMember.name}</h2>
              <p>
                {selectedMember.department} · {selectedMember.position}
              </p>
              <button
                className="primary-button"
                onClick={() => startPrivateChat(selectedMember)}
              >
                <Icon name="message" size={18} />
                发起私聊
              </button>
              <div className="info-grid">
                <div>
                  <span>所在部门</span>
                  <strong>{selectedMember.department}</strong>
                </div>
                <div>
                  <span>职务</span>
                  <strong>{selectedMember.position}</strong>
                </div>
                <div className="wide">
                  <span>邮箱</span>
                  <strong>{selectedMember.email}</strong>
                </div>
              </div>
            </div>
          </section>
        </main>
      )}
      {module === "document" && (
        <main className="document-page">
          {selectedDoc ? (
            <DocDetail doc={selectedDoc} onBack={() => setSelectedDoc(null)} />
          ) : (
            <>
              <header className="page-heading">
                <div>
                  <h1>文档</h1>
                  <p>查看你有权限访问的工作站文档</p>
                </div>
                <label className="search doc-search">
                  <Icon name="search" size={17} />
                  <input
                    value={docQuery}
                    onChange={(e) => setDocQuery(e.target.value)}
                    placeholder="搜索文档名称"
                  />
                </label>
              </header>
              <section className="doc-card">
                <div className="doc-table-head">
                  <span>文档名称</span>
                  <span>创建人</span>
                  <span>最近更新</span>
                  <span></span>
                </div>
                {filteredDocs.map((doc) => (
                  <button
                    className="doc-row"
                    key={doc.id}
                    onClick={() => {
                      setSelectedDoc(doc); /* API：GET /api/v1/documents/:id */
                    }}
                  >
                    <span className={`doc-type ${doc.icon}`}>
                      <Icon name={doc.icon} size={20} />
                    </span>
                    <span className="doc-title">
                      <strong>{doc.title}</strong>
                      <em>{doc.category}</em>
                    </span>
                    <span>{doc.creator}</span>
                    <time>{doc.updated}</time>
                    <Icon name="arrow" size={17} />
                  </button>
                ))}
                <footer>
                  共 {filteredDocs.length} 篇文档 · 权限由文档系统同步
                </footer>
              </section>
            </>
          )}
        </main>
      )}
      {module === "profile" && (
        <main className="profile-page">
          <header className="page-heading">
            <div>
              <h1>我的</h1>
              <p>个人资料与账号信息</p>
            </div>
          </header>
          <section className="profile-card">
            <div className="profile-hero">
              <div className="avatar-ring">
                <Avatar item={me} size={92} />
                <span className="online-badge" />
              </div>
              <div>
                <h2>{me.name}</h2>
                <p>
                  {me.department} · {me.position}
                </p>
                <span className="account-state">
                  <i />
                  账号状态正常
                </span>
              </div>
            </div>
            <div className="profile-info">
              <div>
                <span>所在部门</span>
                <strong>{me.department}</strong>
              </div>
              <div>
                <span>职务</span>
                <strong>{me.position}</strong>
              </div>
              <div>
                <span>邮箱</span>
                <strong>{me.email}</strong>
              </div>
            </div>
            <div className="profile-foot">
              <div>
                <Icon name="info" size={18} />
                <span>个人资料由红岩文档系统统一管理</span>
              </div>
              <button
                className="logout-button"
                onClick={() => setModal("logout")}
              >
                <Icon name="logout" size={18} />
                退出登录
              </button>
            </div>
          </section>
        </main>
      )}
      {modal && (
        <Modal
          type={modal}
          active={active}
          members={members}
          onClose={() => setModal(null)}
          onCreate={createGroup}
          onNotify={notify}
        />
      )}{" "}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function DocDetail({ doc, onBack }) {
  return (
    <div className="doc-detail-page">
      <button className="back-button" onClick={onBack}>
        ← 返回文档列表
      </button>
      <article className="doc-article">
        <div className="article-icon">
          <Icon name={doc.icon} size={26} />
        </div>
        <h1>{doc.title}</h1>
        <div className="article-meta">
          <span>创建人 {doc.creator}</span>
          <span>更新于 {doc.updated}</span>
          <span>{doc.category}</span>
        </div>
        {doc.content.map((text, index) =>
          index % 2 === 0 ? (
            <h2 key={text}>{text}</h2>
          ) : (
            <p key={text}>{text}</p>
          ),
        )}
      </article>
    </div>
  );
}

function Modal({
  type,
  active,
  members: memberList,
  onClose,
  onCreate,
  onNotify,
}) {
  if (type === "logout")
    return (
      <div className="modal-mask" onMouseDown={onClose}>
        <div className="modal small" onMouseDown={(e) => e.stopPropagation()}>
          <div className="modal-symbol danger">
            <Icon name="logout" />
          </div>
          <h2>确认退出登录？</h2>
          <p>退出后将返回文档系统登录页。</p>
          <div className="modal-actions">
            <button onClick={onClose}>取消</button>
            <button
              className="danger-button"
              onClick={() => {
                onNotify("演示模式：已标注退出接口接入点");
                onClose(); /* API：POST /api/v1/auth/logout */
              }}
            >
              退出登录
            </button>
          </div>
        </div>
      </div>
    );
  if (type === "history")
    return (
      <div className="modal-mask" onMouseDown={onClose}>
        <div
          className="modal history-modal"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <header>
            <div>
              <h2>历史消息</h2>
              <p>{active.name}</p>
            </div>
            <button onClick={onClose}>×</button>
          </header>
          <label className="search">
            <Icon name="search" size={17} />
            <input placeholder="搜索历史消息（v1.2 开放）" disabled />
          </label>
          <div className="history-empty">
            <Icon name="history" size={34} />
            <strong>基础历史记录已在消息流加载</strong>
            <span>多维检索将在后续版本开放</span>
          </div>
        </div>
      </div>
    );
  return (
    <div className="modal-mask" onMouseDown={onClose}>
      <div
        className="modal group-modal"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header>
          <div>
            <h2>新建群聊</h2>
            <p>选择成员并创建一个工作群</p>
          </div>
          <button onClick={onClose}>×</button>
        </header>
        <label>
          <span>群聊名称</span>
          <input className="field" defaultValue="新项目讨论组" />
        </label>
        <div className="member-picker">
          <span>选择成员</span>
          {memberList.slice(0, 4).map((m, i) => (
            <label key={m.id}>
              <input type="checkbox" defaultChecked={i < 3} />
              <Avatar item={m} size={32} />
              <b>{m.name}</b>
              <em>{m.department}</em>
            </label>
          ))}
        </div>
        <div className="modal-actions">
          <button onClick={onClose}>取消</button>
          <button className="primary-button" onClick={onCreate}>
            创建群聊
          </button>
        </div>
      </div>
    </div>
  );
}

export default App;
