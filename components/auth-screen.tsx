"use client";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
export default function AuthScreen({ mvp = false }: { mvp?: boolean } = {}) {
  const [signup, setSignup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim(); const password = String(form.get("password"));
    try {
      const result = signup ? await authClient.signUp.email({ name: String(form.get("name")).trim(), email, password }) : await authClient.signIn.email({ email, password });
      if (result.error) {
        const status = result.error.status;
        if (status === 429) setError("操作太频繁，请稍后再试。");
        else if (status >= 500) setError("账号服务暂时不可用，请稍后重试。");
        else setError(signup ? "注册失败，请检查昵称和邮箱，已有账号可直接登录。" : "登录失败，请检查邮箱和密码。");
        return;
      }
      window.location.reload();
    } catch { setError("连接失败，请检查网络后重试。"); } finally { setBusy(false); }
  }
  return <main className="auth-page"><section className="auth-story">{mvp ? <><div className="wordmark"><b>R</b> RedrockChat</div><div><h1>RedrockChat</h1><p>查找成员，发起对话，在群聊中分享文档。</p></div></> : <><div className="wordmark"><b>R</b> RedrockChat</div><div><span className="eyebrow">让每一次交流都有回应</span><h1>一起讨论，<br/>共同写下。</h1><p>把群聊中的想法写成协作文档。<br/>实时编辑、评论讨论，随时回看每一次修改。</p><div className="story-preview"><span className="avatar">林</span><div><strong>小林</strong><p>想法整理好了，我们一起讨论一下？</p></div><span className="check">✓✓</span></div></div><p className="story-foot">协作文档 · 群聊联动 · 评论 · 版本历史</p></>}</section><section className="auth-form-wrap"><form className="auth-form" onSubmit={submit}><span className="eyebrow">RedrockChat</span><h2>{signup ? "创建你的账号" : "很高兴再见到你"}</h2><p>{signup ? "用邮箱注册，开始团队协作。" : mvp ? "使用本地演示账号登录。" : "登录后，继续讨论与共同编辑。"}</p>{signup && <label>昵称<input name="name" maxLength={30} minLength={1} required autoComplete="nickname"/></label>}<label>邮箱<input name="email" type="email" required autoComplete="email" placeholder="you@example.com"/></label><label>密码<input name="password" type="password" minLength={10} maxLength={128} required autoComplete={signup ? "new-password" : "current-password"} placeholder="至少 10 个字符"/></label>{error && <p className="error" role="alert">{error}</p>}<button className="primary" disabled={busy}>{busy ? "请稍候…" : signup ? "创建账号" : "登录"}</button><button type="button" className="text-button" onClick={() => { setSignup(!signup); setError(""); }}>{signup ? "已有账号？去登录" : "还没有账号？创建一个"}</button><small>本地开发版 · 邮箱暂不验证 · 请勿使用真实敏感信息</small></form></section></main>;
}
