"use client";

import { Copy, Check, DownloadSimple, PencilSimple, Trash } from "@phosphor-icons/react/dist/ssr";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { AiChat, AiTurn } from "@/lib/ai-stream";

export function CopyAnswer({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return <div className="ai-copy">
    <Button variant="ghost" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setFailed(false); setCopied(true); }
      catch { setFailed(true); }
    }}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "已复制" : "复制回复"}</Button>
    {failed && <span role="status">请选中回复后手动复制。</span>}
  </div>;
}

function download(chat: AiChat, turns: AiTurn[]) {
  const body = turns.map(turn => `## 提问\n\n${turn.question}\n\n## 回复\n\n${turn.answer}${turn.status === "COMPLETE" ? "" : "\n\n> 回复未完成"}`);
  const url = URL.createObjectURL(new Blob([[`# ${chat.title}`, ...body].join("\n\n")], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = chat.title.replace(/[<>:"/\\|?*]/g, "_") + ".md";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Props = {
  chat: AiChat;
  turns: AiTurn[];
  disabled: boolean;
  hasOlder: boolean;
  onChange: (title: string | null) => Promise<void>;
};

export function ChatActions({ chat, turns, disabled, hasOlder, onChange }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [deleting, setDeleting] = useState(false);
  const [title, setTitle] = useState(chat.title);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function open(remove: boolean) {
    setDeleting(remove);
    setError("");
    setTitle(chat.title);
    ref.current?.showModal();
  }
  return <div className="ai-actions">
    <Button variant="ghost" size="icon" aria-label="重命名会话" title="重命名会话" disabled={disabled} onClick={() => open(false)}><PencilSimple size={18} /></Button>
    <Button variant="ghost" size="icon" aria-label="导出会话" title={hasOlder ? "加载全部历史后可导出" : "导出 Markdown"} disabled={disabled || hasOlder} onClick={() => download(chat, turns)}><DownloadSimple size={18} /></Button>
    <Button variant="ghost" size="icon" aria-label="删除会话" title="删除会话" disabled={disabled} onClick={() => open(true)}><Trash size={18} /></Button>
    <dialog ref={ref} className="ai-dialog" aria-labelledby="manage-chat" onCancel={event => { if (busy) event.preventDefault(); }}>
      <form onSubmit={async event => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        try { await onChange(deleting ? null : title.trim()); ref.current?.close(); }
        catch (e) { setError(e instanceof TypeError ? "网络异常，请重试。" : (e as Error).message); }
        finally { setBusy(false); }
      }}>
        <h2 id="manage-chat">{deleting ? "删除会话？" : "重命名会话"}</h2>
        {deleting ? <p>“{chat.title}” 中的全部消息将永久删除。</p>
          : <input aria-label="会话名称" value={title} required maxLength={80} onChange={event => setTitle(event.target.value)} />}
        {error && <p role="alert" className="ai-error">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" disabled={busy} onClick={() => ref.current?.close()}>取消</Button>
          <Button type="submit" disabled={busy || (!deleting && !title.trim())}>{deleting ? "确认删除" : "保存"}</Button>
        </div>
      </form>
    </dialog>
  </div>;
}
