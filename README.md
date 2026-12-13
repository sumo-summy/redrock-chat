# RedrockChat

登录后从 `/` 使用 AI 对话，团队聊天与文档位于 `/workspace`。有迁移记录的数据库使用 `npm run db:migrate`，原先用 `db:push` 建立的本地库按 [AI 首页文档](docs/ai-home-mvp.md) 同步。将 `.env.example` 中的 `AI_CHAT_API_URL`、`AI_CHAT_API_KEY`、`AI_CHAT_MODEL` 填入本机 `.env`，地址应支持 OpenAI 兼容的 Chat Completions 流式接口。也可以沿用已填齐的 `AI_API_URL`、`AI_API_KEY`、`AI_MODEL`。

一个用 Next.js、React 和 TypeScript 做的网页聊天项目。可以加好友、私聊、建群，也可以把文档发到群里。群成员点开卡片就能看正文和下载 Markdown。

## 跑起来

需要 Node.js 24+。

```powershell
npm ci
npx prisma generate
npm run build:mvp
npm run demo
```

打开 [127.0.0.1:3200](http://127.0.0.1:3200)，登录后从侧栏进入「团队工作区」。用普通窗口和无痕窗口各注册一个测试账号，在「通讯录」加好友，再试着发条消息。建群后点「群文档」写一份文档，另一个账号就能在群里看到卡片。群外账号打开同一个链接会被拒绝。

演示用内存数据库，停掉进程后账号、消息和文档会清空。附件单独放在 `data/demo-uploads/`。日常开发要保留数据时，用 `npm run setup` 准备配置；新库先运行 `npm run db:create`，另开终端运行 `npm run db:init` 和 `npm run dev`。已有库下次用 `npm run db:local` 和 `npm run dev`。

## 消息是怎么送到对面的

登录用 Better Auth。发消息时，`/api/chat` 先从 Cookie 取会话，检查群或私聊成员，再用 Prisma 写库。对方通过 SSE 收到更新通知，重新请求消息接口。SSE 断开时会轮询，所以刷新还能看到之前发的内容。

文档卡片里是文档 ID。点开卡片会请求 `/api/documents/:id/preview`，从数据库读取已保存的正文。这个接口和文档列表、分享接口都按当前群成员权限处理。

目前账号和文档都走本地数据，真实文档系统的 SSO、组织通讯录及变更机器人还没接入。实时协同编辑和 AI 摘要可以在 `CHAT_WORKSPACE=extended` 中使用。OpenIM 原生模式使用 `CHAT_TRANSPORT=openim`。配置见 [协同文档](docs/collaboration.md)、[OpenIM](docs/openim-native.md) 和 [摘要](docs/ai-setup.md)。

## 测试

```powershell
npm run typecheck
npm test
npm run build:mvp
$env:E2E_MVP = "1"
try { npx playwright test } finally { Remove-Item Env:E2E_MVP }
```

浏览器测试用本机 Chrome 和独立的内存数据库。测试会用三个账号检查好友申请、消息同步和群文档权限。
