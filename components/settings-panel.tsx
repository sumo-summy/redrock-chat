"use client";
import { useEffect, useState, type FormEvent } from "react";
import { request, upload } from "@/lib/client-api";
import { authClient } from "@/lib/auth-client";
import Avatar from "./avatar";

type Profile = { name: string; bio: string; email: string; image?: string | null };

export default function SettingsPanel({ onSignOut }: { onSignOut?: () => void } = {}) {
  const { refetch: refreshSession } = authClient.useSession();
  const [profile, setProfile] = useState<Profile>({ name: "", bio: "", email: "", image: null });
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [notice, setNotice] = useState("");
  const [sessions, setSessions] = useState<{ token: string; userAgent?: string | null; createdAt: Date }[]>([]);
  const [busy, setBusy] = useState(false);
  const [notifications, setNotifications] = useState(false);

  async function refresh() { const result = await authClient.listSessions(); if (result.data) setSessions(result.data); }
  useEffect(() => {
    const abort = new AbortController();
    request<Profile>("profile", "GET", undefined, { signal: abort.signal }).then(value => {
      if (!abort.signal.aborted) { setProfile(value); setProfileLoaded(true); }
    }).catch(error => { if (!abort.signal.aborted) setNotice(error.message); });
    refresh();
    setNotifications(typeof Notification !== "undefined" && Notification.permission === "granted" && localStorage.getItem("chat-notifications") === "on");
    return () => abort.abort();
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true);
    try {
      const result = await request<{ notice?: string }>("profile", "PATCH", { name: profile.name, bio: profile.bio }, { timeoutMs: 45000 });
      await refreshSession({ query: { disableCookieCache: true } });
      setNotice(result.notice || "资料已保存。");
    }
    catch(error) { setNotice((error as Error).message); } finally { setBusy(false); }
  }
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); setBusy(true);
    try {
      const result = await authClient.changePassword({ currentPassword: String(data.get("current")), newPassword: String(data.get("next")), revokeOtherSessions: true });
      if(result.error) throw new Error(result.error.message);
      setNotice("密码已修改，其他设备已退出。"); form.reset(); await refresh();
    } catch(error) { setNotice((error as Error).message); } finally { setBusy(false); }
  }
  async function changeAvatar(file?: File) {
    if (!file) return; setBusy(true);
    try { const result = await upload<{ image: string; notice?: string }>("avatar", file); setProfile(current => ({ ...current, image: result.image })); await refreshSession({ query: { disableCookieCache: true } }); setNotice(result.notice || "头像已更新。"); }
    catch(error) { setNotice((error as Error).message); } finally { setBusy(false); }
  }
  async function toggleNotifications() {
    if (typeof Notification === "undefined") { setNotice("当前浏览器不支持桌面通知。"); return; }
    if (notifications) { localStorage.removeItem("chat-notifications"); setNotifications(false); setNotice("桌面通知已关闭。"); return; }
    const permission = await Notification.requestPermission();
    if (permission === "granted") { localStorage.setItem("chat-notifications", "on"); setNotifications(true); setNotice("桌面通知已开启，仅在页面隐藏时提醒新消息。"); }
    else setNotice("浏览器没有授予通知权限。");
  }

  return <section className="panel-page">
    <p className="eyebrow">ACCOUNT</p><h1>个人设置</h1><p className="muted">管理资料、密码、通知和登录设备。</p>
    {notice && <p role="status" className="notice-box">{notice}</p>}
    {onSignOut && <section className="card settings-mobile-signout"><button type="button" className="secondary" onClick={onSignOut}>退出登录</button></section>}
    <div className="settings-grid">
      <form className="card form-stack" onSubmit={save} aria-busy={!profileLoaded}>
        <h2>个人资料</h2><div className="avatar-editor"><Avatar name={profile.name || "用户"} image={profile.image}/><label className="secondary upload-button">更换头像<input type="file" accept="image/jpeg,image/png,image/gif,image/webp" disabled={busy || !profileLoaded} onChange={event=>changeAvatar(event.target.files?.[0])}/></label></div>
        <label>邮箱<input value={profile.email} disabled/></label><label>昵称<input maxLength={30} required disabled={busy || !profileLoaded} value={profile.name} onChange={event=>setProfile({...profile,name:event.target.value})}/></label><label>签名<textarea maxLength={160} disabled={busy || !profileLoaded} value={profile.bio} onChange={event=>setProfile({...profile,bio:event.target.value})}/></label><button disabled={busy || !profileLoaded}>保存资料</button>
      </form>
      <form className="card form-stack" onSubmit={changePassword}>
        <h2>修改密码</h2><label>当前密码<input type="password" name="current" required autoComplete="current-password"/></label><label>新密码<input type="password" name="next" minLength={10} maxLength={128} required autoComplete="new-password"/></label><p className="muted">修改后撤销其他设备的登录会话。</p><button disabled={busy}>修改密码</button>
      </form>
    </div>
    <section className="card notification-setting"><div><h2>桌面通知</h2><p className="muted">页面在后台时提醒收到的新消息。</p></div><button className="secondary" onClick={toggleNotifications}>{notifications ? "关闭通知" : "开启通知"}</button></section>
    <section className="card"><h2>登录设备</h2>{sessions.map((session,index)=><div className="list-row" key={index}><div><strong>{session.userAgent?.slice(0,90) || "未知设备"}</strong><p>{new Date(session.createdAt).toLocaleString("zh-CN")}</p></div><button className="secondary" onClick={async()=>{ const result=await authClient.revokeSession({token:session.token}); if(result.error) setNotice(result.error.message || "撤销失败"); else window.location.reload(); }}>退出该设备</button></div>)}</section>
  </section>;
}
