# RedRockChat

团队聊天、共享文档与带出处的 AI 问答。把验收指南发到群里后，成员可以直接问「验收清单什么时候提交？」，再从回答展开原文，核对截止时间和交付要求。

**[本地演示](#本地演示)** · [检索设计](docs/knowledge.md) · [接口说明](docs/api-reference.md) · [运行与维护](docs/operations.md) · [测试记录](docs/release-status.md)

| 群知识库 · 回答与原文 | 团队聊天 · 分享文档 |
| --- | --- |
| [![按群检索，展开依据并打开原文](docs/images/knowledge.png)](docs/images/knowledge.png) | [![群聊中的验收指南卡片](docs/images/chat.png)](docs/images/chat.png) |
| **个人助手 · 流式对话** | **群文档 · 阅读与下载** |
| [![个人助手整理发布清单](docs/images/assistant.png)](docs/images/assistant.png) | [![阅读发布验收指南](docs/images/document.png)](docs/images/document.png) |

截图来自应用本身，使用虚构账号、示例文档和模拟模型。点击图片可放大。[截图脚本](tests/screenshots.e2e.spec.ts)

## 本地演示

需要 Node.js 24+ 和 npm。以下步骤使用临时 PGlite 数据库，无需安装 PostgreSQL、Docker 或提供模型密钥。

```sh
git clone https://github.com/sumo-summy/redrock-chat.git
cd redrock-chat
npm ci
npx prisma generate
npm run build:mvp
npm run demo
```

1. 打开 [127.0.0.1:3200](http://127.0.0.1:3200)，用普通窗口和无痕窗口各注册一个演示账号。
2. 进入「团队工作区」，从「通讯录」搜索另一个账号并添加好友。接受申请后，创建群聊。
3. 在「群文档」新建《发布验收指南》，正文写入「每周五 16:00 前提交验收清单」，选择「创建并分享」。
4. 返回首页，点「知识库问答」，选择刚才的群，问「验收清单什么时候提交？」。展开检索依据，点击「打开原文」核对。

**默认不调用模型。** 此时可以验证文档检索和原文跳转。要生成自然语言回答，在本机 `.env` 配置 `AI_CHAT_API_URL`、`AI_CHAT_API_KEY` 和 `AI_CHAT_MODEL`，填入支持流式 Chat Completions 的完整接口地址。停止演示后，在 PowerShell 执行 `$env:DEMO_AI="1"; npm run demo`，在 macOS/Linux 执行 `DEMO_AI=1 npm run demo`。只使用允许发给该服务的资料。密钥仅保存在服务端。

演示退出后账号、消息和文档会清空，上传文件单独保留在 `data/demo-uploads/`。需要持久化、热更新或外置 PostgreSQL 时，按[运行指南](docs/operations.md)操作。

## 三种 AI 使用场景

| 入口 | 输入与输出 | 数据边界 |
| --- | --- | --- |
| [个人对话](app/api/ai/chats/route.ts) | 多轮追问、停止、重试、历史分页与 Markdown 导出 | 只带当前账号该会话最近的已完成问答，不自动读取群资料 |
| [群知识库](app/api/ai/knowledge/route.ts) | 按关键词检索已选群的文档，生成回答并展示来源 | 检查成员身份，最多发送 3 个片段；未命中不调用模型，问答不写入个人历史 |
| [会话摘要](lib/ai-summary.ts) | 从聊天记录提取决定、负责人及待办，关联原消息 | 扩展工作区提供；模型不可用时退回本地关键词和消息摘录 |

## 架构与实现

```mermaid
flowchart LR
  UI["React · Zustand"] -->|HTTP| API["Next.js Route Handlers"]
  API --> Auth["Better Auth · 成员与角色校验"]
  Auth --> Chat["消息与会话"]
  Auth --> KB["文档分块与排序"]
  Auth --> AI["个人对话"]
  Chat --> DB[("Prisma · PostgreSQL / PGlite")]
  KB --> DB
  KB -->|相关片段| Model["模型接口"]
  AI --> Model
  Chat -->|SSE 更新通知| UI
  AI -->|SSE 增量文本| UI
  UI <-->|WebSocket| Collab["Yjs 协作服务 · 扩展模式"]
  Collab --> DB
```

图示为内置消息模式。扩展模式支持[多人协作与离线合并](docs/collaboration.md)，也可选用 [OpenIM 原生消息通道](docs/openim-native.md)。尚未接入外部文档系统的单点登录、组织通讯录与变更机器人。

| 问题 | 处理方式 | 源码 |
| --- | --- | --- |
| 弱网重试重复发消息 | 发送者与 clientId 联合唯一，事务写入消息和附件。重复请求返回同一 ID，内容冲突返回 409 | [模型](prisma/schema.prisma) · [并发测试](tests/permissions.e2e.spec.ts) |
| 消息推送断线 | 先写库再通知，断线时通过 HTTP 轮询补偿，按游标拉取历史 | [消息状态](components/use-messages.ts) · [断线测试](tests/sync.e2e.spec.ts) |
| 生成速度快于页面刷新 | 增量解析 SSE，按动画帧合并文本更新，取消请求时保留已收到的内容 | [界面](components/ai/ai-chat.tsx) · [流解析](lib/ai-stream.ts) |
| 文档被删除或成员被移出 | 检索前校验成员身份，生成前后复核文档与成员状态。打开原文再次鉴权 | [权限](lib/document-access.ts) · [问答测试](tests/knowledge.e2e.spec.ts) |

## 目录与验证

```text
app/          首页、工作区与服务端 API
components/   聊天界面、文档编辑器与 AI 交互
lib/          认证、检索、消息同步及模型适配
prisma/       数据模型与 SQL 迁移
scripts/      启动、构建、协作服务、备份与检查
tests/        Vitest 单元测试和 Playwright 浏览器测试
docs/         架构、配置、运行手册与截图
```

本机浏览器测试默认使用 Chrome。首次安装依赖后，按顺序执行以下命令。`setup` 保留已有 `.env`。

```sh
npm run setup
npm run check
npx playwright test
npm run test:mvp
```

`check` 执行类型检查、单测和生产构建。常规浏览器测试使用独立数据库与模拟模型，真实服务需单独配置。详见[测试说明](docs/release-status.md)和[工作流](.github/workflows/check.yml)。
