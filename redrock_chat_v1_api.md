# redrock_chat 第一版 API 定义（简单基础版 v1.1）

> **产品原型**：红岩网校工作站内部聊天产品（redrock chat）
> **版本**：v1.1 —— 简单基础版，只保留最小可用闭环
> **目标**：够简单、能跑通，覆盖产品四大模块的核心主流程

---

# 第一部分 · 设计原则（简单版）

1. **只做最小闭环**：登录 → 找会话 → 发消息 → 收消息；通讯录找人；文档只读；
2. **单服务起步**：第一版一个 go-zero api 服务（`redrock-chat`），内部按
   `login / contact / session / message / doc` 五个领域目录组织，不拆微服务；
3. **SSO 登录**：对接文档系统 SSO，不建独立账号体系；后端持有 SSO 客户端，前端只传授权码；
4. **JWT 鉴权**：除 `login` 外所有接口需 `Authorization: Bearer <token>`；
5. **统一响应**：`{"code":0,"msg":"ok","data":{...}}`；`401` token 失效、`403` 无权限、`404` 不存在；
6. **文本优先**：第一版消息只支持文本（type=1），图片/音频/文件留待后续；
7. **分页**：`page`（1 起）+ `page_size`（默认 20），返回 `total`；
8. **时间**：int64 毫秒时间戳。

---

# 第二部分 · API 清单（共 11 个）

| # | 方法 | 路径 | 领域 | 说明 |
|---|---|---|---|---|
| 1 | POST | /api/v1/auth/login | 登录 | SSO 授权码登录，返回 token + 用户信息 |
| 2 | POST | /api/v1/auth/logout | 登录 | 退出登录 |
| 3 | GET | /api/v1/me | 我的 | 当前用户个人信息 |
| 4 | GET | /api/v1/members | 通讯录 | 成员列表（姓名搜索 + 职务筛选） |
| 5 | GET | /api/v1/members/:id | 通讯录 | 成员详情 |
| 6 | GET | /api/v1/sessions | 会话 | 会话列表（含未读数，按最近消息倒序） |
| 7 | POST | /api/v1/sessions | 会话 | 创建会话（私聊/群聊） |
| 8 | GET | /api/v1/sessions/:id/messages | 消息 | 历史消息分页 |
| 9 | POST | /api/v1/sessions/:id/messages | 消息 | 发送文本消息 |
| 10 | GET | /api/v1/documents | 文档 | 文档列表（名称搜索） |
| 11 | GET | /api/v1/documents/:id | 文档 | 文档详情 |

---

# 第三部分 · API 定义

## 1. POST /api/v1/auth/login —— SSO 登录（不鉴权）

```jsonc
// 请求
{
  "code": "sso-auth-code",          // 必填：SSO 授权码（前端跳转文档系统授权后获得）
  "redirect_uri": "https://app.example.com/callback"  // 可选
}
// 响应 data
{
  "token": "eyJhbGciOi...",         // JWT，有效期 2h
  "user": {
    "id": 1, "name": "张三", "avatar": "https://.../a.png",
    "department": "产品研发部", "position": "部员",   // 部门 + 职务
    "email": "zhangsan@example.com"
  }
}
// 行为：code → SSO 换取用户信息 → 本地 upsert user → 签发 JWT
// 首次登录自动建号（不单独做注册接口）
```

## 2. POST /api/v1/auth/logout —— 退出登录（鉴权）

```jsonc
// 请求：无 body（携带 Authorization）
// 响应 data：null
// 行为：token 加入黑名单（Redis），前端跳转文档系统登录页
```

## 3. GET /api/v1/me —— 我的信息（鉴权）

```jsonc
// 响应 data
{
  "id": 1, "name": "张三", "avatar": "https://.../a.png",
  "department": "产品研发部", "position": "部员",
  "email": "zhangsan@example.com"
}
// 对应产品「我的」页面：大头像、姓名、部门+职务副标题、部门卡片、职位卡片
```

## 4. GET /api/v1/members —— 成员列表（鉴权，通讯录全员可见）

```jsonc
// 请求 query
keyword=张&position=部员&page=1&page_size=20
// 参数：keyword 可选（姓名模糊搜索）；position 可选（全部/站长/部长/部员）
// 响应 data
{
  "total": 45,
  "items": [
    { "id": 1, "name": "张三", "avatar": "...", "department": "产品研发部", "position": "部员" }
  ]
}
// 对应产品「通讯录」：姓名搜索 + 职务筛选
```

## 5. GET /api/v1/members/:id —— 成员详情（鉴权）

```jsonc
// 响应 data
{
  "id": 1, "name": "张三", "avatar": "...",
  "department": "产品研发部", "position": "部员",
  "email": "zhangsan@example.com"
}
// 对应产品「成员详情」：大头像、姓名、部门+职务、发起私聊入口
```

## 6. GET /api/v1/sessions —— 会话列表（鉴权）

```jsonc
// 响应 data
{
  "items": [
    { "id": 101, "type": 1,                    // type: 1=私聊 2=群聊
      "name": "李四", "avatar": "...",          // 私聊=对方；群聊=群名
      "subtitle": "产品研发部",                  // 群成员数/部门职务/机器人说明
      "last_msg": "你好", "last_time": 1720000000000,
      "unread": 3, "mute": false }
  ]
}
// 对应产品「会话列表」：头像/名称/最后消息摘要/时间/未读红色角标；按 last_time 倒序
// 点击会话后未读清零：前端调接口 9 拉历史时后端自动清零，或单独说明
```

## 7. POST /api/v1/sessions —— 创建会话（鉴权）

```jsonc
// 请求（私聊）
{
  "type": 1,
  "user_id": 5                       // 对方成员 id（私聊）
}
// 请求（群聊）
{
  "type": 2,
  "name": "26届同学群",              // 群名称，必填
  "member_ids": [2, 3, 5]            // 可选：初始成员
}
// 响应 data：同会话列表项（SessionInfo）
// 行为：私聊已存在则直接返回不重复建；群聊创建者自动成为群主并加入
```

## 8. GET /api/v1/sessions/:id/messages —— 历史消息（鉴权，分页）

```jsonc
// 请求 query
page=1&page_size=20&before_id=0     // before_id 可选：往前翻页
// 响应 data
{
  "total": 100,
  "items": [
    { "id": 9001, "session_id": 101, "sender_id": 1, "sender_name": "张三",
      "type": 1, "content": "你好", "created_at": 1720000000000 }
  ]
}
// 对应产品「历史消息」：时间正序展示；第一版仅基础分页，不做多维筛选
```

## 9. POST /api/v1/sessions/:id/messages —— 发送文本消息（鉴权）

```jsonc
// 请求
{ "type": 1, "content": "你好" }     // type 第一版仅 1=text
// 响应 data：Message（同历史消息项）
// 行为：写库 → 推送在线成员（WebSocket，可选）→ 离线成员未读+1
```

## 10. GET /api/v1/documents —— 文档列表（鉴权，权限跟随文档系统）

```jsonc
// 请求 query
keyword=寄存器&page=1&page_size=20  // keyword 可选：按文档名称模糊搜索
// 响应 data
{
  "total": 12,
  "items": [
    { "id": "doc-abc", "title": "QEMU 外设建模",
      "creator": "张三", "updated_at": 1720000000000 }
  ]
}
// 对应产品「文档列表」：名称/创建人/最近更新时间；后端按文档系统权限过滤，无权限不返回
```

## 11. GET /api/v1/documents/:id —— 文档详情（鉴权）

```jsonc
// 响应 data
{
  "id": "doc-abc", "title": "QEMU 外设建模",
  "creator": "张三", "updated_at": 1720000000000,
  "content": "# 标题\n正文 markdown..."     // 富文本正文
}
// 对应产品「文档详情」：元信息（创建人/时间）+ 正文；无权限返回 403
```

---

# 第四部分 · 第一版满足的产品要求（对照原型）

| 产品原型模块 | 原型要求 | 第一版 API | 满足说明 |
|---|---|---|---|
| **三、登录与身份认证** | SSO 单点登录，不建独立账号体系 | `POST /auth/login`、`POST /auth/logout` | 授权码登录，首次自动建号；退出清 token 跳转文档系统 |
| **四、消息 - 会话列表** | 会话列表展示头像/名称/摘要/时间/未读，私聊群聊两类 | `GET /sessions` | 返回四要素 + 未读角标 + 倒序 |
| **四、消息 - 聊天窗口** | 文本消息发送（Enter 发送）、气泡左右区分 | `POST /sessions/:id/messages` | 文本消息发送，sender_id 区分方向 |
| **四、消息 - 历史消息** | 历史记录弹窗、基础查看 | `GET /sessions/:id/messages` | 分页历史；多维筛选留后续 |
| **五、通讯录** | 成员列表、姓名搜索、职务筛选、成员详情、发起私聊 | `GET /members`、`GET /members/:id` | 搜索 + 职务筛选 + 详情；发起私聊=调 `POST /sessions` |
| **六、文档** | 文档列表（名称/创建人/时间）、文档详情 | `GET /documents`、`GET /documents/:id` | 列表 + 详情，权限后端跟随文档系统 |
| **九、个人中心** | 个人信息展示（头像/姓名/部门/职务） | `GET /me` | 我的信息接口 |
| **会话类型** | 私聊、群聊 | `POST /sessions`（type=1/2） | 私聊 + 群聊（含群主/成员） |

## 第一版明确不做（留待 v1.2+）

- 图片/音频/文件消息（仅文本）
- 引用回复、@提及、消息撤回、多选删除
- 历史多维检索（关键词/日期/类型组合）
- 文档转发、文档下载、文档库上传
- 系统通知会话、文档联动机器人（预留会话类型）
- 群管理高级功能（管理员设置、移出成员、转让群主、解散群）
- 消息免打扰、头像上传（预设色头像可后置）
- WebSocket 实时推送（HTTP 轮询兜底）

---

# 附录 · 数据结构（简单版）

```jsonc
// UserInfo
{ "id": 1, "name": "张三", "avatar": "...", "department": "产品研发部",
  "position": "部员", "email": "..." }

// SessionInfo
{ "id": 101, "type": 1, "name": "李四", "avatar": "...", "subtitle": "产品研发部",
  "last_msg": "你好", "last_time": 1720000000000, "unread": 3, "mute": false }

// Message
{ "id": 9001, "session_id": 101, "sender_id": 1, "sender_name": "张三",
  "type": 1, "content": "你好", "created_at": 1720000000000 }

// DocSummary / DocDetail
{ "id": "doc-abc", "title": "...", "creator": "张三", "updated_at": 1720000000000 }
{ "id": "doc-abc", "title": "...", "creator": "张三", "updated_at": 1720000000000, "content": "..." }
```
