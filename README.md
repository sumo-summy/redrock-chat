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
