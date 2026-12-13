import { expect, test, type Page } from "@playwright/test";
import { createUser } from "./support";

test("原生好友、私聊、群聊与全新浏览器历史同步", async ({ browser }) => {
  test.skip(process.env.OPENIM_NATIVE_TEST !== "1", "需要真实 OpenIM 原生模式");
  test.setTimeout(120_000);
  const a = await createUser(browser, "nativeA");
  const b = await createUser(browser, "nativeB");
  const pages: Page[] = [];
  try {
    for (const user of [a,b]) {
      const page = await user.context.newPage(); pages.push(page);
      await page.goto("/workspace");
      await expect(page.getByText("OpenIM 已连接",{exact:true})).toBeVisible({timeout:30000});
    }
    await pages[0].getByRole('button',{name:'联系人',exact:true}).click();
    await pages[0].getByLabel('搜索用户').fill(b.name);
    await pages[0].getByRole('button',{name:'搜索',exact:true}).click();
    await pages[0].getByRole('button',{name:'添加好友',exact:true}).click();
    await pages[1].getByRole('button',{name:/^联系人/}).click();
    await pages[1].getByRole('button',{name:'接受',exact:true}).click();
    await pages[0].getByRole('button',{name:'发消息',exact:true}).click();
    const direct = `原生私聊${crypto.randomUUID()}`;
    await pages[0].getByLabel('消息内容').fill(direct);
    await pages[0].getByRole('button',{name:'发送',exact:true}).click();
    await pages[1].getByRole('button',{name:'聊天',exact:true}).click();
    await pages[1].locator('.conversation').filter({hasText:a.name}).click();
    await expect(pages[1].getByRole('log').getByText(direct,{exact:true})).toBeVisible();
    // The selected room must not acknowledge messages while Settings is open.
    await expect(pages[0].getByRole('log').getByText('已读',{exact:true})).toBeVisible();
    await pages[1].getByRole('button',{name:'设置',exact:true}).click();
    const unreadText = `设置页面未读${crypto.randomUUID()}`;
    await pages[0].getByLabel('消息内容').fill(unreadText);
    await pages[0].getByRole('button',{name:'发送',exact:true}).click();
    const unreadRow = pages[0].locator('article').filter({hasText:unreadText});
    await expect(unreadRow.getByText('已发送',{exact:true})).toBeVisible();
    await expect(async () => { await expect(unreadRow.getByText('已读',{exact:true})).toBeVisible({timeout:2500}); }).rejects.toThrow();
    await pages[1].getByRole('button',{name:'聊天',exact:true}).click();
    await expect(pages[1].getByRole('log').getByText(unreadText,{exact:true})).toBeVisible();
    await expect(unreadRow.getByText('已读',{exact:true})).toBeVisible();
    const groupName = `原生测试群${crypto.randomUUID().slice(0,8)}`;
    await pages[0].getByRole('button',{name:'创建群聊',exact:true}).click();
    await pages[0].getByLabel('群名称').fill(groupName);
    await pages[0].getByLabel(b.name,{exact:true}).check();
    await pages[0].getByRole('button',{name:'创建',exact:true}).click();
    await expect(pages[0].getByRole('heading',{name:groupName,exact:true})).toBeVisible();
    const groupText=`原生群消息${crypto.randomUUID()}`;
    await pages[0].getByLabel('消息内容').fill(groupText);
    await pages[0].getByRole('button',{name:'发送',exact:true}).click();
    await pages[1].getByRole('button',{name:'群组',exact:true}).click();
    await pages[1].locator('article').filter({hasText:groupName}).getByRole('button',{name:'进入群聊'}).click();
    await expect(pages[1].getByRole('log').getByText(groupText,{exact:true})).toBeVisible();
    await b.context.setOffline(true);
    const offlineText=`离线补收${crypto.randomUUID()}`;
    await pages[0].getByLabel('消息内容').fill(offlineText);
    await pages[0].getByRole('button',{name:'发送',exact:true}).click();
    await b.context.setOffline(false);
    await expect(pages[1].getByRole('log').getByText(offlineText,{exact:true})).toBeVisible({timeout:30000});
    const caption = `附件后保留的文字${crypto.randomUUID()}`;
    await pages[0].getByLabel('消息内容').fill(caption);
    await pages[0].getByLabel('选择附件',{exact:true}).setInputFiles({name:'native-test.txt',mimeType:'text/plain',buffer:Buffer.from('native file test')});
    await pages[0].getByRole('button',{name:'发送',exact:true}).click();
    await expect(pages[1].getByRole('log').getByText('[文件] native-test.txt',{exact:true})).toBeVisible({timeout:30000});
    await pages[0].reload();
    await expect(pages[0].getByText('OpenIM 已连接',{exact:true})).toBeVisible({timeout:30000});
    await pages[0].locator('.conversation').filter({hasText:groupName}).click();
    await expect(pages[0].getByLabel('消息内容')).toHaveValue(caption);
    pages[0].once('dialog',dialog=>dialog.accept());
    await pages[0].locator('article').filter({hasText:offlineText}).getByRole('button',{name:'撤回',exact:true}).click();
    await expect(pages[1].getByRole('log').getByText(offlineText,{exact:true})).toHaveCount(0);
    // Business tables remain empty: OpenIM is the actual source of truth.
    expect(await (await a.api.get('/api/chat/conversations')).json()).toEqual([]);
    expect(await (await a.api.get('/api/chat/contacts')).json()).toEqual([]);
    expect((await a.api.post('/api/chat/contacts',{data:{userId:b.id}})).status()).toBe(409);
    expect((await a.api.post('/api/chat/uploads',{multipart:{file:{name:'old.txt',mimeType:'text/plain',buffer:Buffer.from('blocked')}}})).status()).toBe(409);
    const storage = await b.context.storageState();
    await pages[1].close();
    const fresh = await browser.newContext({storageState:storage});
    try {
      const page = await fresh.newPage(); await page.goto('http://127.0.0.1:'+(process.env.E2E_PORT||3100)+'/workspace');
      await expect(page.getByText('OpenIM 已连接',{exact:true})).toBeVisible({timeout:30000});
      await page.locator('.conversation').filter({hasText:groupName}).click();
      await expect(page.getByRole('log').getByText(groupText,{exact:true})).toBeVisible();
      const reply=`新设备回复${crypto.randomUUID()}`;
      await page.getByLabel('消息内容').fill(reply); await page.getByRole('button',{name:'发送',exact:true}).click();
      await expect(pages[0].getByRole('log').getByText(reply,{exact:true})).toBeVisible();
      await page.getByRole('button',{name:'会话详情',exact:true}).click();
      await page.getByRole('button',{name:'AI 摘要',exact:true}).click();
      await expect(page.getByLabel('会话摘要')).toBeVisible();
      await page.getByRole('button',{name:'关闭摘要',exact:true}).click();
      await page.getByRole('button',{name:'会话详情',exact:true}).click();
      // Updating account details must also update the sender seen by peers.
      const updatedName = `更新昵称${crypto.randomUUID().slice(0,6)}`;
      await pages[0].getByRole('button',{name:'设置',exact:true}).click();
      await pages[0].getByLabel('昵称',{exact:true}).fill(updatedName);
      await pages[0].getByRole('button',{name:'保存资料',exact:true}).click();
      await expect(pages[0].getByText('资料已保存。',{exact:true})).toBeVisible();
      await expect(pages[0].locator('.rail-bottom strong')).toHaveText(updatedName);
      await pages[0].getByRole('button',{name:'聊天',exact:true}).click();
      const profileText = `更新资料后发送${crypto.randomUUID()}`;
      await pages[0].getByLabel('消息内容').fill(profileText);
      await pages[0].getByRole('button',{name:'发送',exact:true}).click();
      await expect(page.locator('article').filter({hasText:profileText}).locator('.native-sender strong')).toHaveText(updatedName);
      await page.screenshot({path:'artifacts/openim-native-desktop.png',fullPage:true});
      await page.setViewportSize({width:390,height:844});
      await expect(page.getByLabel('消息内容')).toBeVisible();
      await page.screenshot({path:'artifacts/openim-native-mobile.png',fullPage:true});
    } finally {await fresh.close();}
  } finally {await a.context.close();await b.context.close();}
});
