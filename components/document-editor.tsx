"use client";
import { useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";
import { IndexeddbPersistence } from "y-indexeddb";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import { markdown } from "@codemirror/lang-markdown";
import { yCollab } from "y-codemirror.next";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import { encodeAnchor, userColor, type Comment, type Member } from "@/lib/document-client";
import Avatar from "./avatar";

export type EditorHandle = { doc: Y.Doc; view: EditorView };
type Props = { id: string; members: Member[]; websocketUrl?: string; user: { id: string; name: string; image?: string | null }; onReady: (handle: EditorHandle | null) => void; onContent: (text: string) => void; onSelection: (selection: { quote: string; anchor: Comment["anchor"] }) => void };
export default function DocumentEditor(props: Props) {
  const host = useRef<HTMLDivElement>(null), preview = useRef<HTMLDivElement>(null);
  const callbacks = useRef(props); callbacks.current = props;
  const [content, setContent] = useState("");
  const [status, setStatus] = useState("正在恢复本地文档…");
  const [online, setOnline] = useState<Member[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const doc = new Y.Doc();
    const persistence = new IndexeddbPersistence(`document:${props.user.id}:${props.id}`, doc);
    const endpoint = props.websocketUrl || process.env.NEXT_PUBLIC_DOCUMENT_WS_URL || `${location.protocol === "https:" ? "wss" : "ws"}://${location.hostname}:1234`;
    const provider = new WebsocketProvider(endpoint, props.id, doc, { connect: false, disableBc: true, maxBackoffTime: 1500 });
    let view: EditorView | undefined, stopped = false;
    const access = new Compartment();
    const text = doc.getText("markdown");
    const update = () => { const value = text.toString(); setContent(value); callbacks.current.onContent(value); };
    text.observe(update);
    provider.awareness.setLocalStateField("user", { ...props.user, color: userColor(props.user.id), colorLight: `${userColor(props.user.id)}33` });
    const presence = () => setOnline([...new Map([...provider.awareness.getStates().values()].filter(s => s.user).map(s => [s.user.id, s.user as Member])).values()]);
    provider.awareness.on("change", presence);
    provider.on("status", ({ status }: { status: string }) => setStatus(status === "connected" ? "已连接 · 本地自动保存" : "连接中断 · 可离线编辑，恢复后自动合并"));
    provider.on("connection-close", (event: CloseEvent | null) => { if (event?.code === 1008) { provider.disconnect(); setStatus("访问权限失效，请返回文档列表"); view?.dispatch({ effects: access.reconfigure(EditorState.readOnly.of(true)) }); } });
    persistence.whenSynced.then(() => {
      if (stopped || !host.current) return;
      view = new EditorView({ parent: host.current, state: EditorState.create({ doc: text.toString(), extensions: [
        lineNumbers(), markdown(), EditorView.lineWrapping, yCollab(text, provider.awareness), access.of(EditorState.readOnly.of(matchMedia("(max-width: 760px)").matches)),
        keymap.of([{ key: "Mod-s", run: () => true }]),
        EditorView.contentAttributes.of({ "aria-label": "Markdown 源码", role: "textbox", "aria-multiline": "true" }),
        EditorView.updateListener.of(event => {
          if (event.selectionSet || event.docChanged) {
            const { from, to } = event.state.selection.main;
            if (from !== to) callbacks.current.onSelection({ quote: event.state.doc.sliceString(from, Math.min(to, from + 500)), anchor: encodeAnchor(doc, from, to) });
          }
        }),
        EditorView.domEventHandlers({ scroll: (_event, editor) => {
          const scroll = editor.scrollDOM, right = preview.current;
          if (right) right.scrollTop = scroll.scrollTop / Math.max(1, scroll.scrollHeight - scroll.clientHeight) * (right.scrollHeight - right.clientHeight);
        } }),
      ] }) });
      update(); setReady(true); callbacks.current.onReady({ doc, view }); provider.connect();
    }).catch(() => setStatus("本地存储不可用，请允许浏览器使用 IndexedDB 后重试"));
    return () => { stopped = true; callbacks.current.onReady(null); view?.destroy(); provider.destroy(); void persistence.destroy(); doc.destroy(); };
  }, [props.id, props.user.id]);
  return <section className="document-writing"><div className="document-presence"><span role="status">{status}</span><details><summary>{online.length} 人在线</summary><div>{online.map(user => <p key={user.id}><Avatar name={user.name} image={user.image}/><span style={{ color: userColor(user.id) }}>●</span> {props.members.find(m=>m.id===user.id)?.name || user.name}<small>{props.members.find(m=>m.id===user.id)?.imOnline===true?"IM 在线":props.members.find(m=>m.id===user.id)?.imOnline===false?"IM 离线":"正在协作"}</small></p>)}</div></details></div>
    <div className="document-columns"><section className="document-source"><header>Markdown 源码 <small>选中文字后可评论</small></header><div className="document-editor-host" ref={host}/></section><section className="document-preview"><header>实时预览</header><div className="markdown-body" ref={preview}><ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>{content}</ReactMarkdown>{!ready && <p>正在加载文档…</p>}</div></section></div>
  </section>;
}
