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
