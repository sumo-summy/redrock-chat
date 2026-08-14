import { Avatar } from "../../components/common/Avatar";
import { Icon } from "../../components/common/Icon";

export function ProfileView({ currentUser, onLogout }) {
  return (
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
            <Avatar item={currentUser} size={92} />
            <span className="online-badge" />
          </div>
          <div>
            <h2>{currentUser.name}</h2>
            <p>
              {currentUser.department} · {currentUser.position}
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
            <strong>{currentUser.department}</strong>
          </div>
          <div>
            <span>职务</span>
            <strong>{currentUser.position}</strong>
          </div>
          <div>
            <span>邮箱</span>
            <strong>{currentUser.email}</strong>
          </div>
        </div>
        <div className="profile-foot">
          <div>
            <Icon name="info" size={18} />
            <span>个人资料由红岩文档系统统一管理</span>
          </div>
          <button className="logout-button" onClick={onLogout}>
            <Icon name="logout" size={18} />
            退出登录
          </button>
        </div>
      </section>
    </main>
  );
}
