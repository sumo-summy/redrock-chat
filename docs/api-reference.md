# 业务接口说明

## 群文档知识库

GET /api/ai/knowledge 列出当前账号的群，POST /api/ai/knowledge 检索指定群文档并返回答案和原文。详见[请求参数、权限与降级](knowledge.md)。

## 个人 AI 对话

以下接口都要求有效登录。写请求还会校验来源和频率。会话归属由当前用户决定，其他账号的会话返回 404。

| 请求 | 行为 |
| --- | --- |
| `GET /api/ai/chats?before=<会话ID>` | 返回最近 50 个会话。首次省略 before，下一页传入末尾会话 ID。 |
| `GET /api/ai/chats?id=<会话ID>&before=<问答ID>` | 返回 chat、turns、hasOlder。每批最多 50 轮，按时间升序。加载早期记录时传入首轮 ID。 |
| `POST /api/ai/chats` | 传入 action、chatId。send 需要 question，retry 重试最后一轮未完成的回复。返回 SSE 事件 start、delta、finish。 |
| `PATCH /api/ai/chats` | 传入 id 和 title，标题去除首尾空格后为 1 至 80 个字符。 |
| `DELETE /api/ai/chats?id=<会话ID>` | 永久删除会话与所有问答。仍在生成时返回 409。 |

## 团队聊天

业务接口位于 `/api/chat/*`，一般返回 JSON；`/events` 返回 SSE，文件接口返回二进制。业务 JSON 与附件下载不缓存。认证接口位于 `/api/auth/*`，业务接口要求有效 Better Auth cookie。写请求检查 `Origin` 和用户级内存限流；JSON 请求流上限为 16,000 字节，文件上传使用单独的大小限制。
| 方法与路径 | 功能 | 关键权限 |
| --- | --- | --- |
| `GET PATCH /profile` | 查看或修改个人资料 | 当前用户 |
| `GET /users?q=` | 搜索其他用户 | 已登录 |
| `GET POST /contacts` | 列表或发送好友申请 | 已登录 |
| `PATCH DELETE /contacts/:id` | 处理或移除申请 | 关系参与者 |
| `GET POST /conversations` | 列表或创建私聊/群聊 | 已登录且目标为好友 |
| `PATCH DELETE /conversations/:id` | 修改或解散群组 | 管理员或群主 |
| `PATCH /conversations/:id/settings` | 置顶、静音、归档 | 当前成员 |
| `POST /conversations/:id/read` | 更新已读位置 | 当前成员 |
| `GET POST /conversations/:id/messages` | 分页读取或发送消息 | 当前成员 |
| `POST /conversations/:id/summary` | 生成对话摘要 | 当前成员 |
| `POST PATCH DELETE /conversations/:id/members` | 邀请、改角色、移除或退出 | 按群角色检查 |
| `PATCH DELETE /messages/:id` | 编辑或撤回消息 | 两分钟内的发送者 |
| `POST DELETE /messages/:id/favorite` | 收藏或取消收藏 | 当前成员 |
| `GET /favorites` | 查看仍有访问权的收藏 | 当前用户 |
| `GET /audit` | 查看自己的管理操作 | 当前用户 |
| `GET /integrations/openim` | 查看 OpenIM 配置就绪状态 | 已登录 |
| `GET /events` | SSE 消息、在线与输入状态事件流 | 已登录 |
| `POST /uploads` | 上传最多 10 MB 的图片或文件附件 | 已登录 |
| `GET /files/:id` | 读取附件 | 上传者或会话成员 |
| `POST /avatar` | 上传最多 2 MB 的头像 | 当前用户 |
| `POST /messages/:id/reaction` | 添加预设表情回应 | 会话成员 |
| `DELETE /messages/:id/reaction` | 移除自己的表情回应 | 会话成员 |
| `POST /messages/:id/forward` | 转发纯文字消息到已有会话 | 来源及目标会话成员 |
| `GET /blocks` | 查看自己拉黑的用户 | 当前用户 |
| `POST /users/:id/block` | 拉黑用户、隐藏好友关系并阻止私聊；不删除原好友记录 | 当前用户 |
| `DELETE /users/:id/block` | 解除拉黑 | 当前用户 |
| `POST /conversations/:id/typing` | 广播正在输入状态 | 当前成员 |

摘要响应包含 `decisions`、`todos`、`sources` 和 `range`。决定和待办通过 `sourceMessageIds` 引用本次输入消息，服务端拒绝不存在的引用。`assignee` 与 `dueDate` 未明确时为 `null`。`range` 标明输入时间范围、120 条上限及长文字截断情况。成功模型结果按当前会话与消息内容在进程内缓存 5 分钟；每次请求仍先校验成员权限。

独立接口 `POST /api/openim/session`：要求登录与可信来源，按当前账号同步 OpenIM 用户并返回用户凭证和服务地址；未配置返回 `configured: false`，服务异常返回 503。管理员密钥不会下发。

错误响应格式为 `{ "error": "可读说明", "requestId": "..." }`。可预期的输入、权限和不存在错误返回 4xx；未处理错误写入结构化日志，对客户端只返回通用 500 文案。

成功和错误响应均附带 `X-Request-ID`。消息发送携带 UUID `clientId`；同一发送者的相同请求重复提交复用消息，正文、会话、引用或附件不一致返回 409。分页使用 `before=<messageId>`，每页最多 50 条，返回的消息按时间和 ID 升序排列。`hasMore` 表示可能还有上一页，整页边界允许最后再请求一个空页。

摘要最多读取最近 120 条未撤回消息，外部模型默认等待 20 秒，可通过 AI_TIMEOUT_MS 调整至最多 120 秒；浏览器摘要请求上限 130 秒。免打扰会弱化未读标记并关闭该会话的桌面通知；编辑、撤回和表情回应事件不会弹出“新消息”通知。
