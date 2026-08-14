import { Avatar } from "../common/Avatar";
import { Icon } from "../common/Icon";

const navigation = [
  ["message", "message", "消息"],
  ["contact", "users", "通讯录"],
  ["document", "file", "文档"],
];

export function Sidebar({
  activeModule,
  currentUser,
  totalUnread,
  onNavigate,
}) {
  return (
    <aside className="sidebar">
      <button className="brand" aria-label="Redrock Chat">
        R
      </button>
      <nav>
        {navigation.map(([key, icon, label]) => (
          <button
            key={key}
            className={`nav-button ${activeModule === key ? "active" : ""}`}
            onClick={() => onNavigate(key)}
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
        className={`profile-button ${activeModule === "profile" ? "active" : ""}`}
        onClick={() => onNavigate("profile")}
      >
        <Avatar item={currentUser} size={36} />
        <span className="online-dot" />
      </button>
    </aside>
  );
}
