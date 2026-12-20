# RedRockChat 访客演示

[在 Render 上部署](https://render.com/deploy?repo=https://github.com/sumo-summy/redrock-chat/tree/deploy/render-demo)

使用免费 Node Web Service。PostgreSQL 仅监听回环地址，每次启动使用新的临时目录，实例休眠、重启或重新部署后数据丢失。不要输入私人信息。演示仅适用于低流量作品展示，无付费模型、OpenIM、上传或独立协作服务。访客可以体验群聊、文档预览和知识库原文检索。

仅在独立的全新构建目录运行 render.yaml 中的构建命令。prepare.mjs 会替换该目录内的登录入口和部分接口，不应在开发目录执行。Linux 构建会安装独立数据库依赖，其他平台先执行 npm install --prefix deploy/render/pg。本地验证时运行 node deploy/render/start.mjs，访问 http://127.0.0.1:3264 。不需要 .env。

手工验证：分别用普通窗口和隐私窗口进入演示，打开产品发布小组，发送消息。另一窗口不应看到该消息。进入知识库问答，搜索“验收清单什么时候提交？”，展开原文并核对周四 18:00 的截止时间。
