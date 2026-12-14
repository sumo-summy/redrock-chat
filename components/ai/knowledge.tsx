"use client";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Passage } from "@/lib/knowledge";

const url = "/api/ai/knowledge";
export function Knowledge() {
  const dialog = useRef<HTMLDialogElement>(null);
  const active = useRef<AbortController | null>(null);
  const [groups,setGroups] = useState<{id:string;name:string}[]>([]);
  const [groupId,setGroup] = useState("");
  const [question,setQuestion] = useState("");
  const [result,setResult] = useState<{answer:string;sources:Passage[]} | null>(null);
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);
  async function run(ask:boolean) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setResult(null);
    setNotice(ask ? "正在检索群文档并整理答案…" : "正在加载群组…");
    try {
      const response = await fetch(url, {signal:controller.signal, ...(ask && {
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({groupId,question}),
      })});
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) { setNotice(data.error || "请求失败，请重试。"); return; }
      setNotice("");
      if (ask) setResult(data);
      else {
        setGroups(data.groups);
        setGroup(data.groups[0]?.id ?? "");
        if (!data.groups.length) setNotice("请先在团队工作区加入或创建群聊，再添加文档。");
      }
    } catch { if (!controller.signal.aborted) setNotice("无法连接，请稍后重试。"); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }
  return <>
    <Button className="ml-auto shrink-0" variant="outline" onClick={()=>{
      dialog.current?.showModal(); setGroups([]); setGroup(""); setQuestion(""); void run(false);
    }}>知识库问答</Button>
    <dialog className="kb" aria-labelledby="kb-title" ref={dialog} onClose={()=>{active.current?.abort();setResult(null);}}>
      <div className="flex items-center justify-between">
        <h2 id="kb-title">群文档问答</h2>
        <Button variant="ghost" onClick={()=>dialog.current?.close()}>关闭</Button>
      </div>
      <p>检索所选群最近更新的 30 篇文档，每篇最多前 2 万字。相关片段将发送给已配置的模型，本次问答不写入聊天历史。</p>
      <form onSubmit={e=>{e.preventDefault();if (!busy && question.trim() && groupId) void run(true);}}>
        <select aria-label="选择群聊" value={groupId} disabled={busy || !groups.length} onChange={e=>{setGroup(e.target.value);setResult(null);setNotice("");}}>
          {groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        <input aria-label="知识库问题" placeholder="例如，提交代码前需要做哪些检查？" maxLength={500} value={question} disabled={busy} onChange={e=>{setQuestion(e.target.value);setResult(null);}}/>
        <Button type="submit" disabled={busy || !groupId || !question.trim()}>查找答案</Button>
      </form>
      <p role="status">{notice}</p>
      {result && <section aria-live="polite">
        <div className="whitespace-pre-wrap">{result.answer}</div>
        {!!result.sources.length && <h3>检索依据</h3>}
        {result.sources.map((s,i)=><details key={i}>
          <summary>[{i+1}] {s.title}</summary>
          <p className="whitespace-pre-wrap">{s.text}</p>
          <a target="_blank" rel="noopener noreferrer" href={"/workspace?document="+encodeURIComponent(s.id)}>打开原文 ↗</a>
        </details>)}
      </section>}
      {!groups.length && !busy && <a href="/workspace">进入团队工作区 ↗</a>}
    </dialog>
  </>;
}
