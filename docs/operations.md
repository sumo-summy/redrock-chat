# 运行与维护

> 当前新增 OpenIM 原生模式：好友、群组、消息和同步由 OpenIM 管理。运行、迁移、功能差异及数据保留期限见 [原生模式说明](openim-native.md)。下文旧业务接口与桥接说明适用于 legacy 模式。

## 本地开发与演示

要求 Node.js 24+。首次执行 `npm ci`、`npm run setup`；分别在两个终端运行 `npm run db:create`，以及 `npm run db:init` 后的 `npm run dev`。以后使用 `npm run db:local` 与 `npm run dev`，不重复初始化。访问 `http://127.0.0.1:3000`，保持 `BETTER_AUTH_URL` 与访问来源完全一致。新配置默认 `CHAT_TRANSPORT="legacy"`；已有 `.env` 保持原值。

生产模式本机演示：先停止开发 Web 服务，保持数据库运行，执行 `npm run build` 和 `npm start`。开发与生产构建使用同一个 `.next`，不要同时构建与运行开发服务器。

## 自动验证

```bash
npm run check
npm run test:e2e
```

`check` 会先生成 Next.js 路由类型再执行 TypeScript、Vitest 和生产构建。E2E 会重新构建；若刚完成构建且没有改动，可以执行 `npx playwright test`。

本机 E2E 使用系统 Chrome、5434 端口内存 PGlite、3100 端口生产 standalone 应用。它不复用现有 Web 服务，不连接 `.env` 中的日常数据库，模型和监控服务在测试后端关闭。测试附件留在 `data/e2e-uploads/<run>/` 便于排查，不应纳入正式备份。测试结束后进程退出，内存数据库消失。

CI 工作流使用 PostgreSQL 17 与 Chromium，验证标准数据库迁移和相同 E2E 流程。远端运行结果以 Actions 日志为准，本机 PGlite 通过不等于正式 PostgreSQL 已验证。

## 标准 PostgreSQL 单实例部署

1. 准备独立 PostgreSQL 数据库和应用账号。
2. 设置 `DATABASE_URL`、随机生成的 `BETTER_AUTH_SECRET`、实际 HTTPS 地址 `BETTER_AUTH_URL`，以及持久化绝对路径 `CHAT_UPLOAD_DIR`。
3. 安装依赖并运行 `npm run setup`、`npm run db:migrate`、`npm run check`。正式数据库不要用 `db:push` 代替迁移。
4. Web 进程以普通用户运行，上传目录只授予该用户所需的读写权限。
5. 使用进程管理器或服务管理工具运行 `npm start`，通过反向代理转发至 `127.0.0.1:3000`，对外提供 HTTPS。
6. `/api/chat/events` 关闭代理缓冲，代理读取超时应超过心跳间隔（20 秒），建议至少 60 秒；不得缓存认证与业务 API。
7. 两个独立浏览器登录，验证发送、接收、文件下载、重启后的持久性以及代理下的 SSE 重连。

`npm start` 默认仅绑定回环地址，适合同机反向代理。若采用容器部署，需要显式绑定 `0.0.0.0`，并配置数据库和上传目录持久卷。

发布 standalone 目录时，应包含生成的 `server.js`、依赖、`.next/static` 和需要的 `public` 资源。不要上传开发机 `.env`、数据库、附件、备份或测试产物；即使配置了文件追踪排除，发布前仍检查生成目录，Next.js 的必要文件复制可能包含 `.env`。在部署环境注入密钥。

legacy 模式无需 OpenIM；原生模式必须配置并启动 OpenIM。本项目没有提供或验证公网地址，Sentry 与公网部署仍待验证；原生部署和备份边界见 [原生模式说明](openim-native.md)。

## 备份与恢复

### 本地 PGlite

先停止 Web 服务和 `db:local`，再运行 `npm run db:backup`。输出为 `backups/chat-<时间>/database` 与 `uploads`，分别保存数据库和附件快照。脚本只面向 `data/postgres-dev`，不能备份远程 PostgreSQL；`.env` 密钥需要单独安全保存。

恢复时保持两个服务停止：先保留当前目录作为回退副本，再把快照的 `database` 复制为 `data/postgres-dev`，把 `uploads` 复制到实际 `CHAT_UPLOAD_DIR`（未配置时为 `data/uploads`）。不要合并新旧数据库内部文件。重启后检查账号登录、历史消息和附件，确认后再处理回退副本。

### 标准 PostgreSQL

使用 PostgreSQL 自带备份工具或托管数据库快照，配合上传目录快照；在暂停写入的窗口生成一致备份。恢复演练应指向另一个数据库和文件目录，先验证记录和附件对应关系，再切换服务。当前本地备份脚本不适用于此场景。

## 已知运行边界

- 事件表轮询、进程内限流、本地文件存储适合单实例小规模演示，尚无负载测试数据。
- 通知事件不是可靠任务队列；校准可以恢复业务数据，但不会补发所有历史桌面通知。
- SSE 最多 5 分钟重新认证一次，撤销会话不是即时切断现有事件流。
- 上传在解析表单前限制实际请求字节数，并使用 MIME 白名单和单文件大小校验；尚无文件内容扫描、存储配额与自动孤立文件清理。
- 已读采用会话级时间位置，未实现逐条视口检测或同毫秒序号游标。
- 当前没有邮箱验证和密码找回流程；不以公网正式产品的完整账号体系自居。
