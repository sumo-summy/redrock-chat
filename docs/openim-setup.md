# OpenIM 接入

> 当前新增 OpenIM 原生模式：好友、群组、消息和同步由 OpenIM 管理。运行、迁移、功能差异及数据保留期限见 [原生模式说明](openim-native.md)。下文旧业务接口与桥接说明适用于 legacy 模式。

本项目通过 OpenIM 投递业务更新。发送消息先经过一起聊后端鉴权并保存到数据库，再向收件人发送 OpenIM 自定义消息；浏览器 SDK 收到可信管理员发来的事件后重新读取记录。好友、群成员、附件和消息历史由一起聊管理，没有迁移为 OpenIM 原生好友或群。

## 本机配置

启动已有 OpenIM 服务，在 `.env` 设置 `CHAT_TRANSPORT=legacy`、`CHAT_WORKSPACE=extended`、`OPENIM_API_URL`、`OPENIM_WS_URL`、`OPENIM_ADMIN_ID` 和 `OPENIM_SECRET`。地址必须是浏览器和后端都可访问的地址；管理员 ID 与密钥须匹配服务端。真实密钥禁止提交，禁止使用 `NEXT_PUBLIC_` 前缀。

运行 `npm run setup` 复制 WASM 资源，重启网页服务。登录后打开左侧 OpenIM，只有 SDK 确认连接成功才显示“OpenIM 已连接”。`POST /api/openim/session` 根据当前登录身份返回该用户的凭证，不接受客户端指定其他用户 ID，也不返回管理员 token。

断线时继续使用 SSE 与 HTTP 校准；恢复连接会刷新数据。事件投递不构成持久事务 outbox，不能据此宣称零丢失；HTTP 校准用于恢复业务记录。相同账号在其他设备登录可能受 OpenIM 多端策略影响。

## 验证

本机服务版本为 `openim/openim-server:v3.8.3-patch.15`。

PowerShell 下执行：

```powershell
npm run check
$env:OPENIM_LIVE_TEST='1'
npm test -- --run tests/openim-live.test.ts
npx playwright test tests/openim.e2e.spec.ts
Remove-Item Env:OPENIM_LIVE_TEST
npx playwright test
```

真实 WebSocket 测试验证两个独立用户均收到唯一消息标记。连接握手完成后等待 3 秒，让推送服务同步在线状态；支持测试服务使用的 Gob 帧和 JSON/base64 帧。

浏览器测试在隔离的业务数据库中创建两个账号，禁用 SSE 和周期消息轮询，验证两个浏览器通过 SDK 双向收到消息并显示在聊天记录中。此测试会在配置的真实 OpenIM 实例中保留测试用户及通知记录，只应对本机测试服务运行。普通 E2E 默认禁用 OpenIM，验证备用通道。

以上验证不涵盖公网部署、高并发或 OpenIM 原生好友与群迁移。

本轮实际结果：TypeScript、35 项单元测试与生产构建通过；真实 WebSocket 双客户端投递通过；禁用 SSE 与周期消息轮询的浏览器 SDK 双向投递通过；普通 E2E 7 项通过（真实 OpenIM 用例默认跳过）。
