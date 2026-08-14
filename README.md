# Redrock Chat Web

红岩网校工作站内部聊天产品的 Web 端第一版框架。当前使用模拟数据，可直接体验会话与文本消息、通讯录、只读文档和个人中心。

## 本地运行

```bash
npm install
npm run dev
```

生产构建与检查：

```bash
npm run build
npm run lint
```

## 接口接入

- `src/services/api.js`：完整映射 `redrock_chat v1.1` 的 11 个 HTTP 接口。
- `src/services/openim.js`：OpenIM Web SDK 适配边界与接入顺序说明。
- `src/App.jsx`：具体用户动作旁标有对应 HTTP API / OpenIM SDK 接入点。

配置后端地址时新增 `.env.local`：

```env
VITE_API_BASE_URL=https://api.example.com
```

当前 SSO JWT 与 OpenIM token 的职责需由后端在正式接入前确认；两者不应在前端默认视为同一种凭证。

## OpenIM 接入

项目已安装 `@openim/wasm-client-sdk`，并接入以下能力：

- SDK 初始化与 Web 平台登录
- 连接成功、失败、Token 失效和被踢下线事件
- 会话列表及会话变更事件
- 历史消息拉取与会话已读
- 文本消息创建、发送和批量新消息监听
- 创建群聊及获取单聊会话

复制 `.env.example` 为 `.env.local`，填写 OpenIM 服务地址并启用：

```env
VITE_OPENIM_ENABLED=true
VITE_OPENIM_API_ADDR=https://im-api.example.com
VITE_OPENIM_WS_ADDR=wss://im-ws.example.com
```

生产环境的用户凭证必须由业务后端签发。建议将 `POST /api/v1/auth/login` 响应扩展为：

```json
{
  "token": "redrock-business-jwt",
  "user": {},
  "openim": {
    "user_id": "redrock-user-1",
    "token": "openim-user-token",
    "api_addr": "https://im-api.example.com",
    "ws_addr": "wss://im-ws.example.com"
  }
}
```

Web 端登录适配器会自动保存 `openim` 字段并建立连接。`.env.local` 中的 `VITE_OPENIM_USER_ID` 和 `VITE_OPENIM_TOKEN` 仅用于本地联调，不应提交或用于生产环境。

## SSO 登录流程

登录页已经实现完整的授权码流程：

1. 未登录用户进入登录页；
2. 点击统一身份认证，生成随机 `state` 并跳转文档系统；
3. 文档系统携带 `code` 和 `state` 回跳；
4. Web 端校验 `state`，调用 `POST /api/v1/auth/login`；
5. 保存业务 JWT 和 OpenIM 凭证，随后建立 OpenIM 连接；
6. 刷新页面时通过 `GET /api/v1/me` 恢复登录用户；
7. 退出时依次退出 OpenIM、调用业务 logout 并清理本地凭证。

SSO 配置示例：

```env
VITE_SSO_AUTHORIZE_URL=https://docs.example.com/oauth/authorize
VITE_SSO_CLIENT_ID=redrock-chat-web
VITE_SSO_REDIRECT_URI=http://localhost:5173/
```

只有本地开发需要绕过真实 SSO 时，才设置 `VITE_AUTH_BYPASS=true`。

## 目录结构

```text
src/
├─ components/
│  ├─ common/          # Avatar、Icon、SearchField 等无业务通用组件
│  ├─ feedback/        # 全局弹窗、提示反馈
│  └─ layout/          # 应用级布局和导航
├─ data/               # 开发阶段模拟数据，接入 API 后可删除
├─ features/
│  ├─ chat/            # 会话列表、消息流、消息输入
│  ├─ contacts/        # 通讯录和成员详情
│  ├─ documents/       # 文档列表和文档详情
│  └─ profile/         # 个人中心
├─ services/
│  ├─ api.js           # redrock_chat HTTP 接口适配层
│  └─ openim.js        # OpenIM Web SDK 适配边界
├─ App.jsx             # 跨模块状态与业务流程编排
├─ App.css             # 当前视觉样式
└─ main.jsx            # React 应用入口
```

新增代码应优先放进对应的 `features` 目录；只有跨两个以上业务模块复用的组件才放入 `components/common`。页面组件不直接调用 `fetch` 或 OpenIM SDK，统一通过 `services` 层接入。
