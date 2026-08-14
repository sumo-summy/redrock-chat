import { Icon } from "../../components/common/Icon";

export function LoginView({
  status,
  error,
  allowAuthBypass,
  onLogin,
  onEnterDemo,
}) {
  const loading = status === "checking" || status === "authenticating";

  return (
    <main className="login-page">
      <section className="login-brand-panel">
        <div className="login-brand-mark">R</div>
        <div>
          <span className="login-eyebrow">REDROCK TEAM</span>
          <h1>
            让沟通自然发生，
            <br />
            让协作沉淀下来。
          </h1>
          <p>面向红岩网校工作站成员的内部即时通讯与知识协作平台。</p>
        </div>
        <span className="login-version">REDROCK CHAT · WEB V1.0</span>
      </section>

      <section className="login-form-panel">
        <div className="login-card">
          <div className="login-mobile-brand">
            <span>R</span> Redrock Chat
          </div>
          <h2>{loading ? "正在验证身份" : "欢迎回来"}</h2>
          <p>
            {status === "authenticating"
              ? "正在使用授权码完成登录，请稍候…"
              : "使用红岩文档系统账号安全登录"}
          </p>
          {error && (
            <div className="login-error">
              <Icon name="info" size={17} />
              {error}
            </div>
          )}
          <button
            className="sso-login-button"
            onClick={onLogin}
            disabled={loading}
          >
            {loading ? (
              <span className="login-spinner" />
            ) : (
              <span className="sso-logo">R</span>
            )}
            {loading ? "登录处理中…" : "使用统一身份认证登录"}
          </button>
          {allowAuthBypass && (
            <button className="demo-login-button" onClick={onEnterDemo}>
              进入本地演示模式
            </button>
          )}
          <div className="login-security">
            <Icon name="info" size={15} />
            <span>账号由红岩文档系统统一管理，本产品不会保存你的密码。</span>
          </div>
        </div>
        <footer>© 2026 红岩网校工作站 · Redrock Team</footer>
      </section>
    </main>
  );
}
