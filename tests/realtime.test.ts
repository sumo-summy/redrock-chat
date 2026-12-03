import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  presence: { upsert: vi.fn(), findMany: vi.fn() },
  realtimeEvent: { findFirst: vi.fn(), findMany: vi.fn(), createMany: vi.fn(), deleteMany: vi.fn() },
  warn: vi.fn(),
}));
vi.mock("../lib/db", () => ({ db: mocks }));
vi.mock("../lib/logger", () => ({ logger: { warn: mocks.warn } }));
import { publishToUsers, realtimeResponse } from "../lib/realtime";

afterEach(() => { vi.useRealTimers(); vi.resetAllMocks(); });

describe("实时连接", () => {
  it("持续心跳超过离线阈值后仍更新 lastSeen，取消连接清理所有计时器", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    mocks.realtimeEvent.findFirst.mockResolvedValue(null);
    mocks.realtimeEvent.findMany.mockResolvedValue([]);
    mocks.presence.findMany.mockResolvedValue([]);
    const response = await realtimeResponse("user", new AbortController().signal);
    const reader = response.body!.getReader();
    await vi.advanceTimersByTimeAsync(30_000);
    const update = mocks.presence.upsert.mock.calls.at(-1)![0].update;
    expect(update.lastSeen.getTime()).toBe(Date.now());
    await reader.cancel();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("已中断请求立即关闭流，不遗留轮询", async () => {
    vi.useFakeTimers();
    mocks.realtimeEvent.findFirst.mockResolvedValue(null);
    mocks.realtimeEvent.findMany.mockResolvedValue([]);
    mocks.presence.findMany.mockResolvedValue([]);
    const abort = new AbortController();
    abort.abort();
    const response = await realtimeResponse("user", abort.signal);
    expect((await response.body!.getReader().read()).done).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("事件发布失败不把已提交的业务请求变为失败，并记录日志", async () => {
    mocks.realtimeEvent.createMany.mockRejectedValue(new Error("unavailable"));
    await expect(publishToUsers(["user"], { type: "message" })).resolves.toBeUndefined();
    expect(mocks.warn).toHaveBeenCalled();
  });
});
