"use client";
import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { request, upload } from "@/lib/client-api";
import type { Attachment, BlockedUser, Contact, Conversation, Message, Person } from "@/lib/types";
import AuthScreen from "./auth-screen";
import ConversationSummaryPanel from "./conversation-summary";
import type { ConversationSummary as Summary } from "@/lib/ai-summary";
import SettingsPanel from "./settings-panel";
import OpenIMPanel from "./openim-panel";
import Avatar from "./avatar";
import MessageFrame from "./message-frame";
import WorkspaceNav from "./workspace-nav";
import { useMessages } from "./use-messages";
import { useOpenIM } from "./use-openim";
import { messageDateLabel } from "@/lib/message-window";
import { DotsThree, MagnifyingGlass, PaperPlaneTilt, Paperclip, Plus } from "@phosphor-icons/react";
import dynamic from "next/dynamic";
import DocumentsWorkspace, { DocumentCard, GroupDocuments } from "./documents-workspace";
import { legacyDocumentMessage } from "@/lib/document-card";

const DocumentLibrary = dynamic(() => import("./document-library"));

type Favorite = { messageId: string; message: Message & { conversationId: string; conversation: { name: string } } };
type LiveEvent = { type:string;conversationId?:string;userId?:string;userName?:string;text?:string;typing?:boolean;online?:boolean;userIds?:string[] };
const fileSize = (size:number) => size < 1024 * 1024 ? `${Math.ceil(size / 1024)} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`;
const reactionOptions = ["👍", "❤️", "😂", "😮"] as const;
export default function ChatApp({ mvp }: { mvp: boolean }) {
  const { data: session, isPending, error: sessionError } = authClient.useSession();
  const [tab,setTab] = useState(mvp ? "chat" : "documents");
  const [documentId,setDocumentId] = useState("");
  const [documentGroup,setDocumentGroup] = useState("");
  useEffect(()=>{const id=new URLSearchParams(location.search).get("document");if(id)setDocumentId(id);},[]);
  function openDocument(id:string,commentId?:string){setDocumentId(id);setDocumentGroup("");setTab("documents");history.replaceState(null,"",`/workspace?document=${encodeURIComponent(id)}${commentId?`&comment=${encodeURIComponent(commentId)}`:""}`);}
  const [workspaceRestored,setWorkspaceRestored]=useState(false);
  const [conversations,setConversations] = useState<Conversation[]>([]);
  const [contacts,setContacts] = useState<Contact[]>([]);
  const [blockedUsers,setBlockedUsers] = useState<BlockedUser[]>([]);
  const [selected,setSelected] = useState("");
  const [draft,setDraft] = useState("");
  const [draftPreviews,setDraftPreviews] = useState<Record<string,string>>({});
  const [quote,setQuote] = useState<Message|null>(null);
  const [search,setSearch] = useState("");
  const [messageSearch,setMessageSearch] = useState("");
  const [people,setPeople] = useState<Person[]>([]);
  const [favorites,setFavorites] = useState<Favorite[]>([]);
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);
  const [groupModal,setGroupModal] = useState(false);
  const [forwarding,setForwarding] = useState<Message|null>(null);
  const [details,setDetails] = useState(false);
  const [summary,setSummary] = useState<Summary|null>(null);
  const [summaryBusy,setSummaryBusy] = useState(false);
  const [archived,setArchived] = useState(false);
  const [selectedFiles,setSelectedFiles] = useState<File[]>([]);
  const [onlineIds,setOnlineIds] = useState<Set<string>>(new Set());
  const [typingUsers,setTypingUsers] = useState<Record<string,Record<string,string>>>({});
  const bottom = useRef<HTMLDivElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const followingLatest = useRef(true);
  const composer = useRef<HTMLTextAreaElement>(null);
  const activeId = useRef(""); activeId.current = selected;
  const [connected,setConnected] = useState(false);
  const connectionRef = useRef(false);
  const conversationRef = useRef(conversations); conversationRef.current = conversations;
  const { messages, hasMore, loading: messagesLoading, loadMessages } = useMessages(selected, messageSearch, tab === "chat", connected, setNotice);
  const pending = useRef<{clientId:string;text:string;quoteId?:string;conversationId:string;attachmentIds:string[];fileKey:string}|null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout>|null>(null);
  const typingLastSent = useRef(0);
  const liveTypingTimers = useRef(new Map<string,ReturnType<typeof setTimeout>>());
  const restoredSelection = useRef(false);
  const user = session?.user;
  useEffect(()=>{if(!user)return;const params=new URLSearchParams(location.search);if(params.get("document")){setTab("documents");}else{const saved=localStorage.getItem(`workspace-tab:${user.id}`);if(saved&&(mvp?["documents","chat","contacts","settings"]:["documents","chat","contacts","favorites","openim","settings"]).includes(saved))setTab(saved);}setWorkspaceRestored(true);},[user?.id]);
  useEffect(()=>{if(user&&workspaceRestored){localStorage.setItem(`workspace-tab:${user.id}`,tab);if(tab!=="documents")history.replaceState(null,"","/workspace");}},[tab,user?.id,workspaceRestored]);
  const openIMHandler = useRef<(event:LiveEvent)=>void>(()=>undefined);
  const openIMState = useOpenIM(mvp ? undefined : user?.id, event=>openIMHandler.current(event));
  const openIMConnected = useRef(false); openIMConnected.current = openIMState === "connected";
  const current = conversations.find(c=>c.id===selected);
  const accepted = contacts.filter(c=>c.status==="ACCEPTED");
  const peer = (c:Conversation) => c.members.find(m=>m.userId!==user?.id)?.user;
  const title = (c:Conversation) => c.kind==="DIRECT" ? peer(c)?.name || c.name : c.name;
  const currentTyping = current ? Object.values(typingUsers[current.id] || {}) : [];
  const currentOnline = current ? current.members.filter(member=>onlineIds.has(member.userId)).length : 0;
  const refresh = useCallback(async()=>{ const [c,p,b] = await Promise.all([request<Conversation[]>("conversations"),request<Contact[]>("contacts"),request<BlockedUser[]>("blocks")]); setConversations(c);setContacts(p);setBlockedUsers(b); },[]);
  useEffect(()=>{ if(!user) return; let stopped=false; let timer:ReturnType<typeof setTimeout>;
    async function tick(){ try { if(!stopped) await refresh(); }catch(e){if(!stopped)setNotice((e as Error).message);} finally{if(!stopped)timer=setTimeout(tick,connectionRef.current?15000:3000);} } tick(); return()=>{stopped=true;clearTimeout(timer);};
  },[user?.id,refresh]);
  useEffect(()=>{
    if(!user||restoredSelection.current||!conversations.length)return;
    restoredSelection.current=true;
    const last=localStorage.getItem(`chat-active:${user.id}`);
    if(last&&conversations.some(conversation=>conversation.id===last))setSelected(last);
  },[user?.id,conversations]);
  useEffect(()=>{
    if(!user)return;
    setDraftPreviews(Object.fromEntries(conversations.flatMap(conversation=>{const value=localStorage.getItem(`chat-draft:${user.id}:${conversation.id}`)||"";return value?[[conversation.id,value]]:[]})));
  },[user?.id,conversations]);
  const loadRef=useRef(loadMessages);loadRef.current=loadMessages;
  useEffect(()=>{setSummary(null);setQuote(null);setSelectedFiles([]);pending.current=null;followingLatest.current=true;
    if(!selected){setDraft("");return;}
    if(user?.id){localStorage.setItem(`chat-active:${user.id}`,selected);setDraft(localStorage.getItem(`chat-draft:${user.id}:${selected}`)||"");}
  },[selected,user?.id]);
  useEffect(()=>{
    if(!user)return;
    const events=new EventSource("/api/chat/events");
    events.onopen=()=>{connectionRef.current=true;setConnected(true);refresh().catch(error=>setNotice(error.message));loadRef.current().catch(error=>setNotice(error.message));};
    events.onerror=()=>{connectionRef.current=false;setConnected(false);};
    const handleEvent=(event:LiveEvent)=>{
      if(event.type==="presence-snapshot")setOnlineIds(new Set(event.userIds||[]));
      if(event.type==="presence"&&event.userId)setOnlineIds(previous=>{const next=new Set(previous);event.online?next.add(event.userId!):next.delete(event.userId!);return next;});
      if(event.type==="typing"&&event.conversationId&&event.userId){
        const key=`${event.conversationId}:${event.userId}`;const old=liveTypingTimers.current.get(key);if(old)clearTimeout(old);
        setTypingUsers(previous=>{const group={...(previous[event.conversationId!]||{})};if(event.typing)group[event.userId!]=event.userName||"有人";else delete group[event.userId!];return{...previous,[event.conversationId!]:group};});
        if(event.typing)liveTypingTimers.current.set(key,setTimeout(()=>setTypingUsers(previous=>{const group={...(previous[event.conversationId!]||{})};delete group[event.userId!];return{...previous,[event.conversationId!]:group};}),3000));
      }
      if(["message","conversation","contact"].includes(event.type))refresh().catch(error=>setNotice(error.message));
      if((!event.conversationId||event.conversationId===activeId.current)&&event.type==="message")loadRef.current().catch(error=>setNotice(error.message));
      if(event.type==="message"&&event.text&&event.userId!==user.id&&!conversationRef.current.find(c=>c.id===event.conversationId)?.settings.muted&&document.hidden&&typeof Notification!=="undefined"&&Notification.permission==="granted"&&localStorage.getItem("chat-notifications")==="on")new Notification(event.userName||"一起聊",{body:event.text||"发来一条新消息"});
    };
    openIMHandler.current=handleEvent;
    events.onmessage=message=>{try{const event=JSON.parse(message.data) as LiveEvent;if(!openIMConnected.current||["typing","presence","presence-snapshot"].includes(event.type))handleEvent(event);}catch{ /* 忽略无法识别的实时事件 */ }};
    return()=>{events.close();connectionRef.current=false;for(const timer of liveTypingTimers.current.values())clearTimeout(timer);liveTypingTimers.current.clear();};
  },[user?.id,refresh]);
  const latestMessageId = messages.at(-1)?.id;
  useEffect(()=>{if(selected&&!messageSearch&&latestMessageId&&followingLatest.current)bottom.current?.scrollIntoView({block:"end"});},[selected,messageSearch,latestMessageId]);
  async function loadOlderMessages(){const element=feed.current;if(!element)return;const height=element.scrollHeight;const top=element.scrollTop;try{await loadMessages(true);requestAnimationFrame(()=>{if(feed.current===element)element.scrollTop=top+element.scrollHeight-height;});}catch(error){setNotice((error as Error).message);}}
  async function run(task:()=>Promise<unknown>){setBusy(true);setNotice("");try{await task();await refresh();}catch(e){setNotice((e as Error).message);}finally{setBusy(false);}}
  async function stopTyping(id=selected){if(typingTimer.current)clearTimeout(typingTimer.current);typingTimer.current=null;typingLastSent.current=0;if(id)request(`conversations/${id}/typing`,"POST",{typing:false}).catch(()=>undefined);}
  function updateDraft(value:string){setDraft(value);if(!selected)return;if(user?.id){const key=`chat-draft:${user.id}:${selected}`;if(value)localStorage.setItem(key,value);else localStorage.removeItem(key);setDraftPreviews(previous=>{const next={...previous};if(value)next[selected]=value;else delete next[selected];return next;});}if(!value.trim()){stopTyping();return;}const now=Date.now();if(now-typingLastSent.current>1000){typingLastSent.current=now;request(`conversations/${selected}/typing`,"POST",{typing:true}).catch(()=>undefined);}if(typingTimer.current)clearTimeout(typingTimer.current);typingTimer.current=setTimeout(()=>stopTyping(),1600);}
  async function send(event:FormEvent){event.preventDefault();if((!draft.trim()&&!selectedFiles.length)||!selected||busy)return;const text=draft.trim();const id=selected;const fileKey=selectedFiles.map(file=>`${file.name}:${file.size}:${file.lastModified}`).join("|");
    await run(async()=>{if(pending.current?.text!==text||pending.current?.conversationId!==id||pending.current?.quoteId!==quote?.id||pending.current?.fileKey!==fileKey){const attachments=await Promise.all(selectedFiles.map(file=>upload<Attachment>("uploads",file)));pending.current={clientId:crypto.randomUUID(),text,quoteId:quote?.id,conversationId:id,attachmentIds:attachments.map(file=>file.id),fileKey};}await request(`conversations/${id}/messages`,"POST",pending.current);if(activeId.current===id){setDraft("");if(user?.id)localStorage.removeItem(`chat-draft:${user.id}:${id}`);setDraftPreviews(previous=>{const next={...previous};delete next[id];return next;});setSelectedFiles([]);setQuote(null);pending.current=null;await stopTyping(id);await loadRef.current();}});
    requestAnimationFrame(()=>composer.current?.focus());
  }
  async function openDirect(person:Person){await run(async()=>{const c=await request<Conversation>("conversations","POST",{name:person.name,kind:"DIRECT",userIds:[person.id]});setSelected(c.id);setTab("chat");setArchived(false);});}
  async function createGroup(event:FormEvent<HTMLFormElement>){event.preventDefault();const form=new FormData(event.currentTarget);await run(async()=>{const c=await request<Conversation>("conversations","POST",{name:form.get("name"),kind:"GROUP",userIds:form.getAll("userIds")});setSelected(c.id);setTab("chat");setGroupModal(false);setArchived(false);});}
  async function messageAction(m:Message,action:string){await run(async()=>{
    if(action==="recall"){if(!window.confirm("撤回这条消息？"))return;await request(`messages/${m.id}`,"DELETE");}
    if(action==="edit"){const text=window.prompt("编辑消息",m.text);if(text===null)return;await request(`messages/${m.id}`,"PATCH",{text});}
    if(action==="favorite")await request(`messages/${m.id}/favorite`,m.favorites.length?"DELETE":"POST",{});
    await loadRef.current();
  });}
  async function toggleReaction(m:Message,emoji:string){
    const mine=m.reactions.some(reaction=>reaction.userId===user?.id&&reaction.emoji===emoji);
    await run(async()=>{await request(`messages/${m.id}/reaction`,mine?"DELETE":"POST",{emoji});await loadRef.current();});
  }
  async function forwardMessage(conversationId:string){
    if(!forwarding)return;
    await run(async()=>{await request(`messages/${forwarding.id}/forward`,"POST",{conversationId});setForwarding(null);if(activeId.current===conversationId)await loadRef.current();});
  }
  async function summarize(){if(!selected||summaryBusy)return;const id=selected;setSummaryBusy(true);setNotice("");try{const result=await request<Summary>(`conversations/${id}/summary`,"POST",{},{timeoutMs:130000});if(activeId.current===id)setSummary(result);}catch(e){setNotice((e as Error).message);}finally{setSummaryBusy(false);}}
  if(isPending)return <main className="loading-screen">正在读取登录状态…</main>;
  if(sessionError)return <main className="loading-screen"><h2>暂时无法连接服务</h2><p>请确认数据库已启动，然后刷新页面。</p><button onClick={()=>window.location.reload()}>重试</button></main>;
  if(!user)return <AuthScreen mvp={mvp}/>;
  const signOut = async()=>{if(mvp&&!window.confirm("退出登录？"))return;await authClient.signOut();window.location.reload();};
  return <main className="workspace"><WorkspaceNav mode={mvp ? "mvp" : "legacy"} active={tab} user={user} onChange={key => {setTab(key);setNotice("");if(mvp&&key==="documents"&&tab!=="documents"){setDocumentId("");setDocumentGroup("");}if(key==="contacts"||key==="chat")refresh().catch(e=>setNotice(e.message));if(key==="favorites")request<Favorite[]>("favorites").then(setFavorites).catch(e=>setNotice(e.message));}} onSignOut={signOut}/>
    {tab==="chat"&&<aside className={`conversation-list ${selected?"mobile-hide":""}`}><header><h1>对话</h1><button className="icon-button" title="创建群聊" aria-label="创建群聊" onClick={()=>setGroupModal(true)}><Plus size={18}/></button></header><label className="search-wrap"><MagnifyingGlass size={20}/><input className="search" aria-label="搜索会话" placeholder="搜索会话" value={search} onChange={e=>setSearch(e.target.value)}/></label><div className="list-filter"><button className={!archived?"chosen":""} onClick={()=>setArchived(false)}>全部消息</button><button className={archived?"chosen":""} onClick={()=>setArchived(true)}>已归档</button></div><div className="conversation-scroll">{conversations.filter(c=>c.settings.archived===archived&&title(c).includes(search)).map(c=><button key={c.id} onClick={()=>{setSelected(c.id);setMessageSearch("");setDetails(false);}} className={`conversation ${c.id===selected?"selected":""}`}><div className="presence-avatar"><Avatar name={title(c)} image={peer(c)?.image} group={c.kind==="GROUP"}/>{c.kind==="DIRECT"&&peer(c)&&onlineIds.has(peer(c)!.id)&&<span className="presence-dot"/>}</div><div><strong>{title(c)} {c.settings.pinned&&<small>置顶</small>}</strong><p>{draftPreviews[c.id]?<><b className="draft-label">[草稿]</b> {draftPreviews[c.id]}</>:c.messages[0]?.deletedAt?"一条消息已撤回":c.messages[0]?.text||(c.messages[0]?.attachments?.length?"[附件]":"开始新的对话")}</p></div>{c.unread>0&&<span className={c.settings.muted?"muted-unread":"unread"}>{c.unread}</span>}</button>)}{!conversations.length&&<div className="list-empty">先去联系人添加好友，<br/>再发起私聊或创建群聊。</div>}</div><div className="transport-label">{connected?"实时通信已连接":"正在重新连接"} <small>{connected?"实时同步中":"正在定期同步消息"}</small></div></aside>}
    <section className={`main-panel ${tab!=="chat"?"full-width":tab==="chat"&&!selected?"mobile-hide":""}`}>
      {notice&&<div className="global-notice" role="alert">{notice}<button aria-label="关闭提示" onClick={()=>setNotice("")}>×</button></div>}
      {tab==="chat"&&(!current?<div className="welcome-empty"><span className="empty-symbol">◫</span><h1>把交流留在一起</h1><p>选择一个会话，或从添加好友开始。</p><button onClick={()=>setTab("contacts")}>查找联系人 →</button></div>:<>
        <header className="room-top"><div className="room-heading"><button className="mobile-back secondary" onClick={()=>setSelected("")}>返回</button><Avatar name={title(current)} image={current.kind==="DIRECT"?peer(current)?.image:null} group={current.kind==="GROUP"}/><div><h2>{title(current)}</h2><p className={currentTyping.length?"typing-status":""}>{currentTyping.length?`${currentTyping.join("、")} 正在输入…`:current.kind==="DIRECT"?(peer(current)&&onlineIds.has(peer(current)!.id)?"在线":"离线"):`${current.members.length} 位成员 · ${currentOnline} 人在线`}</p></div></div><span className="im-connection" title="OpenIM 实时投递状态">{openIMState==="connected"?"OpenIM 已连接":openIMState==="connecting"?"OpenIM 连接中":openIMState==="unconfigured"?"本地同步":"备用同步"}</span><button className="room-menu" aria-label="会话菜单" title="会话菜单" onClick={()=>setDetails(!details)}><DotsThree size={28} weight="bold"/></button></header>
        {current.kind==="GROUP"&&mvp&&<div className="group-documents"><button className="secondary" onClick={()=>{setDocumentId("");setDocumentGroup(current.id);setTab("documents");}}>群文档</button></div>}
        {current.kind==="GROUP"&&!mvp&&<GroupDocuments groupId={current.id} onOpen={openDocument} onCreate={()=>{setDocumentId("");setDocumentGroup(current.id);setTab("documents");}}/>}
        {current.announcement&&<div className="announcement">公告 · {current.announcement}</div>}
        {summary&&<ConversationSummaryPanel summary={summary} onClose={()=>setSummary(null)}/>}
        <div className="room-body"><div className="chat-column"><div className="message-feed" ref={feed} onScroll={()=>{const element=feed.current;if(element)followingLatest.current=element.scrollHeight-element.scrollTop-element.clientHeight<160;}} role="log" aria-label="聊天记录">{hasMore&&<button disabled={messagesLoading} className="load-more secondary" onClick={loadOlderMessages}>加载更早消息</button>}{!messages.length&&<div className="feed-empty">{messageSearch?"没有找到相关消息":"新的对话，从一句你好开始。"}</div>}{messages.map((m,index)=><Fragment key={m.id}>{(index===0||new Date(messages[index-1].createdAt).toDateString()!==new Date(m.createdAt).toDateString())&&<div className="date-divider"><span>{messageDateLabel(m.createdAt)}</span></div>}<MessageFrame message={m} previous={messages[index-1]} own={m.senderId===user.id} group={current.kind==="GROUP"} searching={Boolean(messageSearch)}><div className="msg-meta"><time>{new Date(m.createdAt).toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"})}</time>{m.senderId===user.id&&<span>{current.members.filter(p=>p.userId!==user.id&&new Date(p.lastReadAt)>=new Date(m.createdAt)).length?"已读":"已发送"}</span>}</div><div className={`msg-bubble ${m.deletedAt?"recalled":""}`}>{m.quote&&<blockquote>{m.quote.sender.name}：{m.quote.deletedAt?"引用消息已撤回":m.quote.text}</blockquote>}{m.deletedAt?"此消息已撤回":<>{m.forwardedFromName&&<small className="forwarded-label">转发自 {m.forwardedFromName} · {m.forwardedFromConversation}</small>}{m.text&&<div>{legacyDocumentMessage(m.text)?<DocumentCard readOnly={mvp} id={legacyDocumentMessage(m.text)!.id} commentId={legacyDocumentMessage(m.text)!.commentId} onOpen={openDocument}/>:m.text}</div>}{m.attachments?.length>0&&<div className="message-attachments">{m.attachments.map(file=>file.mimeType.startsWith("image/")?<a href={`/api/chat/files/${file.id}`} target="_blank" rel="noreferrer" key={file.id}><img src={`/api/chat/files/${file.id}`} alt={file.fileName}/></a>:<a className="file-card" href={`/api/chat/files/${file.id}`} key={file.id}><span>⇩</span><div><b>{file.fileName}</b><small>{fileSize(file.size)}</small></div></a>)}</div>}</>}</div>{!m.deletedAt&&m.reactions.length>0&&<div className="reaction-summary">{reactionOptions.filter(emoji=>m.reactions.some(reaction=>reaction.emoji===emoji)).map(emoji=><button className={m.reactions.some(reaction=>reaction.emoji===emoji&&reaction.userId===user.id)?"mine":""} disabled={busy} aria-label={`${emoji} 回应`} onClick={()=>toggleReaction(m,emoji)} key={emoji}>{emoji} {m.reactions.filter(reaction=>reaction.emoji===emoji).length}</button>)}</div>}{!m.deletedAt&&<div className="msg-tools"><span className="reaction-picker">{reactionOptions.map(emoji=><button disabled={busy} aria-label={`用 ${emoji} 回应`} onClick={()=>toggleReaction(m,emoji)} key={emoji}>{emoji}</button>)}</span><button onClick={()=>setQuote(m)}>引用</button>{m.text&&(!mvp||!legacyDocumentMessage(m.text))&&m.attachments.length===0&&<button onClick={()=>setForwarding(m)}>转发</button>}<button disabled={busy} onClick={()=>messageAction(m,"favorite")}>{m.favorites.length?"★ 已收藏":"☆ 收藏"}</button>{m.senderId===user.id&&Date.now()-new Date(m.createdAt).getTime()<120000&&<><button disabled={busy} onClick={()=>messageAction(m,"edit")}>编辑</button><button disabled={busy} onClick={()=>messageAction(m,"recall")}>撤回</button></>}{m.editedAt&&<small>已编辑</small>}</div>}</MessageFrame></Fragment>)}<div ref={bottom}/></div>
          <form className="message-compose" onSubmit={send}>{quote&&<div className="quote-preview">回复 {quote.sender.name}：{quote.text.slice(0,80)}<button type="button" onClick={()=>setQuote(null)}>×</button></div>}{selectedFiles.length>0&&<div className="pending-files">{selectedFiles.map((file,index)=><span key={`${file.name}-${index}`}>{file.name}<button type="button" aria-label={`移除 ${file.name}`} onClick={()=>setSelectedFiles(files=>files.filter((_,item)=>item!==index))}>×</button></span>)}</div>}<div className="compose-field"><label className="attach-button" title="添加附件"><Paperclip size={25}/><input type="file" aria-label="添加附件" multiple disabled={busy} onChange={event=>{const files=Array.from(event.target.files||[]);if(selectedFiles.length+files.length>5)setNotice("每条消息最多添加 5 个附件");else setSelectedFiles(current=>[...current,...files]);event.currentTarget.value="";}}/></label><textarea ref={composer} aria-label="消息内容" value={draft} maxLength={2000} onChange={e=>updateDraft(e.target.value)} placeholder="输入消息…" disabled={busy} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form?.requestSubmit();}}}/><button className="primary send-button" aria-label="发送消息" title="发送消息" disabled={(!draft.trim()&&!selectedFiles.length)||busy}>{busy?"…":<PaperPlaneTilt size={24}/>}</button></div><div className="compose-bottom"><span>Enter 发送 · Shift + Enter 换行</span><small>{draft.length}/2000</small></div></form></div>
          {details&&<aside className="details"><h3>会话详情</h3><div className="message-search"><input aria-label="搜索聊天记录" placeholder="搜索这段对话…" value={messageSearch} onChange={e=>setMessageSearch(e.target.value)}/><small>{messageSearch?"搜索结果不会标记已读":"实时推送已开启"}</small></div><p className="muted">你的角色：{current.settings.role}</p>{!mvp&&<><p className="muted">配置模型后，点击摘要会将最近最多 120 条文字消息发送给所配置的模型服务。</p><button className="secondary" disabled={summaryBusy} onClick={summarize}>{summaryBusy?"整理中…":"AI 摘要"}</button></>}<button className="secondary" onClick={()=>run(()=>request(`conversations/${current.id}/settings`,"PATCH",{pinned:!current.settings.pinned}))}>{current.settings.pinned?"取消置顶":"置顶会话"}</button><button className="secondary" onClick={()=>run(()=>request(`conversations/${current.id}/settings`,"PATCH",{muted:!current.settings.muted}))}>{current.settings.muted?"取消免打扰":"消息免打扰"}</button><button className="secondary" onClick={()=>run(async()=>{await request(`conversations/${current.id}/settings`,"PATCH",{archived:!current.settings.archived});setSelected("");})}>{current.settings.archived?"取消归档":"归档会话"}</button>
            {current.kind==="GROUP"&&["OWNER","ADMIN"].includes(current.settings.role)&&<form className="form-stack" key={current.id} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);run(()=>request(`conversations/${current.id}`,"PATCH",{name:f.get("name"),announcement:f.get("announcement")}));}}><label>群名称<input name="name" defaultValue={current.name} maxLength={40} required/></label><label>群公告<textarea name="announcement" defaultValue={current.announcement} maxLength={1000}/></label><button disabled={busy}>保存群资料</button></form>}
            <h4>成员 {current.members.length}</h4>{current.members.map(m=><div className="member-row" key={m.userId}><strong>{m.user.name}</strong><small>{m.role}</small>{current.kind==="GROUP"&&m.role!=="OWNER"&&current.settings.role==="OWNER"&&<button onClick={()=>run(()=>request(`conversations/${current.id}/members`,"PATCH",{userId:m.userId,role:m.role==="ADMIN"?"MEMBER":"ADMIN"}))}>{m.role==="ADMIN"?"取消管理":"设为管理"}</button>}{current.kind==="GROUP"&&m.role!=="OWNER"&&(current.settings.role==="OWNER"||(current.settings.role==="ADMIN"&&m.role==="MEMBER"))&&<button onClick={()=>{if(window.confirm(`移除 ${m.user.name}？`))run(()=>request(`conversations/${current.id}/members`,"DELETE",{userId:m.userId}));}}>移除</button>}</div>)}
            {current.kind==="GROUP"&&["OWNER","ADMIN"].includes(current.settings.role)&&<><h4>邀请好友</h4>{accepted.filter(c=>!current.members.some(m=>m.userId===c.person.id)).map(c=><button className="secondary" key={c.id} onClick={()=>run(()=>request(`conversations/${current.id}/members`,"POST",{userId:c.person.id}))}>＋ {c.person.name}</button>)}</>}
            {current.kind==="GROUP"&&<button className="danger" onClick={()=>{if(window.confirm(current.settings.role==="OWNER"?"解散群组会删除本群消息，确定吗？":"确定退出这个群组？"))run(async()=>{await request(`conversations/${current.id}${current.settings.role==="OWNER"?"":"/members"}`,"DELETE",current.settings.role==="OWNER"?undefined:{userId:user.id});setSelected("");});}}>{current.settings.role==="OWNER"?"解散群组":"退出群组"}</button>}
          </aside>}
        </div></>)}
      {tab==="contacts"&&<section className="panel-page"><p className="eyebrow">PEOPLE</p><h1>{mvp?"通讯录":"联系人"}</h1><p className="muted">先添加好友，再开始一段对话。</p><form className="inline-form" onSubmit={e=>{e.preventDefault();const q=String(new FormData(e.currentTarget).get("q"));run(async()=>setPeople(await request<Person[]>(`users?q=${encodeURIComponent(q)}`)));}}><input name="q" minLength={1} placeholder="搜索昵称或完整邮箱" aria-label="搜索用户" required/><button>搜索</button></form>{people.map(p=>{const blocked=blockedUsers.some(item=>item.blockedId===p.id);return <div className="list-row" key={p.id}><Avatar name={p.name} image={p.image}/><div><strong>{p.name}</strong><p>{blocked?"已拉黑":p.bio||"还没有签名"}</p></div><button disabled={busy||blocked||contacts.some(c=>c.person?.id===p.id)} onClick={()=>run(()=>request("contacts","POST",{userId:p.id}))}>{blocked?"已拉黑":"添加好友"}</button></div>;})}<h2>好友与申请</h2>{!contacts.length&&<p className="muted">还没有联系人。在另一个浏览器注册账号，试着互相添加。</p>}{contacts.map(c=><div className="list-row" key={c.id}><Avatar name={c.person?.name||"用户"} image={c.person?.image}/><div><strong>{c.person?.name}</strong><p>{c.status==="ACCEPTED"?"已添加":c.status==="REJECTED"?"申请已拒绝":c.incoming?"请求添加你为好友":"等待对方通过"}</p></div>{c.status==="ACCEPTED"&&<button onClick={()=>openDirect(c.person)}>发消息</button>}{c.status==="PENDING"&&c.incoming&&<><button onClick={()=>run(()=>request(`contacts/${c.id}`,"PATCH",{status:"ACCEPTED"}))}>接受</button><button className="secondary" onClick={()=>run(()=>request(`contacts/${c.id}`,"PATCH",{status:"REJECTED"}))}>拒绝</button></>}<button className="text-button" onClick={()=>{if(window.confirm(`拉黑 ${c.person?.name}？拉黑期间双方无法私聊，解除后好友关系会自动恢复。`))run(()=>request(`users/${c.person.id}/block`,"POST",{}));}}>拉黑</button><button className="text-button" onClick={()=>{if(window.confirm("移除此联系人或申请？已有会话仍会保留。"))run(()=>request(`contacts/${c.id}`,"DELETE"));}}>移除</button></div>)}<button className="secondary" onClick={()=>setGroupModal(true)}>＋ 创建群聊</button>{blockedUsers.length>0&&<><h2>已拉黑</h2>{blockedUsers.map(item=><div className="list-row blocked-row" key={item.blockedId}><Avatar name={item.blocked.name} image={item.blocked.image}/><div><strong>{item.blocked.name}</strong><p>已阻止好友申请和私聊消息，解除后恢复好友关系</p></div><button className="secondary" disabled={busy} onClick={()=>run(()=>request(`users/${item.blockedId}/block`,"DELETE",{}))}>解除拉黑</button></div>)}</>}</section>}
      {tab==="favorites"&&<section className="panel-page"><p className="eyebrow">SAVED</p><h1>收藏的消息</h1><p className="muted">仅显示你仍有权访问的会话内容。</p>{!favorites.length&&<p>在消息下点击“收藏”，重要内容就会出现在这里。</p>}{favorites.map(f=><article className="card" key={f.messageId}><small>{f.message.conversation.name} · {f.message.sender.name}</small><p className="saved-text">{f.message.text}</p><button className="secondary" onClick={()=>{setSelected(f.message.conversationId);setTab("chat");}}>打开会话</button> <button className="text-button" onClick={()=>run(async()=>{await request(`messages/${f.messageId}/favorite`,"DELETE");setFavorites(await request<Favorite[]>("favorites"));})}>取消收藏</button></article>)}</section>}
      {tab==="documents"&&(mvp?<DocumentLibrary id={documentId} groupId={documentGroup} onOpen={openDocument} onBack={()=>{setDocumentId("");history.replaceState(null,"","/workspace");}}/>:<DocumentsWorkspace user={user} initialId={documentId} initialGroup={documentGroup}/>)}
      {tab==="settings"&&<SettingsPanel onSignOut={signOut}/>}{tab==="openim"&&<OpenIMPanel connection={openIMState}/>}
    </section>
    {forwarding&&<div className="modal-backdrop"><section className="modal forward-modal"><header><div><h2>转发消息</h2><p className="muted">选择目标会话</p></div><button className="icon-button" aria-label="关闭转发" onClick={()=>setForwarding(null)}>×</button></header><blockquote>{forwarding.text}</blockquote><div className="forward-list">{conversations.filter(c=>!c.settings.archived).map(c=><button className="secondary" disabled={busy} onClick={()=>forwardMessage(c.id)} key={c.id}><Avatar name={title(c)} image={peer(c)?.image} group={c.kind==="GROUP"}/><span>{title(c)}</span></button>)}</div></section></div>}
    {groupModal&&<div className="modal-backdrop"><form className="modal form-stack" onSubmit={createGroup}><header><h2>创建群聊</h2><button type="button" className="icon-button" aria-label="关闭" onClick={()=>setGroupModal(false)}>×</button></header><label>群名称<input name="name" maxLength={40} required placeholder="例如：产品讨论组"/></label><p>选择已添加的好友</p><div className="member-picker">{accepted.map(c=><label key={c.id}><input type="checkbox" name="userIds" value={c.person.id}/>{c.person.name}</label>)}{!accepted.length&&<p className="muted">请先添加至少一位好友。</p>}</div><button disabled={busy||!accepted.length}>创建群聊</button></form></div>}
  </main>;
}
