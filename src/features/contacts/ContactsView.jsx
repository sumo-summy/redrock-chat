import { Avatar } from "../../components/common/Avatar";
import { Icon } from "../../components/common/Icon";
import { SearchField } from "../../components/common/SearchField";

const positions = ["全部", "站长", "部长", "部员"];

export function ContactsView({
  members,
  filteredMembers,
  selectedMember,
  query,
  position,
  onQueryChange,
  onPositionChange,
  onSelectMember,
  onStartChat,
}) {
  return (
    <main className="workspace">
      <section className="panel-list contact-panel">
        <div className="panel-heading">
          <div>
            <h1>通讯录</h1>
            <p>{members.length} 位工作站成员</p>
          </div>
        </div>
        <SearchField
          value={query}
          onChange={onQueryChange}
          placeholder="搜索成员姓名"
        />
        <div className="filter-chips">
          {positions.map((item) => (
            <button
              className={position === item ? "active" : ""}
              onClick={() => onPositionChange(item)}
              key={item}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="list-scroll">
          {filteredMembers.map((member) => (
            <button
              className={`member-item ${selectedMember.id === member.id ? "active" : ""}`}
              key={member.id}
              onClick={() => onSelectMember(member)}
            >
              <Avatar item={member} />
              <span>
                <strong>{member.name}</strong>
                <em>
                  {member.department} · {member.position}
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
            onClick={() => onStartChat(selectedMember)}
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
  );
}
