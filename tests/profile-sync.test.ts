import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ find: vi.fn(), ensure: vi.fn(), configured: vi.fn(), warn: vi.fn() }));
vi.mock("../lib/db", () => ({ db: { user: { findUniqueOrThrow: mocks.find } } }));
vi.mock("../lib/openim-server", () => ({ ensureOpenIMUser: mocks.ensure, openIMConfigured: mocks.configured }));
vi.mock("../lib/logger", () => ({ logger: { warn: mocks.warn } }));
import { syncSavedProfile } from "../lib/profile-sync";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.configured.mockReturnValue(true);
  mocks.find.mockResolvedValue({ id: "self", name: "已保存的新名字", image: "/new.png" });
});
it("从账号库读取最新资料，避免使用会话中的旧资料", async () => {
  await expect(syncSavedProfile("self")).resolves.toBeUndefined();
  expect(mocks.ensure).toHaveBeenCalledWith({ id: "self", name: "已保存的新名字", image: "/new.png" });
});
it("OpenIM 失败明确提示待同步，恢复后重新保存可重试", async () => {
  mocks.ensure.mockRejectedValueOnce(new Error("offline"));
  expect(await syncSavedProfile("self")).toContain("资料已保存");
  await expect(syncSavedProfile("self")).resolves.toBeUndefined();
  expect(mocks.ensure).toHaveBeenCalledTimes(2);
});
it("纯本地配置不调用 OpenIM", async () => {
  mocks.configured.mockReturnValue(false);
  await syncSavedProfile("self");
  expect(mocks.find).not.toHaveBeenCalled();
  expect(mocks.ensure).not.toHaveBeenCalled();
});
