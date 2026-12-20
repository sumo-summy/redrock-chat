"use client";
import { useState } from "react";
export default function AuthScreen(_props: {mvp?:boolean} = {}) {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function enter() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/guest",{method:"POST"});
      if (!res.ok) throw Error((await res.json()).error || "请稍后重试");
      window.location.replace("/workspace");
    } catch(e) { setError(e instanceof Error ? e.message : "连接失败，请重试"); setBusy(false); }
  }
  return <main className="auth-page">
    <section className="auth-story">
      <div className="wordmark"><b>R</b> RedRockChat</div>
      <div><h1>从群聊，<br/>找到原文。</h1>
        <p>在团队消息里分享文档，<br/>从知识库的搜索结果回到出处。</p>
        <div className="story-preview"><span className="avatar">文</span>
          <div><strong>发布验收指南</strong><p>验收清单什么时候提交？</p></div></div>
      </div>
      <a style={{color:"inherit"}} href="https://github.com/sumo-summy/redrock-chat">GitHub ↗</a>
    </section>
    <section className="auth-form-wrap"><div className="auth-form">
      <span className="eyebrow">RedRockChat</span><h2>体验团队工作区</h2>
      <p>免注册进入示例群。发送一条消息，查看共享文档，或在知识库问答中搜索「验收清单」。</p>
      <button className="primary" disabled={busy} onClick={enter}>{busy ? "正在准备工作区…" : "进入演示"}</button>
      {error && <p className="error" role="alert">{error}</p>}
      <small>每位访客使用独立的临时账号。服务重启后数据清空，请勿输入私人信息。演示版仅检索原文，未开放文件上传、外部模型与多人实时编辑。</small>
    </div></section>
  </main>;
}
