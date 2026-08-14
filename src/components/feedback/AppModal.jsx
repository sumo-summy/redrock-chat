import { Avatar } from "../common/Avatar";
import { Icon } from "../common/Icon";
import { SearchField } from "../common/SearchField";

export function AppModal({
  type,
  activeSession,
  members,
  onClose,
  onCreateGroup,
  onLogout,
}) {
  if (type === "logout") {
    return (
      <ModalMask onClose={onClose}>
        <div className="modal small">
          <div className="modal-symbol danger">
            <Icon name="logout" />
          </div>
          <h2>确认退出登录？</h2>
          <p>退出后将返回文档系统登录页。</p>
          <div className="modal-actions">
            <button onClick={onClose}>取消</button>
            <button className="danger-button" onClick={onLogout}>
              退出登录
            </button>
          </div>
        </div>
      </ModalMask>
    );
  }

  if (type === "history") {
    return (
      <ModalMask onClose={onClose}>
        <div className="modal history-modal">
          <ModalHeader
            title="历史消息"
            description={activeSession.name}
            onClose={onClose}
          />
          <SearchField placeholder="搜索历史消息（v1.2 开放）" disabled />
          <div className="history-empty">
            <Icon name="history" size={34} />
            <strong>基础历史记录已在消息流加载</strong>
            <span>多维检索将在后续版本开放</span>
          </div>
        </div>
      </ModalMask>
    );
  }

  return (
    <ModalMask onClose={onClose}>
      <div className="modal group-modal">
        <ModalHeader
          title="新建群聊"
          description="选择成员并创建一个工作群"
          onClose={onClose}
        />
        <label>
          <span>群聊名称</span>
          <input className="field" defaultValue="新项目讨论组" />
        </label>
        <div className="member-picker">
          <span>选择成员</span>
          {members.slice(0, 4).map((member, index) => (
            <label key={member.id}>
              <input type="checkbox" defaultChecked={index < 3} />
              <Avatar item={member} size={32} />
              <b>{member.name}</b>
              <em>{member.department}</em>
            </label>
          ))}
        </div>
        <div className="modal-actions">
          <button onClick={onClose}>取消</button>
          <button className="primary-button" onClick={onCreateGroup}>
            创建群聊
          </button>
        </div>
      </div>
    </ModalMask>
  );
}

function ModalMask({ children, onClose }) {
  return (
    <div className="modal-mask" onMouseDown={onClose}>
      <div onMouseDown={(event) => event.stopPropagation()}>{children}</div>
    </div>
  );
}

function ModalHeader({ title, description, onClose }) {
  return (
    <header>
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      <button onClick={onClose}>×</button>
    </header>
  );
}
