# OpenIM 原生模式

`CHAT_TRANSPORT="openim"` 启用原生模式。账号密码仍由 Better Auth / PGlite 保存；好友关系、好友申请、黑名单、群组、成员角色、消息、未读与消息同步直接通过用户身份的 OpenIM SDK 操作。没有向浏览器暴露管理员凭证，也没有通用管理员代理接口。

## 运行

启动现有 Docker Desktop 和 OpenIM 容器，再在项目中运行 `npm run db:local` 与 `npm run dev`。当前登录账号数据库路径固定为项目根目录下 `data/postgres-dev`，5433 端口；从其他工作目录启动脚本也不会改变此路径。

原数据库缺失、连接地址不一致、端口被占用或有启动锁时，`db:local` 拒绝启动。仅首次新建项目运行 `npm run db:create`，再用另一终端执行 `npm run db:init`。日常启动不需要初始化。强制结束进程可能留下 `data/postgres-dev.lock`：先核对锁内 PID 已停止，再移除该锁，不能在数据库运行时删除锁或复制内部文件。

OpenIM 原生模式下服务不可用时会停止发送并显示连接错误，不会悄悄改写旧数据库。SDK 恢复连接后同步消息；浏览器缓存不是唯一副本。重新连接按钮重新申请当前账号的用户凭证。

## 已实现

- 好友搜索、申请、接受、拒绝、删除和黑名单；用户搜索仅返回本项目账号，并先同步其 OpenIM 用户。
- 原生私聊与群聊，建群、邀请、成员列表、管理员调整、公告、退出与解散；权限由 OpenIM 校验。
- SDK 文本、引用、文件发送与撤回，历史加载、已读、置顶、免打扰；草稿按账号与会话保存在当前浏览器。
- SDK 事件更新页面、断线补收和全新浏览器历史恢复。
- 会话级已读仅在浏览器可见且处于当前聊天页时提交；切换到设置、联系人等页面不会继续标记该会话已读。
- 可选桌面通知仅提醒后台实时新消息，遵循全局和会话免打扰；离线补收、本人消息、已读消息及重复事件不提醒。
- 附件发送后保留的文字继续存为本机草稿，刷新或切换会话仍可恢复。
- AI 摘要使用当前浏览器加载的文字，受请求大小限制并明确标注范围；后端不以管理员身份读取任意用户消息。

原生版没有对旧版消息编辑、表情回应、收藏和转发做等价迁移。这些旧数据仍保存在只读「旧记录」中，避免模拟成不一致的 OpenIM 数据。旧引用、收藏和回应可查看；旧附件仍由原接口鉴权下载。新附件由 OpenIM 对象存储处理，下载链接遵循该服务的访问策略。

## 资料同步与账号会话

账号资料修改后由后端同步 OpenIM 昵称和头像，使用 [更新用户资料接口](https://docs.openim.io/platform-api/user/managing-users/update-a-user)。服务失败时账号资料仍会保存，并明确提示待同步；再次保存、重新连接或用户搜索时重试。为了兼容历史消息中保存的头像地址，配置 OpenIM 时暂时保留旧头像文件，纳入附件备份，后续需要单独制定清理策略。

Better Auth 的设备撤销与 OpenIM 凭证目前仍是两个独立生命周期。修改密码或撤销账号会话，不能据此承诺已立即吊销另一设备持有的 OpenIM token；服务端联动及真实双设备验证仍待完成。

## 已有数据迁移

先关闭 Web 服务，保持账号数据库与 OpenIM 运行：

```powershell
npm run openim:migrate
npm run openim:migrate -- --apply
```

不带 `--apply` 只检查计划。实际执行在 `data/openim-migration/` 保存源聊天快照和逐项 journal，保留原数据库。创建用户、导入已接受好友、黑名单和群角色后，按原发送者与时间顺序导入文字。已撤回消息只导入撤回提示；历史附件用旧记录入口保留。旧的申请状态、收藏、回应、引用结构及未读位置不自动转换，原记录仍可查阅。

已完成 journal 项不再重放；`pending` 表示上次请求结果不确定，脚本会停止。必须核对 OpenIM 实际结果后再调整 journal，不能直接删除整个 journal 重跑。journal 与源快照需要和该 OpenIM 实例一起保存，不能复用于其他实例。

本次导入前源数据：2 个账号、1 组好友关系、2 个会话、20 条消息。全部写入已有日志，原聊天表保持原数量。后续在原生模式创建的新聊天不再写入这些旧表。

`CHAT_TRANSPORT="legacy"` 是显式回退到旧版程序的开关，不会把切换后 OpenIM 中的新消息反向导入旧库；不能把两种模式当成无损互换。

## 数据实际在哪里

本机检查的持久目录：

| 数据 | 位置 |
| --- | --- |
| 登录账号、旧聊天 | `C:\Users\sumo\Desktop\chat\data\postgres-dev` |
| 旧附件 | `C:\Users\sumo\Desktop\chat\data\uploads` |
| OpenIM MongoDB | `C:\Users\sumo\Desktop\openim-docker\components\mongodb\data\db` |
| OpenIM 附件 / MinIO | `C:\Users\sumo\Desktop\openim-docker\components\mnt\data` |
| Redis | `C:\Users\sumo\Desktop\openim-docker\components\redis\data` |

**当前 OpenIM 配置为聊天记录保留 365 天、附件保留 180 天。并非永久保留。** 这是现有 Docker 服务的清理策略，本次没有修改它。OpenIM 服务容器本身没有配置目录挂载；长期策略必须在部署配置中持久化设置，并验证容器重建后仍生效。备份需覆盖 MongoDB、对象存储及配置，不能只运行本项目的 `db:backup`。该命令仅备份账号库和旧附件。数据库运行中不要直接复制内部文件作为一致性备份。

## 验证

`npm run check` 验证类型、单元测试与生产构建。普通 E2E 自动使用隔离数据库与 legacy 模式，不会操作日常数据。

```powershell
$env:OPENIM_LIVE_TEST='1'
$env:OPENIM_NATIVE_TEST='1'
npx playwright test tests/openim-native.e2e.spec.ts
Remove-Item Env:OPENIM_NATIVE_TEST
Remove-Item Env:OPENIM_LIVE_TEST
npx playwright test
```

原生测试在隔离账号数据库中创建测试账号，但会在本机真实 OpenIM 中留下用户、群和测试消息。覆盖好友申请、私聊、群聊、离线补收、附件、新设备恢复与双向收发，并断言旧会话表为空、旧写接口返回 409。

迁移遵循 [OpenIM 官方迁移说明](https://docs.openim.io/platform-api/migration-to-openim)，接口签名以安装的 WASM SDK 类型与本机 v3.8.3-patch.15 服务实测为准。

本轮验证结果：37 项单元测试、TypeScript 与生产构建通过；普通 E2E 7 项通过；真实原生 E2E 覆盖好友、群、双向消息、断线、附件、撤回、摘要及新设备历史恢复，桌面和 390px 手机截图已检查。迁移 journal 为 20 个不同 serverMsgID，pending 为 0，重复执行跳过已完成记录。
