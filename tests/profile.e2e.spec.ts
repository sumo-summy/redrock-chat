import { expect, test } from "@playwright/test";
import { createUser } from "./support";

test("修改资料后设置和登录账号展示立即更新，头像表单保持可用", async ({ browser }) => {
  const user = await createUser(browser, "profile");
  let resumeProfile = () => {};
  const profileGate = new Promise<void>(resolve => { resumeProfile = resolve; });
  try {
    const page = await user.context.newPage();
    await page.route("**/api/chat/profile", async route => {
      if (route.request().method() === "GET") await profileGate;
      await route.continue();
    });
    await page.goto("/workspace");
    await page.getByRole("button", { name: "设置", exact: true }).click();
    await expect(page.getByLabel("昵称", { exact: true })).toBeDisabled();
    resumeProfile();
    const name = `改名${crypto.randomUUID().slice(0, 6)}`;
    await page.getByLabel("昵称", { exact: true }).fill(name);
    await page.getByRole("button", { name: "保存资料", exact: true }).click();
    await expect(page.getByText("资料已保存。", { exact: true })).toBeVisible();
    await expect(page.locator(".rail-bottom strong")).toHaveText(name);
    expect((await (await user.api.get("/api/chat/profile")).json()).name).toBe(name);
    const session = await (await user.api.get("/api/auth/get-session")).json();
    expect(session.user.name).toBe(name);

    const upload = await user.api.post("/api/chat/avatar", { multipart: { file: {
      name: "avatar.png", mimeType: "image/png",
      buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jGZkAAAAASUVORK5CYII=", "base64"),
    } } });
    expect(upload.status(), await upload.text()).toBe(200);
    const { image } = await upload.json();
    expect((await user.api.get(image)).status()).toBe(200);
    expect((await user.api.post("/api/chat/avatar", { data: { file: "invalid" } })).status()).toBe(415);
    expect((await user.api.post("/api/chat/uploads", { data: "bad multipart", headers: { "Content-Type": "multipart/form-data; boundary=test" } })).status()).toBe(400);
  } finally { resumeProfile(); await user.context.close(); }
});
