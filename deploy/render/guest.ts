import { randomBytes } from "node:crypto";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { api, HttpError, json } from "@/lib/http";
import { sendDocumentMessage } from "@/lib/document-message";
import * as Y from "yjs";

let nextMinute = 0, issued = 0, active = 0;
export const POST = api(async request => {
  if (!process.env.PUBLIC_DEMO_ORIGIN || request.headers.get("origin") !== process.env.PUBLIC_DEMO_ORIGIN)
    throw new HttpError(403, "只允许从演示站点进入");
  if (await auth.api.getSession({headers:request.headers})) return json({ok:true});
  if (Date.now() >= nextMinute) { nextMinute = Date.now()+60000; issued = 0; }
  if (active >= 2 || issued >= 10) throw new HttpError(429, "体验人数较多，请稍后再试");
  issued++; active++;
  try {
    if (await db.user.count() >= 500) throw new HttpError(503, "临时工作区已满，请稍后再试");
    const result = await auth.api.signUpEmail({
      body:{ name:"体验者", email:crypto.randomUUID()+"@example.test", password:randomBytes(24).toString("hex") },
      asResponse:true
    });
    if (!result.ok) throw new HttpError(503,"无法创建临时账号");
    const {user} = await result.json();
    const group = await db.conversation.create({data:{
      name:"产品发布小组", kind:"GROUP", announcement:"独立演示空间 · 重启后清空 · 请勿输入私人信息",
      members:{create:{userId:user.id,role:"OWNER"}},
      messages:{create:{senderId:user.id, clientId:crypto.randomUUID(),text:"欢迎体验！可以在这里发送消息，或打开下方文档。进入知识库问答，试试搜索「验收清单什么时候提交？」。"}}
    }});
    const content = "# 发布验收指南\n\n请在本周四 18:00 前提交验收清单，附上预览链接和测试报告。\n\n## 周五评审\n\n上午 10:00 演示新功能，并核对移动端截图。";
    const doc = new Y.Doc();
    doc.getText("markdown").insert(0, content);
    const update = new Uint8Array(Y.encodeStateAsUpdate(doc));
    doc.destroy();
    const item = await db.collabDocument.create({data:{
      title:"发布验收指南",groupId:group.id,creatorId:user.id,
      updates:{create:{actorId:user.id,data:update}},
      versions:{create:{actorId:user.id,content,reason:"create"}}
    }});
    await sendDocumentMessage(user,group.id,item.id);
    const response = json({ok:true});
    for (const cookie of result.headers.getSetCookie()) response.headers.append("set-cookie",cookie);
    return response;
  } finally { active--; }
});
