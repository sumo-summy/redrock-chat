import { describe, expect, it } from "vitest";
import { loadMessageWindow, messageDateLabel } from "../lib/message-window";
import type { Message } from "../lib/types";

const message = (n: number, text = `message ${n}`) => ({ id: String(n).padStart(4, "0"), createdAt: "2026-01-01T12:00:00Z", text }) as Message;
const history = (count: number) => Array.from({ length: count }, (_, index) => message(index + 1));
const fetcher = (rows: Message[]) => async (before?: string) => {
  const end = before ? rows.findIndex(row => row.id === before) : rows.length;
  return { messages: rows.slice(Math.max(0, end - 50), end), hasMore: end >= 50 };
};

describe("消息窗口同步", () => {
  it("加载历史后刷新仍保留历史，并更新旧页中的撤回或编辑", async () => {
    const rows = history(80);
    const first = await loadMessageWindow(fetcher(rows), []);
    const older = await loadMessageWindow(fetcher(rows), first.messages, true);
    expect(older.messages).toHaveLength(80);
    rows[2] = message(3, "edited");
    const refreshed = await loadMessageWindow(fetcher(rows), older.messages);
    expect(refreshed.messages).toHaveLength(80);
    expect(refreshed.messages[2].text).toBe("edited");
    expect(refreshed.hasMore).toBe(false);
  });

  it("断线期间新增超过一页消息，恢复后没有缺口或重复", async () => {
    const result = await loadMessageWindow(fetcher(history(160)), history(30));
    expect(result.messages.map(row => row.id)).toEqual(history(160).map(row => row.id));
    expect(result.hasMore).toBe(false);
  });

  it("搜索结果中撤回的消息会移除，不残留在合并缓存", async () => {
    const rows = history(80).filter(row => row.id !== "0003");
    const result = await loadMessageWindow(fetcher(rows), history(80));
    expect(result.messages).toHaveLength(79);
    expect(result.messages.some(row => row.id === "0003")).toBe(false);
  });

  it("今天和历史日期分开显示", () => {
    const now = new Date(2026, 9, 2, 12);
    expect(messageDateLabel(new Date(2026, 9, 2, 9).toISOString(), now)).toBe("今天");
    expect(messageDateLabel(new Date(2026, 8, 30, 9).toISOString(), now)).not.toBe("今天");
  });
});
