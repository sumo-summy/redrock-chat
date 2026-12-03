# 实时协作文档：扩展工作区

此处介绍实时协同扩展。设置 `CHAT_WORKSPACE=extended` 可在本地聊天模式启用协同编辑，也可继续使用 `CHAT_TRANSPORT=openim` 的原生工作区。编辑器在进入文档时连接独立 Yjs 服务，退出文档即销毁连接。默认的红岩 MVP 启动方法见 [README](../README.md)。

## 启动

Node.js 24+。安装依赖并更新 Prisma 客户端：

```powershell
npm install
npm run setup
```

先启动已有数据库，再执行 **新增迁移**（不会删除旧聊天或账户）：

```powershell
npm run db:migrate
```

已有本地数据库若此前用 `db:push` 初始化、没有迁移记录，继续用 `npm run db:push` 添加新表；不要在现有库上重建初始迁移。生产数据库按原迁移流程执行 `migrate deploy`。

分别启动 Web 与独立协同服务：

```powershell
npm run dev
```

```powershell
npm run dev:documents
```

协同服务默认监听 `127.0.0.1:1234`。服务和 Web 使用同一 `.env` 中的 `BETTER_AUTH_SECRET`、`BETTER_AUTH_URL` 和账号库。Web 的文档接口返回 `DOCUMENT_WS_URL`（运行时配置），未设置则使用 `NEXT_PUBLIC_DOCUMENT_WS_URL` 或浏览器主机的 1234 端口。浏览器必须通过与 `BETTER_AUTH_URL` 一致的地址访问；WebSocket 升级校验 Origin 并读取已有登录 Cookie，不在 URL 中携带凭证。

原生 OpenIM 模式：保留 `CHAT_TRANSPORT=openim` 和已有 OpenIM 配置。用户 ID 直接来自登录账号与已同步的 OpenIM 用户；群列表、成员、角色由后端调用 OpenIM 官方接口读取，文档卡片与提及通过 `contentType=110` 的自定义群消息发送。未部署 OpenIM 时可用 legacy 模式演示同一套文档能力，权限来自已有本地群成员表。

## 使用

- 在群聊顶部点击「在线文档」，输入标题创建；也可以在默认文档工作区选择群组新建。
- 所属群成员可编辑和评论；群主、管理员可重命名、删除、恢复历史版本。删除后旧聊天卡片显示失效状态。
- 左侧编辑 Markdown，右侧实时预览，包含表格、代码、图片、链接和引用；选中文字后右侧显示评论选区。
- 评论输入 `@` 选择当前群成员，可选多人；群内发送评论通知，点击卡片定位评论。评论支持回复、解决、重新打开和删除。锚点使用 Yjs 相对位置，选区删除后显示「位置已失效」。
- 在线协作者的选区、光标和姓名通过 Awareness 同步，服务端覆盖客户端提交的身份字段。
- 本地操作写入 IndexedDB，断线可继续编辑，重连通过状态向量增量合并。访问权限撤销后服务端拒绝写入并关闭连接，前端停止展示文档。
- 文档列表按最近编辑排序，可按群组筛选，搜索标题和正文，高亮匹配片段。
- 每 10 分钟及最后一位协作者断开时生成快照（内容未变则跳过），也可手动保存。恢复历史版本会记录回滚前备份和新回滚版本，不覆盖旧历史。
- Markdown 导出为 `.md` 文件；PDF 导出打开浏览器打印窗口，选择「另存为 PDF」。移动端只显示预览和评论。

## 存储与部署

`CollabDocument` 保存元数据；`DocumentUpdate` 保存 Yjs 增量及操作者，服务在提交 PostgreSQL 事务后广播；`DocumentVersion` 保存可读快照；`DocumentComment` 保存评论和相对锚点；`DocumentPresence` 保存短期在线信息。重启时重放增量恢复内容。重命名、删除和恢复操作有审计记录。

默认本地演示与账号库共用 PostgreSQL，文档数据和聊天数据使用独立表。生产需要物理隔离时，设置 `DOCUMENT_DATABASE_URL` 指向独立 PostgreSQL 数据库；对该数据库同样执行此项目的 Prisma 迁移（数据库包含 schema 的空账户表，但文档服务仍从 `DATABASE_URL` 读取账号和群权限）。Web 和协同服务必须使用相同的文档数据库配置。文档数据、增量、评论及版本必须一并备份。

生产通过同域反向代理将文档 WebSocket 路径转到独立服务，设置 `DOCUMENT_WS_URL=wss://你的域名/协同路径`，代理升级头并转发 Cookie。服务只信任配置的 Web Origin。不要将无鉴权的通用 y-websocket 服务直接暴露给浏览器。

## 验证范围与限制

单元测试覆盖 CRDT 离线合并、重放幂等、评论锚点移动和失效、消息卡片解析。端到端测试在临时 PostgreSQL 兼容库中启动真实独立 WebSocket 服务，验证双客户端编辑、离线合并、重新连接恢复持久化内容、版本回滚、越权拒绝、评论、全文搜索及桌面和移动端工作区。

当前属于单实例核心功能实现，以下仍需上线前验证与优化：

- 50 人容量上限已实现，但尚未通过 50 人压测；需求中的 100ms/50ms 延迟、10 万字加载 1.5s、2s 内重连不是已证明的性能结论。
- 在线人数表示文档连接；展开列表同时显示 OpenIM 全局在线状态（接口不可用时降级显示正在协作），上游连接凭证不会下发。聊天内「正在编辑」弱提示是文档在线状态的展示，不使用 IM 传输编辑操作。
- 元数据和评论每 5–10 秒校准，内容和光标走 WebSocket；服务检查成员资格及登录状态。OpenIM 被强制登出与站点 Better Auth 会话目前是两个独立登录生命周期。
- 增量日志目前不压缩，全文搜索重放有权访问的文档。大量长文档需要增加 CRDT 压缩与内容索引。
- 服务尚未设计跨实例 Awareness 广播和房间协调，部署一个文档实例。PDF 使用浏览器打印，不是服务端 PDF 渲染。
- 提及消息发送失败会显示「评论已保存但通知失败」，创建卡片发送失败也会提示，可重新分享文档；没有消息投递队列。

API 实现以安装版本及官方文档为准，未使用需求草案中不存在的简写接口：
[OpenIM 群成员接口](https://docs.openim.io/platform-api/group/group-members/get-group-members-info)、[群成员分页](https://docs.openim.io/platform-api/group/group-members/get-group-member-list)、[Yjs WebSocket 协议](https://docs.yjs.dev/ecosystem/connection-provider/y-websocket)。
