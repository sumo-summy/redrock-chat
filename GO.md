# Redrock Chat Server — Go 后端

Go 后端服务，实现 `redrock_chat_v1_api.md` 中定义的 11 个 API 接口。

## 技术栈

- **Web 框架**：Gin
- **ORM**：GORM
- **数据库**：MySQL
- **JWT**：golang-jwt/v5
- **配置**：Viper (YAML)

## 目录结构

```
server/
├── cmd/server/main.go              # 入口
├── configs/config.yaml            # 配置文件（在这里改数据库密码等）
├── scripts/migrate.sql            # 数据库初始化脚本（含测试数据）
├── internal/
│   ├── config/config.go           # 配置加载
│   ├── middleware/middleware.go   # JWT 鉴权 + CORS
│   ├── handler/                   # HTTP 处理器（5 个领域）
│   │   ├── auth_handler.go        #   login / logout / me
│   │   ├── contact_handler.go     #   members
│   │   ├── session_handler.go     #   sessions
│   │   ├── message_handler.go     #   messages
│   │   └── doc_handler.go         #   documents
│   ├── service/                   # 业务逻辑
│   │   ├── auth_service.go        #   认证 + 通讯录 + 会话 + 消息 + 文档
│   │   ├── sso_service.go          #   SSO OAuth2 对接
│   │   └── openim_service.go       #   OpenIM token 签发
│   ├── model/models.go            # 数据库模型
│   ├── repository/repository.go   # 数据访问层
│   ├── dto/dto.go                 # 请求/响应结构体
│   └── router/router.go           # 路由注册
├── pkg/
│   ├── jwt/jwt.go                 # JWT 工具
│   └── response/response.go       # 统一响应格式
├── go.mod
└── .gitignore
```

---

## 快速启动（3 步）

### 前置条件

- Go 1.22+
- MySQL 5.7+ / 8.0+
- Git

### 步骤 1：初始化数据库

```bash
# 用 root 账户执行 SQL 脚本，会自动创建数据库 + 表 + 测试数据
mysql -u root -p < server/scripts/migrate.sql
```

> 这会创建 `redrock_chat` 数据库，包含 users、sessions、session_members、messages、documents 五张表，并插入 6 个测试用户和 4 篇测试文档。

### 步骤 2：修改配置

编辑 [server/configs/config.yaml](server/configs/config.yaml)：

```yaml
database:
  host: "127.0.0.1"
  port: 3306
  user: "root"
  password: "你的MySQL密码"    # ← 改这里
  dbname: "redrock_chat"
  charset: "utf8mb4"
```

其他配置项先保持默认（SSO 和 OpenIM 都是 `enabled: false`）。

### 步骤 3：启动后端

```bash
cd server
go mod tidy
go run cmd/server/main.go
```

看到以下输出说明启动成功：

```
Redrock Chat Server 启动在 http://0.0.0.0:8080
```

### 步骤 4：启动前端联调

回到项目根目录：

```bash
# 根目录创建 .env.local
# VITE_API_BASE_URL 留空，走 Vite 代理转发到 localhost:8080
# VITE_AUTH_BYPASS=true 先开着，因为 SSO 还没配

npm run dev
```

前端 `http://localhost:5173` 的所有 `/api` 请求会自动代理到 `http://localhost:8080`。

---

## 配置详解

### 完整配置项说明

```yaml
# ========== 服务 ==========
server:
  host: "0.0.0.0"        # 监听地址
  port: 8080             # 监听端口
  mode: "debug"          # debug 输出日志，release 关闭

# ========== 数据库 ==========
database:
  host: "127.0.0.1"
  port: 3306
  user: "root"
  password: ""           # ← 你的 MySQL 密码
  dbname: "redrock_chat"
  charset: "utf8mb4"

# ========== JWT ==========
jwt:
  secret: "dev-secret-change-me"  # ← 生产环境必须改成随机字符串！
  expire_hours: 2                 # JWT 有效期 2 小时

# ========== SSO ==========
sso:
  enabled: false                   # ← false=mock模式，true=走真实SSO
  client_id: "redrock-chat-web"
  client_secret: ""                # SSO 后台分配的密钥
  token_url: "https://docs.example.com/oauth/token"
  userinfo_url: "https://docs.example.com/oauth/userinfo"
  redirect_uri: "http://localhost:5173/"

# ========== OpenIM ==========
openim:
  enabled: false                   # ← false=不返回openim凭证
  api_addr: "https://im-api.example.com"
  ws_addr: "wss://im-ws.example.com"
  admin_user: "admin"
  admin_secret: ""
```

### 环境变量覆盖

生产环境可以用环境变量覆盖配置（避免把密码写进 yaml）：

| 环境变量 | 覆盖的配置 |
|---------|-----------|
| `DATABASE_HOST` | `database.host` |
| `DATABASE_PASSWORD` | `database.password` |
| `JWT_SECRET` | `jwt.secret` |

---


### 配置步骤

#### 1. 在文档系统 SSO 后台注册 OAuth2 应用

找文档系统管理员，登记一个 OAuth2 Client：

| 字段 | 值 |
|------|-----|
| Client ID | `redrock-chat-web` |
| Redirect URI 白名单 | `http://localhost:5173/`（开发）<br>`https://你的域名/`（生产） |
| 授权方式 | Authorization Code（授权码模式） |
| response_type | `code` |

> ⚠️ **Redirect URI 必须完全一致**，包括末尾的 `/`、端口号、协议（http/https），差一个字符 SSO 会报 `invalid_redirect_uri`。

#### 2. 获取以下信息填入 config.yaml

| 你需要拿到的 | 填入配置 | 说明 |
|-------------|---------|------|
| Client ID | `sso.client_id` | SSO 后台分配的应用 ID |
| Client Secret | `sso.client_secret` | SSO 后台分配的密钥（**只在后端用**） |
| Token Endpoint | `sso.token_url` | 用 code 换 access_token 的 URL |
| Userinfo Endpoint | `sso.userinfo_url` | 用 access_token 取用户信息的 URL |

#### 3. 修改配置

```yaml
sso:
  enabled: true                    # ← 改为 true
  client_id: "redrock-chat-web"   # SSO 后台分配的
  client_secret: "你的-secret"     # SSO 后台分配的
  token_url: "https://docs.redrock.team/oauth/token"
  userinfo_url: "https://docs.redrock.team/oauth/userinfo"
  redirect_uri: "http://localhost:5173/"
```

#### 4. 修改前端 .env.local

```env
VITE_SSO_AUTHORIZE_URL=https://docs.redrock.team/oauth/authorize
VITE_SSO_CLIENT_ID=redrock-chat-web
VITE_SSO_REDIRECT_URI=http://localhost:5173/
# 关闭 bypass，走真实 SSO
VITE_AUTH_BYPASS=false
```

#### 5. SSO 返回字段映射

后端 `sso_service.go` 的 `GetUserInfo()` 期望 SSO 的 userinfo 接口返回：

```json
{
  "uid": "用户唯一标识",
  "name": "昵称",
  "avatar": "头像URL",
  "email": "邮箱"
}
```

如果你的文档系统 SSO 返回的字段名不同，修改 [server/internal/service/sso_service.go](server/internal/service/sso_service.go) 中的 `SSOUserInfo` 结构体。

---

## OpenIM 配置指南

### 什么时候需要配 OpenIM？

| 场景 | OpenIM 配置 | 说明 |
|------|------------|------|
| **不需要实时消息** | `openim.enabled: false` | 消息走 HTTP 接口（轮询） |
| **需要实时推送** | `openim.enabled: true` | 部署 OpenIM Server，前端直连 SDK |

### 配置步骤

#### 1. 部署 OpenIM Server

用 Docker Compose 部署，参考 [OpenIM 官方文档](https://docs.openim.io/)。

#### 2. 修改后端配置

```yaml
openim:
  enabled: true
  api_addr: "https://im-api.your-domain.com"   # OpenIM API 地址
  ws_addr: "wss://im-ws.your-domain.com"       # OpenIM WebSocket 地址
  admin_user: "admin"                          # OpenIM 管理员账号
  admin_secret: "你的-admin-secret"            # OpenIM 管理员密钥
```

后端 `login` 接口会在用户登录时：
1. 用 admin 账号登录 OpenIM 管理 API
2. 为当前用户签发 OpenIM user token
3. 将 `{ user_id, token, api_addr, ws_addr }` 放入 login 响应的 `openim` 字段

#### 3. 修改前端配置

```env
VITE_OPENIM_ENABLED=true
```

前端 `App.jsx` 会自动从 login 响应中取出 openim 凭证，建立 WebSocket 连接，消息走 OpenIM SDK。

---

## API 接口测试

后端启动后，可以用 curl 测试：

### 1. 登录（Mock 模式）

```bash
curl -X POST http://localhost:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"code":"mock-001"}'
```

响应：

```json
{
  "code": 0,
  "msg": "ok",
  "data": {
    "token": "eyJhbGciOi...",
    "user": {
      "id": 1,
      "name": "林墨",
      "avatar": "",
      "department": "产品研发部",
      "position": "部员",
      "email": "linmo@redrock.team"
    }
  }
}
```

### 2. 获取当前用户

```bash
curl http://localhost:8080/api/v1/me \
  -H "Authorization: Bearer <上一步拿到的token>"
```

### 3. 获取成员列表

```bash
curl "http://localhost:8080/api/v1/members?page=1&page_size=20" \
  -H "Authorization: Bearer <token>"
```

### 4. 获取文档列表

```bash
curl "http://localhost:8080/api/v1/documents" \
  -H "Authorization: Bearer <token>"
```

---

## 开发顺序建议

### 阶段 1：认证链路（先跑通这个）

1. ✅ MySQL 建库 + 导入测试数据
2. ✅ `sso.enabled: false`（Mock 模式）
3. ✅ 启动后端，用 curl 测试 login → me → logout
4. ✅ 前端 `.env.local` 设 `VITE_AUTH_BYPASS=false`
5. ✅ 前端调用 login 接口，拿 JWT，后续请求自动带 Bearer 头

### 阶段 2：业务接口

1. 通讯录：前端 `App.jsx` 把 `mockData.members` 替换成 `redrockApi.getMembers()`
2. 文档：把 `mockData.documents` 替换成 `redrockApi.getDocuments()`
3. 会话/消息：先走 HTTP 接口，或直接上 OpenIM

### 阶段 3：对接 SSO

1. 文档系统注册 OAuth2 Client
2. 后端 `sso.enabled: true`，填入真实 URL
3. 前端配 `VITE_SSO_AUTHORIZE_URL`

### 阶段 4：对接 OpenIM（可选）

1. 部署 OpenIM Server
2. 后端 `openim.enabled: true`
3. 前端 `VITE_OPENIM_ENABLED=true`

---

## 常见问题

### Q: 报 `数据库连接失败`？

检查 `config.yaml` 里的 `database.password` 是否正确，MySQL 是否在运行。

### Q: 前端请求报 401？

检查请求头是否带了 `Authorization: Bearer <token>`。前端 [src/services/api.js](src/services/api.js) 会自动从 localStorage 取 token 注入。

### Q: SSO 回调报 `invalid_redirect_uri`？

Redirect URI 必须和 SSO 后台登记的**完全一致**，包括：
- 协议（http vs https）
- 端口号
- 末尾的 `/`
- 大小写

### Q: OpenIM 连不上？

检查：
1. OpenIM Server 是否正常运行
2. 后端 `openim.enabled: true` 且 admin 配置正确
3. 前端 login 响应里是否包含 `openim` 字段
4. 前端 `VITE_OPENIM_ENABLED=true`

### Q: Mock 模式下怎么测试不同用户？

直接传不同的 code 值：
- `{"code":"mock-001"}` → 林墨
- `{"code":"mock-002"}` → 周洋
- `{"code":"任意字符串"}` → 首次登录会自动创建新用户

### Q: 生产环境怎么部署？

1. 编译：`GOOS=linux GOARCH=amd64 go build -o server cmd/server/main.go`
2. 配置：用环境变量覆盖敏感配置（`DATABASE_PASSWORD`、`JWT_SECRET`）
3. 反向代理：用 Nginx 转发 `/api` 到 Go 服务
4. 前端构建后放在 Nginx 静态目录
