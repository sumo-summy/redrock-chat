import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { createConversation,createUser } from "./support";

test("红岩 MVP 群文档检索、引用、空结果和跨群隔离", async ({browser}) => {
  test.skip(process.env.AI_LOCAL_TEST === "1");
  const calls:string[]=[];
  const mock=createServer(async (req,res)=>{
    const body:Buffer[]=[];
    for await (const part of req) body.push(part);
    calls.push(Buffer.concat(body).toString());
    res.writeHead(200,{"Content-Type":"text/event-stream"});
    res.end('data: {"choices":[{"delta":{"content":"周四提交 [1]"}}]}\n\ndata: [DONE]\n\n');
  });
  await new Promise<void>((ok,fail)=>{mock.once("error",fail);mock.listen(Number(process.env.AI_HOME_TEST_MODEL_PORT||18371),"127.0.0.1",ok);});
  const owner=await createUser(browser,"kbowner"), reader=await createUser(browser,"kbreader"), other=await createUser(browser,"kbother");
  try {
    const groupId=await createConversation(owner,[reader,other]);
    const doc=await owner.api.post("/api/documents",{data:{groupId,title:"周报规范",body:"每周四提交周报，编号 RR71。"}});
    expect(doc.status(),await doc.text()).toBe(201);
    const id=(await doc.json()).document.id;
    await owner.api.delete("/api/chat/conversations/"+groupId+"/members",{data:{userId:other.id}});
    const url="/api/ai/knowledge";
    expect((await other.api.post(url,{data:{groupId,question:"周报规范"}})).status()).toBe(403);
    const miss=await reader.api.post(url,{data:{groupId,question:"天气预报"}});
    expect((await miss.json()).sources).toEqual([]);
    expect(calls).toHaveLength(0);
    const page=await reader.context.newPage();
    await page.goto("/");
    await page.getByRole("button",{name:"知识库问答"}).click();
    await page.getByLabel("知识库问题").fill("周报什么时候提交？");
    await page.getByRole("button",{name:"查找答案"}).click();
    await expect(page.getByText("周四提交 [1]",{exact:true})).toBeVisible();
    expect(calls[0]).toContain("RR71");
    await page.locator("dialog summary").click();
    await expect(page.getByText(/编号 RR71/)).toBeVisible();
    await expect(page.getByRole("link",{name:/打开原文/})).toHaveAttribute("href","/workspace?document="+id);
  } finally {
    mock.close();
    await Promise.all([owner,reader,other].map(u=>u.context.close()));
  }
});
