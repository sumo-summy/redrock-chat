"use client";
import { useEffect, useState } from "react";
import { request } from "@/lib/client-api";
import type { Conversation, Message } from "@/lib/types";

export default function LegacyArchive() {
  const [conversations,setConversations]=useState<Conversation[]>([]);
  const [selected,setSelected]=useState("");
  const [messages,setMessages]=useState<Message[]>([]);
  const [error,setError]=useState("");
  const [hasMore,setHasMore]=useState(false);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{request<Conversation[]>("conversations").then(setConversations).catch(e=>setError(e.message));},[]);
  useEffect(()=>{let cancelled=false;setMessages([]);setHasMore(false);if(selected)request<{messages:Message[];hasMore:boolean}>(`conversations/${selected}/messages`).then(result=>{if(!cancelled){setMessages(result.messages);setHasMore(result.hasMore);}}).catch(e=>{if(!cancelled)setError(e.message);});return()=>{cancelled=true;};},[selected]);
  return <section className="panel-page"><h1>旧聊天记录</h1><p className="muted">迁移前的完整记录只读保留。新的聊天、好友和群组由 OpenIM 管理。</p>{error&&<p role="alert">{error}</p>}<select aria-label="旧会话" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">选择旧会话</option>{conversations.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
    {hasMore&&<button className="secondary" disabled={busy} onClick={async()=>{setBusy(true);try{const r=await request<{messages:Message[];hasMore:boolean}>(`conversations/${selected}/messages?before=${messages[0].id}`);setMessages(previous=>[...r.messages,...previous]);setHasMore(r.hasMore);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>加载更早记录</button>}
    {messages.map(m=><article className="card" key={m.id}><strong>{m.sender.name}</strong><small> · {new Date(m.createdAt).toLocaleString('zh-CN')}</small>{m.quote&&<blockquote>{m.quote.sender.name}：{m.quote.deletedAt?'已撤回':m.quote.text}</blockquote>}<p>{m.deletedAt?'已撤回':m.text}</p>{!!m.favorites.length&&<small>★ 已收藏</small>}{!m.deletedAt&&m.reactions.map(r=><span key={`${r.userId}:${r.emoji}`}> {r.emoji} </span>)}{!m.deletedAt&&m.attachments.map(a=><p key={a.id}><a href={`/api/chat/files/${a.id}`} target="_blank" rel="noreferrer">{a.fileName}</a></p>)}</article>)}
  </section>;
}
