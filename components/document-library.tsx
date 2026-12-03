"use client";

import { useEffect, useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { documentRequest, type DocMeta } from "@/lib/document-client";

type Library = { documents: DocMeta[]; groups: { id: string; name: string }[] };
type Preview = { document: DocMeta; creatorName?: string; content: string };

export default function DocumentLibrary({ id, groupId, onOpen, onBack }: {
  id: string;
  groupId: string;
  onOpen: (id: string) => void;
  onBack: () => void;
}) {
  const [library, setLibrary] = useState<Library>();
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    if (!id) {
      documentRequest<Library>().then(result => {
        if (active) setLibrary(result);
      }).catch(error => {
        if (active) setNotice(error.message);
      });
    }
    return () => { active = false; };
  }, [id]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setNotice("");
    try {
      const { document, warning } = await documentRequest<{ document: DocMeta; warning?: string }>("", "POST", {
        title: form.get("title"), groupId: form.get("group"), body: form.get("body"),
      });
      setCreating(false);
      onOpen(document.id);
      if (warning) setNotice(warning);
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(false); }
  }

  const documents = library?.documents.filter(doc => (!groupId || doc.groupId === groupId) &&
    doc.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));

  return <section className="panel-page">
    {notice && <p className="error" role="alert">{notice}</p>}
    {id ? <DocumentPreview key={id} id={id} onBack={() => { setNotice(""); onBack(); }}/> : <>
      <h1>文档</h1>
      <label className="search-wrap"><input aria-label="搜索文档标题" placeholder="搜索文档标题" value={query} onChange={event => setQuery(event.target.value)}/></label>
      {library && library.groups.length > 0 && <button className="secondary" onClick={() => setCreating(true)}>新建群文档</button>}
      {!library && !notice && <p role="status">正在加载文档…</p>}
      {library?.groups.length === 0 && <p>创建或加入群聊后即可查看群文档。</p>}
      {!!library?.groups.length && !documents?.length && <p>没有符合条件的文档。</p>}
      {documents?.map(doc => <div className="list-row" key={doc.id}>
        <div><strong>{doc.title}</strong><p>{doc.groupName} · <time dateTime={doc.updatedAt}>{new Date(doc.updatedAt).toLocaleString("zh-CN")}</time></p></div>
        <button className="secondary" onClick={() => { setNotice(""); onOpen(doc.id); }}>查看 {doc.title}</button>
      </div>)}
    </>}
    {creating && library && <div className="modal-backdrop"><form className="modal form-stack" onSubmit={create}>
      <h2>新建群文档</h2>
      {notice && <p className="error" role="alert">{notice}</p>}
      <label>文档标题<input name="title" required maxLength={100}/></label>
      <label>所属群聊<select name="group" defaultValue={groupId || library.groups[0]?.id} required>
        {library.groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
      </select></label>
      <label>文档正文<textarea name="body" rows={6} required maxLength={10000}/></label>
      <p>创建后会向所属群聊发送文档卡片。</p>
      <button className="primary" disabled={busy}>创建并分享</button>
      <button className="secondary" type="button" disabled={busy} onClick={() => { setCreating(false); setNotice(""); }}>取消</button>
    </form></div>}
  </section>;
}

function DocumentPreview({ id, onBack }: { id: string; onBack: () => void }) {
  const [preview, setPreview] = useState<Preview>();
  const [error, setError] = useState("");
  const [shared, setShared] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    documentRequest<Preview>(`/${encodeURIComponent(id)}/preview`).then(result => {
      if (active) setPreview(result);
    }).catch(error => {
      if (active) setError(error.message);
    });
    return () => { active = false; };
  }, [id]);

  async function share() {
    setBusy(true);
    setError("");
    setShared(false);
    try {
      await documentRequest(`/${encodeURIComponent(id)}/share`, "POST");
      setShared(true);
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }

  function download({ document: doc, content }: Preview) {
    const url = URL.createObjectURL(new Blob([content], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${doc.title}.md`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <>
    <button className="secondary" onClick={onBack}>返回文档列表</button>
    {error && <p className="error" role="alert">{error}</p>}
    {shared && <p role="status">文档卡片已发送到所属群聊。</p>}
    {preview ? <>
      <h1>{preview.document.title}</h1>
      <p className="muted">{preview.creatorName && `创建人 ${preview.creatorName} · `}更新于 <time dateTime={preview.document.updatedAt}>{new Date(preview.document.updatedAt).toLocaleString("zh-CN")}</time></p>
      <div className="inline-form">
        <button className="secondary" disabled={busy} onClick={share}>分享到所属群聊</button>
        <button className="secondary" onClick={() => download(preview)}>下载 Markdown</button>
      </div>
      <div className="markdown-body"><ReactMarkdown remarkPlugins={[remarkGfm]} disallowedElements={["img"]}>{preview.content}</ReactMarkdown></div>
    </> : !error && <p role="status">正在读取文档…</p>}
  </>;
}
