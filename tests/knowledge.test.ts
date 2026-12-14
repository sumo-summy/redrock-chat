import { describe, expect, it } from "vitest";
import { passages, retrieve } from "../lib/knowledge";

describe("群文档关键词检索", () => {
  it("保留跨分块边界的关键词", () => {
    const chunks = passages("a", "指南", "甲".repeat(419) + "发布流程");
    expect(chunks).toHaveLength(2);
    expect(retrieve("发布流程", chunks)[0].text).toContain("发布流程");
  });
  it("匹配全角英文并优先展示标题命中项", () => {
    const body = passages("a", "开发", "Git");
    const title = passages("b", "Git", "提交规范");
    expect(retrieve("ＧＩＴ", [...body, ...title])[0].id).toBe("b");
  });
  it("同一文档最多占两个位置，整体至多三个片段", () => {
    const docs = ["a","b","c"].flatMap(id => passages(id,"验收","验收".repeat(800)));
    expect(retrieve("验收", docs).map(s => s.id)).toEqual(["a","a","b"]);
  });
  it("无意义输入和未命中问题不返回片段", () => {
    const docs = passages("a","项目","登录注册");
    for (const q of ["???", "什么", "请假规定"]) expect(retrieve(q, docs)).toEqual([]);
  });
});
