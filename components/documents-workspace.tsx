"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { documentRequest, lineChanges, resolveAnchor, type Comment, type DocMeta, type Member, type Version } from "@/lib/document-client";
import dynamic from "next/dynamic";
import type { EditorHandle } from "./document-editor";

const DocumentEditor = dynamic(() => import("./document-editor"));
import Avatar from "./avatar";

type User = { id: string; name: string; image?: string | null };
type Detail = { document: DocMeta; role: number; members: Member[]; comments: Comment[]; deleted?: boolean; websocketUrl?: string };
export default function DocumentsWorkspace({ user, initialId, initialGroup }: { user: User; initialId?: string; initialGroup?: string }) {
  const [documents, setDocuments] = useState<DocMeta[]>([]), [groups, setGroups] = useState<{ id: string; name: string }[]>([]);
  const [selected, setSelected] = useState(initialId || ""), [query, setQuery] = useState(""), [group, setGroup] = useState(initialGroup || "");
  const [creating, setCreating] = useState(!!initialGroup), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false), [loaded, setLoaded] = useState(false);
  useEffect(() => { if (initialId) setSelected(initialId); }, [initialId]);
  useEffect(() => { if (initialGroup) setGroup(initialGroup); }, [initialGroup]);
  const refresh = useCallback(async () => {
    const result = await documentRequest<{ documents: DocMeta[]; groups: { id: string; name: string }[] }>(`?q=${encodeURIComponent(query)}&group=${encodeURIComponent(group)}`);
    setDocuments(result.documents); setGroups(result.groups); setLoaded(true);
  }, [query, group]);
  useEffect(() => {
    let stopped = false, timer: ReturnType<typeof setTimeout>;
    const tick = async () => { try { const result = await documentRequest<{ documents: DocMeta[]; groups: { id: string; name: string }[] }>(`?q=${encodeURIComponent(query)}&group=${encodeURIComponent(group)}`); if (!stopped) { setDocuments(result.documents); setGroups(result.groups); setLoaded(true); } } catch (e) { if (!stopped) setNotice((e as Error).message); } finally { if (!stopped) timer = setTimeout(tick, 8000); } };
    const debounce = setTimeout(() => void tick(), 200);
    return () => { stopped = true; clearTimeout(debounce); clearTimeout(timer); };
  }, [query, group]);
  function open(id: string) { setSelected(id); history.replaceState(null, "", `/workspace?document=${encodeURIComponent(id)}`); }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget); setBusy(true); setNotice("");
    try {
      const result = await documentRequest<{ document: DocMeta; warning?: string }>("", "POST", { title: form.get("title"), groupId: form.get("group") });
      setCreating(false); open(result.document.id); if (result.warning) setNotice(result.warning); await refresh();
    } catch (e) { setNotice((e as Error).message); } finally { setBusy(false); }
  }
  function highlight(value: string) { if (!query) return value; const at = value.toLocaleLowerCase().indexOf(query.toLocaleLowerCase()); return at < 0 ? value : <>{value.slice(0, at)}<mark>{value.slice(at, at + query.length)}</mark>{value.slice(at + query.length)}</>; }
  return <section className={`documents-workspace ${selected ? "document-selected" : ""}`}>
    <aside className="document-library"><header><h1>协作文档</h1><button aria-label="新建文档" className="primary" onClick={() => setCreating(true)} disabled={!groups.length}>＋ 新建</button></header>
      <label><span className="sr-only">搜索文档标题或内容</span><input aria-label="搜索文档标题或内容" placeholder="搜索标题或正文" value={query} onChange={e => setQuery(e.target.value)}/></label>
      <select aria-label="按群筛选" value={group} onChange={e => setGroup(e.target.value)}><option value="">所有群组</option>{groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
      <small className="document-sort">按最近编辑排序</small><div className="document-list">{documents.map(doc => <button className={selected === doc.id ? "selected" : ""} key={doc.id} onClick={() => open(doc.id)}><strong>{highlight(doc.title)}</strong><span>{doc.groupName} · {doc.online || 0} 人在线</span>{doc.snippet && <p>{highlight(doc.snippet)}</p>}<time>{new Date(doc.updatedAt).toLocaleString("zh-CN")}</time></button>)}
      {loaded && !documents.length && <p className="muted">{groups.length ? "没有找到文档。新建一篇，与群成员一起编辑。" : "先在聊天中创建或加入群组，再创建协作文档。"}</p>}</div>
    </aside><section className="document-main">{notice && <div className="global-notice" role="alert">{notice}<button onClick={() => setNotice("")}>关闭</button></div>}
      {selected ? <DocumentDetail key={selected} id={selected} user={user} onBack={() => { setSelected(""); history.replaceState(null, "", "/workspace"); }} onChanged={() => void refresh().catch(e => setNotice(e.message))}/> : <div className="document-welcome"><span aria-hidden="true">▤</span><h2>让讨论成为共同的文档</h2><p>从群聊开始，记录想法、一起修改、留下评论。<br/>每一次修改，都留有回来的路。</p><button className="primary" disabled={!groups.length} onClick={() => setCreating(true)}>新建协作文档</button></div>}
    </section>{creating && <div className="modal-backdrop"><form className="modal form-stack" onSubmit={create}><h2>新建协作文档</h2>{notice&&<p className="error" role="alert">{notice}</p>}<label>文档标题<input name="title" aria-label="文档标题" autoFocus required maxLength={100}/></label><label>所属群组<select name="group" aria-label="文档所属群组" required defaultValue={group || groups[0]?.id}>{groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label><p className="muted">群成员可编辑，群主和管理员可管理文档。创建后自动发送群聊卡片。</p><button className="primary" disabled={busy || !groups.length}>创建文档</button><button className="secondary" type="button" disabled={busy} onClick={() => setCreating(false)}>取消</button></form></div>}
  </section>;
}

function DocumentDetail({ id, user, onBack, onChanged }: { id: string; user: User; onBack: () => void; onChanged: () => void }) {
  const [detail, setDetail] = useState<Detail>(), [error, setError] = useState(""), [denied, setDenied] = useState(false), [busy, setBusy] = useState(false);
  const [content, setContent] = useState(""), [panel, setPanel] = useState("comments"), [versions, setVersions] = useState<Version[]>([]), [version, setVersion] = useState<Version>();
  const [selection, setSelection] = useState<{ quote: string; anchor: Comment["anchor"] }>(), [commentText, setCommentText] = useState(""), [mentions, setMentions] = useState<string[]>([]), [reply, setReply] = useState<Comment>(), [unresolved, setUnresolved] = useState(false);
  const handle = useRef<EditorHandle | null>(null);
  const [focused, setFocused] = useState("");
  const refresh = useCallback(async () => { const result = await documentRequest<Detail>(`/${id}`); setDetail(result); if (result.deleted) setDenied(true); }, [id]);
  useEffect(() => {
    let stopped = false, timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const result = await documentRequest<Detail>(`/${id}`);
        if (!stopped) { setDetail(result); if (result.deleted) setDenied(true); }
      } catch (e) { if (!stopped) { setError((e as Error).message); if ([401, 403, 404, 410].includes((e as Error & { status: number }).status)) setDenied(true); } }
      finally { if (!stopped) timer = setTimeout(tick, 5000); }
    }; void tick(); return () => { stopped = true; clearTimeout(timer); };
  }, [id]);
  useEffect(() => { const commentId = new URLSearchParams(location.search).get("comment"); if (commentId) { setFocused(commentId); const element = document.getElementById(`comment-${commentId}`); element?.scrollIntoView({ block: "center" }); } }, [detail?.comments?.length]);
  async function run(work: () => Promise<unknown>) { if (busy) return; setBusy(true); setError(""); try { await work(); await refresh(); onChanged(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } }
  async function historyPanel() { setPanel("versions"); const result = await documentRequest<{ versions: Version[] }>(`/${id}/versions`); setVersions(result.versions); }
  function download() { const blob = new Blob([content], { type: "text/markdown;charset=utf-8" }); const href = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = href; a.download = `${detail?.document.title || "文档"}.md`; a.click(); setTimeout(() => URL.revokeObjectURL(href), 1000); }
  function print() { document.body.classList.add("printing-document"); window.print(); document.body.classList.remove("printing-document"); }
  async function comment(event: FormEvent) {
    event.preventDefault();
    await run(async () => {
      const target = reply || selection;
      const result = await documentRequest<{ warning?: string }>(`/${id}/comments`, "POST", { text: commentText, mentions, quote: target?.quote || "", anchor: target?.anchor || { start: "", end: "" }, ...(reply ? { parentId: reply.id } : {}) });
      setCommentText(""); setMentions([]); setSelection(undefined); setReply(undefined); if (result.warning) setError(result.warning);
    });
  }
  function focusComment(comment: Comment) {
    setFocused(comment.id);
    if (!handle.current) return;
    const range = resolveAnchor(handle.current.doc, comment.anchor);
    if (range) { handle.current.view.dispatch({ selection: { anchor: range.from, head: range.to }, scrollIntoView: true }); handle.current.view.focus(); }
  }
  const memberName = (id: string) => detail?.members.find(m => m.id === id)?.name || "已离群成员";
  const owner = (detail?.role || 0) >= 60;
  const changes = version ? lineChanges(version.content, content) : null;
  if (denied) return <div className="document-welcome"><h2>{detail?.deleted ? "文档已删除" : "无法访问此文档"}</h2><p>{error || "文档所有者已删除文档。"}</p><button className="secondary" onClick={onBack}>返回文档列表</button></div>;
  if (!detail) return <div className="document-welcome"><p>{error || "正在加载文档…"}</p><button className="secondary" onClick={onBack}>返回文档列表</button></div>;
  return <><header className="document-heading"><button className="secondary" onClick={onBack}>返回</button><div><h2>{detail.document.title}</h2><small>{owner ? "文档管理者" : "协作者"} · {detail.members.length} 位群成员可访问</small></div><div className="document-actions"><button className="secondary" disabled={busy} onClick={() => void run(() => documentRequest(`/${id}/share`, "POST"))}>分享到群</button><button className="secondary" onClick={download}>导出 Markdown</button><button className="secondary" onClick={print}>导出 PDF</button>{owner && <details><summary>管理</summary><button disabled={busy} onClick={() => { const title = prompt("新文档标题", detail.document.title); if (title?.trim()) void run(() => documentRequest(`/${id}`, "PATCH", { title })); }}>重命名</button><button className="danger" disabled={busy} onClick={() => { if (confirm("删除此文档？历史群聊卡片将显示文档已删除。")) void run(() => documentRequest(`/${id}`, "DELETE")); }}>删除文档</button></details>}</div></header>
    {error && <div className="global-notice" role="alert">{error}<button onClick={() => setError("")}>关闭</button></div>}
    <div className="document-body"><DocumentEditor id={id} members={detail.members} websocketUrl={detail.websocketUrl} user={user} onReady={value => { handle.current = value; }} onContent={setContent} onSelection={setSelection}/><aside className="document-discussion"><nav><button className={panel === "comments" ? "selected" : ""} onClick={() => setPanel("comments")}>评论 {detail.comments.filter(c => !c.parentId && !c.resolved).length}</button><button className={panel === "versions" ? "selected" : ""} disabled={busy} onClick={() => void run(historyPanel)}>版本历史</button></nav>
      {panel === "comments" ? <><label className="document-filter"><input type="checkbox" checked={unresolved} onChange={e => setUnresolved(e.target.checked)}/>只看未解决</label><div className="document-comment-list">{detail.comments.filter(c => !c.parentId && (!unresolved || !c.resolved)).map(c => <article id={`comment-${c.id}`} key={c.id} className={`document-comment ${focused === c.id ? "focused" : ""}`}><header><Avatar name={memberName(c.actorId)} image={detail.members.find(m => m.id === c.actorId)?.image}/><strong>{memberName(c.actorId)}</strong><small>{c.resolved ? "已解决" : "未解决"}</small></header>{c.quote && <button className="document-quote" onClick={() => focusComment(c)}>{c.quote}<small>{handle.current && !resolveAnchor(handle.current.doc, c.anchor) ? "位置已失效" : "定位原文"}</small></button>}<p>{c.text}</p>{!!c.mentions.length && <small>{c.mentions.map(id => `@${memberName(id)}`).join(" ")}</small>}<time>{new Date(c.createdAt).toLocaleString("zh-CN")}</time><div className="document-comment-actions"><button disabled={busy} onClick={() => { setReply(c); setPanel("comments"); }}>回复</button><button disabled={busy} onClick={() => void run(() => documentRequest(`/${id}/comments/${c.id}`, "PATCH", { resolved: !c.resolved }))}>{c.resolved ? "重新打开" : "解决"}</button>{(owner || c.actorId === user.id) && <button disabled={busy} onClick={() => { if (confirm("删除评论及其回复？")) void run(() => documentRequest(`/${id}/comments/${c.id}`, "DELETE")); }}>删除</button>}</div>{detail.comments.filter(r => r.parentId === c.id).map(r => <div id={`comment-${r.id}`} className={`document-reply ${focused===r.id?"focused":""}`} key={r.id}><strong>{memberName(r.actorId)}</strong><p>{r.text}</p>{(owner || r.actorId === user.id) && <button disabled={busy} onClick={() => void run(() => documentRequest(`/${id}/comments/${r.id}`, "DELETE"))}>删除回复</button>}</div>)}</article>)}{!detail.comments.length && <p className="muted">选中左侧原文添加评论，或直接留下文档讨论。</p>}</div>
      <form className="document-comment-form" onSubmit={comment}>{(reply || selection) && <div className="document-selection">{reply ? `回复 ${memberName(reply.actorId)}` : `评论选区：${selection?.quote}`}<button type="button" onClick={() => { setSelection(undefined); setReply(undefined); }}>取消</button></div>}<textarea aria-label="评论内容" placeholder="留下评论，输入 @ 提及群成员" value={commentText} maxLength={2000} onChange={e => setCommentText(e.target.value)}/>{/@[^\s@]*$/.test(commentText) && <div className="document-mention-picker">{detail.members.filter(m => m.name.includes(commentText.split("@").at(-1) || "")).map(m => <button type="button" key={m.id} onClick={() => { setMentions(v => [...new Set([...v, m.id])]); setCommentText(v => v.replace(/@[^\s@]*$/, `@${m.name} `)); }}>{m.name}</button>)}</div>}{!!mentions.length && <div className="document-mentions">{mentions.map(id => <button type="button" key={id} onClick={() => setMentions(v => v.filter(m => m !== id))}>@{memberName(id)} ×</button>)}</div>}<button className="primary" disabled={busy || !commentText.trim()}>发布评论</button></form></> : <div className="document-version-list"><button className="secondary" disabled={busy} onClick={() => void run(async () => { await documentRequest(`/${id}/snapshot`, "POST"); await historyPanel(); })}>保存版本快照</button>{versions.map((v, index) => { const diff = lineChanges(versions[index + 1]?.content || "", v.content); return <button key={v.id} className={version?.id === v.id ? "selected" : ""} onClick={() => setVersion(v)}><strong>{new Date(v.createdAt).toLocaleString("zh-CN")}</strong><span>{memberName(v.actorId)} · {({ create: "初始版本", manual: "手动快照", automatic: "自动快照", restore: "回滚版本", "before-restore": "回滚前备份", "last-disconnect": "离开时快照" } as Record<string, string>)[v.reason] || v.reason}</span><small>+{diff.added.length} / −{diff.removed.length} 行</small></button>; })}{version && changes && <section className="document-diff"><h3>与当前内容对比</h3><p>从第 {changes.prefix + 1} 行起：新增 {changes.added.length} 行，删除 {changes.removed.length} 行</p><pre>{changes.removed.map((line, i) => <div className="removed" key={`r${i}`}>− {line}</div>)}{changes.added.map((line, i) => <div className="added" key={`a${i}`}>+ {line}</div>)}</pre>{owner && <button className="secondary" disabled={busy} onClick={() => { if (confirm("恢复此版本？当前内容会保存为回滚前备份，可再次恢复。")) void run(async () => { await documentRequest(`/${id}/restore`, "POST", { versionId: version.id }); await historyPanel(); }); }}>恢复此版本</button>}</section>}</div>}
    </aside></div></>;
}

export function DocumentCard({ id, commentId, onOpen, readOnly = false }: { id: string; commentId?: string; onOpen: (id: string, commentId?: string) => void; readOnly?: boolean }) {
  const [metadata, setMetadata] = useState<{ document: DocMeta; members?: Member[]; online?: number; deleted?: boolean }>(), [error, setError] = useState("");
  useEffect(() => {
    let stopped = false, timer: ReturnType<typeof setTimeout>;
    const tick = async () => { try { const result = await documentRequest<typeof metadata>(`/${id}`); if (!stopped) { setMetadata(result); setError(""); } } catch (e) { if (!stopped) { setMetadata(undefined); setError((e as Error).message); } } finally { if (!stopped) timer = setTimeout(tick, 10000); } }; void tick();
    return () => { stopped = true; clearTimeout(timer); };
  }, [id]);
  const creator = metadata?.members?.find(m => m.id === metadata.document.creatorId);
  return <section className={`document-message-card ${metadata?.deleted ? "deleted" : ""}`}><small>{readOnly ? "群文档" : commentId ? "文档评论提及" : "协作文档"}</small><strong>{metadata?.document.title || (error ? "文档不可用" : "正在读取文档…")}</strong>{creator && <span><Avatar name={creator.name} image={creator.image}/>{creator.name}</span>}<p>{metadata?.deleted ? "文档已删除" : error || (metadata ? new Date(metadata.document.updatedAt).toLocaleString("zh-CN") : "")}</p><button className="secondary" disabled={!!metadata?.deleted || !!error || !metadata} onClick={() => onOpen(id, commentId)}>{readOnly ? "查看文档" : commentId ? "查看评论" : "立即编辑"}</button></section>;
}

export function GroupDocuments({ groupId, onOpen, onCreate }: { groupId: string; onOpen: (id: string) => void; onCreate: () => void }) {
  const [recent, setRecent] = useState<DocMeta[]>([]), [hint, setHint] = useState("");
  const seen = useRef(new Map<string, string>());
  useEffect(() => {
    let stopped = false, timer: ReturnType<typeof setTimeout>, hintTimer: ReturnType<typeof setTimeout>;
    const tick = async () => { try { const result = await documentRequest<{ documents: DocMeta[] }>(`?group=${encodeURIComponent(groupId)}`); if (!stopped) {
      const active = result.documents.slice(0, 3); setRecent(active);
      const editing = active.find(d => d.editors?.length && seen.current.get(d.id) !== d.updatedAt && Date.now() - new Date(d.updatedAt).getTime() < 20000);
      active.forEach(d => seen.current.set(d.id, d.updatedAt));
      if (editing) { setHint(`${editing.editors!.join("、")} 正在编辑文档《${editing.title}》`); clearTimeout(hintTimer); hintTimer = setTimeout(() => setHint(""), 3000); }
    } } catch { if (!stopped) setHint("文档服务暂不可用"); } finally { if (!stopped) timer = setTimeout(tick, 8000); } }; void tick();
    return () => { stopped = true; clearTimeout(timer); clearTimeout(hintTimer); };
  }, [groupId]);
  return <div className="group-documents"><button className="secondary" onClick={onCreate}>在线文档</button>{recent.map(doc => <button key={doc.id} onClick={() => onOpen(doc.id)}>{doc.title}</button>)}{hint && <small>{hint}</small>}</div>;
}
