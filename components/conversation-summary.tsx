"use client";

import type { ConversationSummary, SummaryItem } from "@/lib/ai-summary";

export default function ConversationSummaryPanel({ summary, onClose }: { summary: ConversationSummary; onClose: () => void }) {
  function sources(item: SummaryItem) {
    return <details><summary>查看来源消息（{item.sourceMessageIds.length}）</summary>{item.sourceMessageIds.map(id => {
      const source = summary.sources.find(message => message.id === id);
      return source ? <blockquote key={id}><small>{source.sender} · {new Date(source.createdAt).toLocaleString("zh-CN")}</small><p>{source.text}</p></blockquote> : null;
    })}</details>;
  }
  return <section className="summary-panel" aria-label="会话摘要">
    <header><div><small>{summary.mode === "provider" ? "模型摘要" : "本地规则摘要"} · 最近 {summary.messageCount} 条文字消息（最多 {summary.range.limit} 条）</small><h3>{summary.headline}</h3></div><button aria-label="关闭摘要" onClick={onClose}>×</button></header>
    {summary.range.from && summary.range.to && <small>{new Date(summary.range.from).toLocaleString("zh-CN")} — {new Date(summary.range.to).toLocaleString("zh-CN")}</small>}
    {summary.range.truncated && <p className="summary-notice">部分长消息仅分析前 500 个字符。</p>}
    <p>{summary.overview}</p>
    {summary.notice && <p className="summary-notice">{summary.notice}</p>}
    <ul>{summary.highlights.map((item, index) => <li key={index}>{item}</li>)}</ul>
    {summary.mode === "provider" && <>
      <h4>已确定事项</h4>
      {summary.decisions.length ? <ul>{summary.decisions.map((item, index) => <li key={index}>{item.text}{sources(item)}</li>)}</ul> : <p>未提取到明确决定。</p>}
      <h4>待办事项</h4>
      {summary.todos.length ? <ul>{summary.todos.map((item, index) => <li key={index}>{item.text}<p>负责人：{item.assignee ?? "未明确"} · 时间：{item.dueDate ?? "未明确"}</p>{sources(item)}</li>)}</ul> : <p>未提取到明确待办。</p>}
      <small>模型整理结果可能有误，请结合来源消息确认。</small>
    </>}
  </section>;
}
