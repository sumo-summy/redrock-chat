# RedRockChat AI 首页 MVP

## 产品需求

登录后进入 AI 对话首页。用户可以直接提问、连续追问、停止回复、重试失败回复，刷新后继续已有会话。团队聊天和群文档从「团队工作区」进入。AI 对话只使用当前个人会话的近期消息。

| 场景 | 产品行为 |
| --- | --- |
| 新用户 | 复用站点注册与登录。登录后显示空会话和输入框，发送首条问题时创建会话。 |
| 对话中 | 逐段显示模型输出，允许停止；正在生成时阻止重复提交。 |
| 中断与失败 | 保留已接收的部分回复和原问题；用户可以重试最后一轮。 |
| 历史 | 按最近活动分页，每次加载 50 个会话。会话内每次读取 50 轮问答，可向前加载。支持按标题搜索已加载的会话。 |
| 管理 | 顶栏支持重命名、导出 Markdown、确认删除。删除会永久清除该会话及全部问答。生成期间禁止删除。 |
| 输入 | 快捷任务只填入草稿，点击发送后才调用模型。切换会话时临时保留各自草稿，刷新、离开首页或退出后清空。 |
| 权限与配置 | 服务器检查登录和会话归属；模型密钥留在服务端；配置缺失时显示清楚的错误。 |

## 页面构成

| 页面 | 组成 |
| --- | --- |
| `/` AI 对话 | 桌面左侧显示新对话、历史、团队工作区和退出登录；右侧显示标题、消息、状态提示和输入区。窄屏通过顶部按钮展开历史。 |
| `/?chat=<ID>` 历史会话 | 与首页共用界面，可从侧栏切换；直接打开或刷新时恢复指定会话。 |
| `/workspace` 团队工作区 | 原有实时消息和协作文档入口，导航可返回 AI 首页。 |

## 目录及功能

| 路径 | 职责 |
| --- | --- |
| `app/page.tsx`、`app/ai.css` | AI 首页入口、局部 Tailwind 样式和品牌色。 |
| `app/workspace/page.tsx` | 原工作区入口，继续选择原生 OpenIM 或默认通信模式。 |
| `components/ai/ai-chat.tsx`、`components/ai/store.ts` | 登录门控、响应式界面、Zustand 会话状态、读取和停止流。 |
| `components/ai/chat-actions.tsx` | 回复复制、导出、重命名和删除确认。 |
| `components/ui/button.tsx`、`components/ui/textarea.tsx` | shadcn/ui 交互组件。 |
| `app/api/ai/chats/route.ts` | 会话列表、详情、权限和模型流式请求。 |
| `lib/ai-provider.ts`、`lib/ai-stream.ts` | 模型客户端、SSE 解析及事件传输。 |
| `prisma/schema.prisma`、`prisma/migrations/*_ai_chat` | 新增个人 AI 会话、消息和生成状态，保留原库结构。 |
| `postcss.config.mjs`、`components.json` | Tailwind CSS 和 shadcn/ui 集成。 |

## 验收

1. 登录后从首页发送问题，模型输出逐段出现，能接着提问。
2. 刷新同一个会话链接可恢复记录。另一账号访问该会话返回 404。
3. 停止和重试保留原问题；失败后可重新操作。
4. 窄屏可以打开历史、输入和发送；AI 首页与团队工作区可以双向导航。
5. 模型未配置时给出配置提示。当前版本只发送用户主动提交的 AI 会话内容。
6. 超过 50 轮时先加载全部历史，再导出 Markdown，避免遗漏早期问题。切换账号不能读取、改名或删除其他账号的会话。

## 本地运行

需要 Node.js 24 和 RedRockChat 数据库。安装依赖后执行 `npx prisma generate`。已有 Prisma 迁移记录的数据库用 `npm run db:migrate`；原先用 `db:push` 建立、没有迁移记录的本地库，先备份并核对差异只有新增 AI 表，再执行 `npm run db:push`。全新本地库可以沿用 `npm run db:init`。

在服务端 `.env` 中填齐 `AI_CHAT_API_URL`、`AI_CHAT_API_KEY`、`AI_CHAT_MODEL`。如果已有一套兼容的 `AI_API_URL`、`AI_API_KEY`、`AI_MODEL`，可以直接复用。模型地址应支持 Chat Completions 的流式响应。模型密钥从服务端读取。

运行 `npm run dev`，打开首页并登录。模型上下文最多取当前会话最近 12 轮已完成的消息；团队消息和群文档继续从工作区访问。
