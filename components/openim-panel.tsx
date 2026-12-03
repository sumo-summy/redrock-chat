"use client";

import { useEffect, useState } from "react";
import { request } from "@/lib/client-api";
import type { OpenIMConnection } from "./use-openim";

type OpenIMStatus = {
  apiConfigured: boolean;
  wsConfigured: boolean;
  serverCredentialsConfigured: boolean;
  transport: string;
};

export default function OpenIMPanel({ connection }: { connection: OpenIMConnection }) {
  const [status, setStatus] = useState<OpenIMStatus | null>(null);
  const [assets, setAssets] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");

  useEffect(() => {
    request<OpenIMStatus>("integrations/openim").then(setStatus).catch(error => setError((error as Error).message));
    Promise.all(["openIM.wasm", "sql-wasm.wasm", "wasm_exec.js"].map(async name => {
      const response = await fetch(`/openim/${name}`, { method: "HEAD" });
      return [name, response.ok] as const;
    })).then(entries => setAssets(Object.fromEntries(entries))).catch(() => setAssets({}));
  }, []);

  const ready = status?.apiConfigured && status.wsConfigured && status.serverCredentialsConfigured && Object.values(assets).length === 3 && Object.values(assets).every(Boolean);
  return <section className="panel-page integration-page">
    <h1>OpenIM 连接</h1>
    <p className="muted">账号、群成员和历史记录由一起聊管理，新的会话变化通过 OpenIM 长连接送达你的设备。</p>
    {error && <p className="notice-box error" role="alert">{error}</p>}
    <div className="status-grid"><article className="card"><small>当前设备</small><strong>{connection === "connected" ? "OpenIM 已连接" : connection === "connecting" ? "正在连接 OpenIM" : connection === "signed-out" ? "OpenIM 登录已在其他设备替换" : connection === "fallback" ? "OpenIM 连接失败，使用备用同步" : "OpenIM 未配置"}</strong><p>只有 SDK 确认长连接成功，才显示“已连接”。断线期间仍会定期同步聊天记录。</p></article><article className="card"><small>接入配置</small><strong>{status ? (ready ? "配置齐全" : "配置不完整") : "读取中…"}</strong><p>配置检查不等同于连接成功，实际状态以左侧当前设备为准。</p></article></div>
    <section className="card"><h2>本机检查</h2><ul className="check-list">
      <li><span className={status?.apiConfigured ? "ok" : "wait"}/><b>HTTP API 地址</b><small>{status?.apiConfigured ? "已配置" : "在 .env 配置 OPENIM_API_URL"}</small></li>
      <li><span className={status?.wsConfigured ? "ok" : "wait"}/><b>WebSocket 地址</b><small>{status?.wsConfigured ? "已配置" : "在 .env 配置 OPENIM_WS_URL"}</small></li>
      <li><span className={status?.serverCredentialsConfigured ? "ok" : "wait"}/><b>服务端凭据</b><small>{status?.serverCredentialsConfigured ? "已配置且不会下发浏览器" : "配置 OPENIM_ADMIN_ID 与 OPENIM_SECRET"}</small></li>
      {Object.entries(assets).map(([name, ok]) => <li key={name}><span className={ok ? "ok" : "wait"}/><b>{name}</b><small>{ok ? "静态资源可访问" : "运行 npm run setup 重新复制"}</small></li>)}
    </ul></section>
    <section className="card prose"><h2>消息如何送达</h2><p>发送消息时，一起聊先验证权限并保存记录，再通过 OpenIM 向会话成员投递更新。浏览器使用当前账号的用户凭证登录 SDK，收到更新后读取有权限访问的最新记录。好友、群成员、历史记录和附件继续由一起聊管理，尚未迁移为 OpenIM 原生好友和群组。</p><p>管理员密钥仅保存在后端。OpenIM 不可用时使用 SSE 和定期查询继续同步，恢复连接后重新读取最新记录。</p></section>
  </section>;
}
