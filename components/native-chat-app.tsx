"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { BlackUserItem, ConversationItem, FriendApplicationItem, FriendUserItem, GroupItem, GroupMemberItem, MessageItem } from "@openim/wasm-client-sdk";
import { authClient } from "@/lib/auth-client";
import { latestText, mergeMessages, messageText, safeMediaURL } from "@/lib/native-message";
import { useNativeOpenIM } from "./use-native-openim";
import AuthScreen from "./auth-screen";
import Avatar from "./avatar";
import SettingsPanel from "./settings-panel";
import LegacyArchive from "./legacy-archive";
import ConversationSummaryPanel from "./conversation-summary";
import type { ConversationSummary } from "@/lib/ai-summary";
import DocumentsWorkspace, { DocumentCard, GroupDocuments } from "./documents-workspace";
import { documentMessage } from "@/lib/document-card";
import WorkspaceNav from "./workspace-nav";

type User = { id: string; name: string; image?: string | null };
function errorText(error: unknown) {
  return error instanceof Error ? error.message : typeof error === "object" && error && "errMsg" in error ? String(error.errMsg) : "操作失败，请重试";
}
export default function NativeChatApp() {
  const { data, isPending, error } = authClient.useSession();
  if (isPending) return <main className="loading-screen">正在读取登录状态…</main>;
  if (error) return <main className="loading-screen">无法连接账号数据库，请启动数据库后刷新。</main>;
  if (!data?.user) return <AuthScreen />;
  return <NativeWorkspace key={data.user.id} user={data.user} />;
}

function NativeWorkspace({ user }: { user: User }) {
  const { sdk, ready, status, revision } = useNativeOpenIM(user.id);
  const [tab, setTab] = useState("documents");
  const [documentId, setDocumentId] = useState("");
  const [documentGroup, setDocumentGroup] = useState("");
  const [workspaceRestored, setWorkspaceRestored] = useState(false);
  useEffect(() => { const id = new URLSearchParams(location.search).get("document"); if (id) { setDocumentId(id); setTab("documents"); } else { const saved = localStorage.getItem(`workspace-tab:${user.id}`); if (saved && ["documents", "chat", "contacts", "groups", "archive", "settings"].includes(saved)) setTab(saved); } setWorkspaceRestored(true); }, [user.id]);
  useEffect(() => { if (workspaceRestored) { localStorage.setItem(`workspace-tab:${user.id}`, tab); if (tab !== "documents") history.replaceState(null, "", "/workspace"); } }, [tab, user.id, workspaceRestored]);
  function openDocument(id: string, commentId?: string) { setDocumentId(id); setDocumentGroup(""); setTab("documents"); history.replaceState(null, "", `/workspace?document=${encodeURIComponent(id)}${commentId ? `&comment=${encodeURIComponent(commentId)}` : ""}`); }
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [friends, setFriends] = useState<FriendUserItem[]>([]);
  const [applications, setApplications] = useState<FriendApplicationItem[]>([]);
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [blacklist, setBlacklist] = useState<BlackUserItem[]>([]);
  const [current, setCurrent] = useState<ConversationItem>();
  const currentRef = useRef(current); currentRef.current = current;
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [historyBusy, setHistoryBusy] = useState(false);
  const historyLimit = useRef(50);
  const [draft, setDraft] = useState("");
  const [quote, setQuote] = useState<MessageItem>();
  const [file, setFile] = useState<File>();
  const pending = useRef<{ conversationID: string; text: string; quoteID?: string; file?: File; message: MessageItem } | undefined>(undefined);
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<User[]>([]);
  const [localRevision, setLocalRevision] = useState(0);
  const [groupForm, setGroupForm] = useState(false);
  const [details, setDetails] = useState(false);
  const [members, setMembers] = useState<GroupMemberItem[]>([]);
  const [filter, setFilter] = useState("");
  const [summary, setSummary] = useState<ConversationSummary>();
  const bottom = useRef<HTMLDivElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const lastRead = useRef("");
  const selectedID = current?.conversationID;
  const refresh = () => setLocalRevision(value => value + 1);
  async function run(action: () => Promise<unknown>) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setNotice("");
    try { await action(); refresh(); } catch (error) { setNotice(errorText(error)); }
    finally { busyRef.current = false; setBusy(false); }
  }
  useEffect(() => {
    if (!sdk || !ready) return;
    let cancelled = false;
    void Promise.all([sdk.getAllConversationList(), sdk.getFriendList(), sdk.getFriendApplicationListAsRecipient(), sdk.getJoinedGroupList(), sdk.getBlackList()])
      .then(([c, f, a, g, b]) => {
        if (cancelled) return;
        const visible = (c.data || []).filter(item => item.conversationType === 1 || item.conversationType === 3);
        // Hide old bridge notification conversations, whose sender is the administrator.
        setConversations(visible.filter(item => {
          try { const m = JSON.parse(item.latestMsg); return !(m.contentType === 110 && JSON.parse(m.customElem?.data || '{}').app === 'simple-chat'); } catch { return true; }
        }));
        setFriends(f.data || []); setApplications((a.data || []).filter(item => item.handleResult === 0)); setGroups(g.data || []); setBlacklist(b.data || []);
        const active = visible.find(item => item.conversationID === currentRef.current?.conversationID);
        if (active) setCurrent(active);
      }).catch(error => { if (!cancelled) setNotice(errorText(error)); });
    return () => { cancelled = true; };
  }, [sdk, ready, revision, localRevision]);
  useEffect(() => {
    if (!sdk || !ready || !selectedID || tab !== "chat") return;
    let cancelled = false;
    setHistoryBusy(true);
    void sdk.getAdvancedHistoryMessageList({ conversationID: selectedID, count: historyLimit.current, startClientMsgID: "", viewType: 0 }).then(async result => {
      if (cancelled) return;
      if (result.data.errCode) throw new Error(result.data.errMsg);
      const next = mergeMessages([], result.data.messageList || []);
      setMessages(next); setHasMore(!result.data.isEnd);
      const readKey = `${selectedID}:${next.at(-1)?.clientMsgID}`;
      if (document.visibilityState === "visible" && lastRead.current !== readKey) {
        await sdk.markConversationMessageAsRead(selectedID);
        if (!cancelled) lastRead.current = readKey;
      }
    }).catch(error => { if (!cancelled) setNotice(errorText(error)); }).finally(() => { if (!cancelled) setHistoryBusy(false); });
    return () => { cancelled = true; };
  }, [sdk, ready, selectedID, tab, revision, localRevision]);
  useEffect(() => {
    const update = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  useEffect(() => { if (following.current) bottom.current?.scrollIntoView({ block: "end" }); }, [messages.at(-1)?.clientMsgID]);
  useEffect(() => {
    if (!sdk || !ready || !current?.groupID || !details) { setMembers([]); return; }
    let cancelled = false;
    void (async () => {
      const all: GroupMemberItem[] = [];
      for (let offset = 0; ; offset += 100) {
        const { data } = await sdk.getGroupMemberList({ groupID: current.groupID, filter: 0, offset, count: 100 });
        if (cancelled) return;
        all.push(...data); if (data.length < 100) break;
      }
      setMembers(all);
    })().catch(error => { if (!cancelled) setNotice(errorText(error)); });
    return () => { cancelled = true; };
  }, [sdk, ready, current?.groupID, details, revision, localRevision]);
  function select(conversation: ConversationItem) {
    setSummary(undefined);
    setCurrent(conversation); setTab("chat"); setMessages([]); setQuote(undefined); setFile(undefined); setDetails(false);
    historyLimit.current = 50; following.current = true;
    setDraft(localStorage.getItem(`openim-draft:${user.id}:${conversation.conversationID}`) || conversation.draftText || "");
  }
  async function open(sourceID: string, sessionType: number) { if (sdk) select((await sdk.getOneConversation({ sourceID, sessionType })).data); }
  function changeDraft(value: string) {
    setDraft(value);
    if (selectedID) localStorage.setItem(`openim-draft:${user.id}:${selectedID}`, value);
  }
  async function send(event: FormEvent) {
    event.preventDefault();
    if (!sdk || !ready || !current || (!draft.trim() && !file)) return;
    const target = current; const text = draft.trim(); const sendingFile = file;
    await run(async () => {
      if (!pending.current || pending.current.conversationID !== target.conversationID || pending.current.text !== text || pending.current.file !== sendingFile || pending.current.quoteID !== quote?.clientMsgID) {
        let message: MessageItem;
        if (sendingFile) {
          if (sendingFile.size > 10 * 1024 * 1024) throw new Error("附件不能超过 10 MB");
          message = (await sdk.createFileMessageByFile({ file: sendingFile, filePath: "", fileName: sendingFile.name, fileSize: sendingFile.size, uuid: crypto.randomUUID(), sourceUrl: "", fileType: sendingFile.type })).data;
        } else message = quote ? (await sdk.createQuoteMessage({ text, message: JSON.stringify(quote) })).data : (await sdk.createTextMessage(text)).data;
        pending.current = { conversationID: target.conversationID, text, file: sendingFile, quoteID: quote?.clientMsgID, message };
      }
      const sent = await sdk.sendMessage({ recvID: target.userID || "", groupID: target.groupID || "", message: pending.current.message });
      pending.current = undefined;
      const remainingDraft = sendingFile ? text : "";
      const draftKey = `openim-draft:${user.id}:${target.conversationID}`;
      if (remainingDraft) localStorage.setItem(draftKey, remainingDraft);
      else localStorage.removeItem(draftKey);
      if (currentRef.current?.conversationID === target.conversationID) {
        setMessages(previous => mergeMessages(previous, [sent.data])); setFile(undefined); setQuote(undefined);
        // A file and its caption are separate messages; keep the caption ready to send.
        setDraft(remainingDraft); following.current = true;
      }
    });
  }
  async function search(event: FormEvent) {
    event.preventDefault();
    await run(async () => {
      const response = await fetch(`/api/openim/users?q=${encodeURIComponent(query)}`);
      const result = await response.json(); if (!response.ok) throw new Error(result.error); setPeople(result);
    });
  }
  async function summarize() {
    const conversationID = current?.conversationID;
    const body = { title: (current?.showName || "聊天").slice(0,100), messages: messages.filter(m=>[101,106,114].includes(m.contentType)).slice(-120).map(m=>({id:m.clientMsgID,text:messageText(m).slice(0,500),createdAt:new Date(m.sendTime).toISOString(),sender:{name:(m.senderNickname||"成员").slice(0,100)}})) };
    while (new TextEncoder().encode(JSON.stringify(body)).length > 15000) body.messages.shift();
    if (!body.messages.length) throw new Error("暂无可摘要的文字消息");
    const response = await fetch("/api/openim/summary", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(130000)});
    const result = await response.json(); if (!response.ok) throw new Error(result.error);
    if (currentRef.current?.conversationID === conversationID) setSummary(result);
  }
  async function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!sdk) return;
    const form = new FormData(event.currentTarget);
    await run(async () => {
      const result = await sdk.createGroup({ groupInfo: { groupName: String(form.get("name")).trim(), groupType: 2 }, memberUserIDs: form.getAll("member").map(String) });
      setGroupForm(false); await open(result.data.groupID, 3);
    });
  }
  const group = groups.find(item => item.groupID === current?.groupID);
  const myRole = members.find(item => item.userID === user.id)?.roleLevel || 20;
  const signOut = () => void run(async () => { await sdk?.logout(); await authClient.signOut(); location.reload(); });
  return <main className="workspace native-workspace">
    <WorkspaceNav mode="native" active={tab} user={user} pendingContacts={applications.length} onChange={key => { setTab(key); refresh(); }} onSignOut={signOut}/>
    <section className="native-main">
      <div className="native-status" role="status"><span>{status}</span>{!ready&&<button className="secondary" onClick={()=>location.reload()}>重新连接</button>}</div>
      {notice&&<div className="global-notice" role="alert">{notice}<button onClick={()=>setNotice("")}>关闭</button></div>}
      {tab==='documents'&&<DocumentsWorkspace user={user} initialId={documentId} initialGroup={documentGroup}/>}
      {tab==='settings'&&<SettingsPanel onSignOut={signOut}/>}
      {tab==='archive'&&<LegacyArchive/>}
      {tab==='contacts'&&<section className="panel-page"><h1>联系人</h1><form className="inline-form" onSubmit={search}><input aria-label="搜索用户" placeholder="搜索名字或完整邮箱" value={query} onChange={e=>setQuery(e.target.value)}/><button disabled={!ready||busy}>搜索</button></form>
        {people.map(person=><article className="native-person card" key={person.id}><Avatar name={person.name} image={person.image}/><strong>{person.name}</strong><button className="secondary" disabled={!ready||busy||friends.some(f=>f.userID===person.id)} onClick={()=>void run(()=>sdk!.addFriend({toUserID:person.id,reqMsg:"希望添加你为好友"}))}>添加好友</button></article>)}
        <h2>好友申请</h2>{!applications.length&&<p className="muted">暂无待处理申请</p>}{applications.map(item=><article className="native-person card" key={item.fromUserID}><strong>{item.fromNickname}</strong><span>{item.reqMsg}</span><button disabled={!ready||busy} className="secondary" onClick={()=>void run(()=>sdk!.acceptFriendApplication({toUserID:item.fromUserID,handleMsg:""}))}>接受</button><button disabled={!ready||busy} className="secondary" onClick={()=>void run(()=>sdk!.refuseFriendApplication({toUserID:item.fromUserID,handleMsg:""}))}>拒绝</button></article>)}
        <h2>我的好友</h2>{friends.map(person=><article className="native-person card" key={person.userID}><Avatar name={person.nickname} image={person.faceURL}/><strong>{person.remark||person.nickname}</strong><button className="secondary" disabled={!ready||busy} onClick={()=>void run(()=>open(person.userID,1))}>发消息</button><button className="text-button" disabled={!ready||busy} onClick={()=>{if(confirm('移除这位好友？'))void run(()=>sdk!.deleteFriend(person.userID));}}>移除</button><button className="text-button" disabled={!ready||busy} onClick={()=>void run(()=>sdk!.addBlack({toUserID:person.userID}))}>拉黑</button></article>)}
        {!!blacklist.length&&<h2>已拉黑</h2>}{blacklist.map(person=><article className="native-person card" key={person.userID}><strong>{person.nickname}</strong><button disabled={!ready||busy} className="secondary" onClick={()=>void run(()=>sdk!.removeBlack(person.userID))}>解除拉黑</button></article>)}
      </section>}
      {tab==='groups'&&<section className="panel-page"><h1>我的群组</h1><button className="primary" disabled={!ready} onClick={()=>setGroupForm(true)}>创建群聊</button>{groups.map(item=><article className="native-person card" key={item.groupID}><Avatar name={item.groupName} group/><strong>{item.groupName}</strong><span>{item.memberCount} 人</span><button className="secondary" disabled={!ready||busy} onClick={()=>void run(()=>open(item.groupID,3))}>进入群聊</button></article>)}</section>}
      {tab==='chat'&&<div className={`native-chat ${current?'has-selection':''}`}><aside className="conversation-list"><header><h1>对话</h1><button className="icon-button" aria-label="创建群聊" disabled={!ready} onClick={()=>setGroupForm(true)}>＋</button></header><input aria-label="搜索会话" placeholder="搜索会话" value={filter} onChange={e=>setFilter(e.target.value)}/><div className="conversation-scroll">{conversations.filter(c=>c.showName.includes(filter)).sort((a,b)=>Number(b.isPinned)-Number(a.isPinned)||b.latestMsgSendTime-a.latestMsgSendTime).map(c=><button key={c.conversationID} className={`conversation ${selectedID===c.conversationID?'selected':''}`} onClick={()=>select(c)}><Avatar name={c.showName} image={c.faceURL} group={!!c.groupID}/><div><strong>{c.showName}{c.isPinned?' · 置顶':''}</strong><p>{latestText(c.latestMsg)}</p></div>{c.unreadCount>0&&<span className="unread">{c.unreadCount}</span>}</button>)}</div></aside>
        <section className="native-room">{!current?<div className="feed-empty">选择一个会话，或从联系人发起聊天</div>:<><header className="room-header"><button className="secondary native-back" onClick={()=>setCurrent(undefined)}>返回</button><Avatar name={current.showName} image={current.faceURL} group={!!current.groupID}/><h2>{current.showName}</h2><button className="secondary" onClick={()=>setDetails(!details)}>会话详情</button></header>
          {details&&<section className="native-details"><div className="native-person"><button className="secondary" disabled={!ready||busy} onClick={()=>void run(()=>sdk!.setConversation({conversationID:current.conversationID,isPinned:!current.isPinned}))}>{current.isPinned?'取消置顶':'置顶'}</button><button className="secondary" disabled={!ready||busy} onClick={()=>void run(()=>sdk!.setConversation({conversationID:current.conversationID,recvMsgOpt:current.recvMsgOpt===2?0:2}))}>{current.recvMsgOpt===2?'取消免打扰':'免打扰'}</button><button className="secondary" disabled={busy} onClick={()=>void run(summarize)}>AI 摘要</button></div>
            {current.groupID&&<><p>{group?.notification||'暂无群公告'}</p>{myRole>=60&&<button className="secondary" disabled={!ready||busy} onClick={()=>{const text=prompt('群公告',group?.notification||'');if(text!==null)void run(()=>sdk!.setGroupInfo({groupID:current.groupID,notification:text}));}}>修改群公告</button>}
              {members.map(member=><div className="native-person" key={member.userID}><span>{member.nickname} · {member.roleLevel===100?'群主':member.roleLevel===60?'管理员':'成员'}</span>{myRole===100&&member.userID!==user.id&&<button className="text-button" disabled={!ready||busy} onClick={()=>void run(()=>sdk!.setGroupMemberInfo({groupID:current.groupID,userID:member.userID,roleLevel:member.roleLevel===60?20:60}))}>切换管理员</button>}{myRole>member.roleLevel&&<button className="text-button" disabled={!ready||busy} onClick={()=>{if(confirm('移除该成员？'))void run(()=>sdk!.kickGroupMember({groupID:current.groupID,userIDList:[member.userID],reason:""}));}}>移除</button>}</div>)}
              <details><summary>邀请好友入群</summary>{friends.filter(friend=>!members.some(m=>m.userID===friend.userID)).map(friend=><button key={friend.userID} disabled={!ready||busy} className="secondary" onClick={()=>void run(()=>sdk!.inviteUserToGroup({groupID:current.groupID,userIDList:[friend.userID],reason:""}))}>{friend.nickname}</button>)}</details>
              <button className="danger" disabled={!ready||busy} onClick={()=>{if(confirm(myRole===100?'解散这个群？':'退出这个群？'))void run(async()=>{if(myRole===100)await sdk!.dismissGroup(current.groupID);else await sdk!.quitGroup(current.groupID);setCurrent(undefined);});}}>{myRole===100?'解散群聊':'退出群聊'}</button></>}
          </section>}
          {current.groupID&&<GroupDocuments groupId={current.groupID} onOpen={openDocument} onCreate={()=>{setDocumentId("");setDocumentGroup(current.groupID);setTab("documents");}}/>}
          {summary&&<ConversationSummaryPanel summary={summary} onClose={()=>setSummary(undefined)}/>}
          <div className="message-feed" role="log" aria-label="聊天记录" ref={feed} onScroll={()=>{const e=feed.current;if(e)following.current=e.scrollHeight-e.scrollTop-e.clientHeight<160;}}>
            {hasMore&&<button className="secondary" disabled={historyBusy} onClick={()=>{historyLimit.current+=50;refresh();}}>加载更早消息</button>}
            {messages.map((message,index)=>{const own=message.sendID===user.id;const show=index===0||messages[index-1].sendID!==message.sendID||new Date(messages[index-1].sendTime).toDateString()!==new Date(message.sendTime).toDateString();return <article key={message.clientMsgID} className={`native-message ${own?'own':''}`}>
              {show&&<div className="native-sender"><Avatar name={message.senderNickname||'系统'} image={message.senderFaceUrl}/><strong>{message.senderNickname||'系统'}</strong></div>}
              <div className="msg-bubble">{message.quoteElem&&<blockquote>{messageText(message.quoteElem.quoteMessage)}</blockquote>}<div>{documentMessage(message)?<DocumentCard id={documentMessage(message)!.id} commentId={documentMessage(message)!.commentId} onOpen={openDocument}/>:messageText(message)}</div>{safeMediaURL(message.fileElem?.sourceUrl)&&<a href={safeMediaURL(message.fileElem?.sourceUrl)} target="_blank" rel="noreferrer">下载附件</a>}{safeMediaURL(message.pictureElem?.sourcePicture.url)&&<img alt="聊天图片" src={safeMediaURL(message.pictureElem?.sourcePicture.url)} style={{maxWidth:'100%',maxHeight:280}}/>}</div>
              <div className="native-meta"><time>{new Date(message.sendTime).toLocaleString('zh-CN')}</time>{own&&<span>{message.isRead?'已读':'已发送'}</span>}{message.contentType<1200&&<button disabled={!ready||busy} onClick={()=>setQuote(message)}>引用</button>}{own&&message.contentType<1200&&Date.now()-message.sendTime<120000&&<button disabled={!ready||busy} onClick={()=>{if(confirm('撤回这条消息？'))void run(()=>sdk!.revokeMessage({conversationID:current.conversationID,clientMsgID:message.clientMsgID}));}}>撤回</button>}</div>
            </article>;})}<div ref={bottom}/></div>
          <form className="native-composer" onSubmit={send}>{quote&&<div>引用：{messageText(quote)} <button type="button" onClick={()=>setQuote(undefined)}>取消</button></div>}<textarea disabled={busy} aria-label="消息内容" placeholder={ready?'输入消息…':'连接恢复后可发送'} maxLength={4000} value={draft} onChange={e=>changeDraft(e.target.value)}/><div className="native-person"><label className="secondary">选择附件<input aria-label="选择附件" type="file" disabled={!ready||busy} onChange={e=>setFile(e.target.files?.[0])}/></label>{file&&<button type="button" onClick={()=>setFile(undefined)}>{file.name} ×</button>}<button className="primary" disabled={!ready||busy||(!draft.trim()&&!file)}>发送</button></div></form>
        </>}</section></div>}
    </section>
    {groupForm&&<div className="modal-backdrop"><form className="modal form-stack" onSubmit={createGroup}><h2>创建群聊</h2><input name="name" aria-label="群名称" placeholder="群名称" maxLength={60} required/><div className="native-member-picker">{friends.map(friend=><label key={friend.userID}><input type="checkbox" name="member" value={friend.userID}/>{friend.nickname}</label>)}</div><button disabled={!ready||busy}>创建</button><button className="secondary" type="button" onClick={()=>setGroupForm(false)}>取消</button></form></div>}
  </main>;
}
