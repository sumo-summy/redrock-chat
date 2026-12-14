# 群文档问答

在个人首页进入「知识库问答」，选定一个群后再提问。每次独立检索，关闭弹窗后不把结果保存到个人会话。群聊记录与本地上传附件不在检索范围内。

## 检索路径

1. [服务端](../app/api/ai/knowledge/route.ts)验证登录态、请求来源、频率和群成员资格。只读所选群最近更新的 30 篇未删除文档，按 Yjs 更新记录还原 Markdown，每篇取前 20,000 个 UTF-16 代码单元。
2. [检索模块](../lib/knowledge.ts)按 420 长度切片，步长 360。相邻片段重叠 60，减少切断术语造成的漏检。NFKC 归一化后，英文按单词、中文按相邻双字匹配。
3. 对每个查询词统计命中的片段数，出现越少的词权重越大。标题命中权重为 1.4，正文为 1。按得分排序后每篇至多选 2 段，合计至多 3 段。这是请求时的关键词检索，不依赖向量服务；同义改写可能漏检，大型资料库应评估持久化索引。
4. 未命中直接返回空来源。命中后，复核群权限及文档版本，将问题、标题和片段发送至配置的模型。返回前再次检查。模型不可用时仍展示原文。来源链接由应用根据真实文档 ID 生成，打开时重新鉴权。模型给出的引用编号和结论仍需对照原文。

## 接口

- `GET /api/ai/knowledge` 返回当前用户可选的群组 `groups`。
- `POST /api/ai/knowledge` 接受 JSON `{"groupId":"群 ID","question":"验收清单什么时候提交？"}`。问题长度为 1–500。返回 `answer` 和 `sources`，每条来源包含 `id`、`title` 和 `text`。
- 非成员返回 403。已选文档在生成过程中变更时返回 409，重新提问可获得最新内容。

## 可复现验证

```sh
npx vitest run tests/knowledge.test.ts
npm run build:mvp
node scripts/test-mvp.mjs knowledge
```

[单测](../tests/knowledge.test.ts)验证分块边界、英文归一化、标题排序与数量上限。[浏览器测试](../tests/knowledge.e2e.spec.ts)验证移出成员后的拒绝访问、无结果时零模型请求、模型接收正确片段以及来源链接。模拟模型只验证应用流程，不能据此推断真实回答准确率。

如需重新生成 README 截图，先完成演示构建，在 PowerShell 运行 `$env:CAPTURE_DOCS="1"; node scripts/test-mvp.mjs screenshots`。使用虚构数据，会更新 `docs/images/` 下的四张图片。
