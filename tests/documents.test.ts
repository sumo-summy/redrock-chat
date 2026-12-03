import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import { encodeAnchor, resolveAnchor, lineChanges } from "../lib/document-client";
import { documentMessage } from "../lib/document-card";

describe("协作文档 CRDT 与评论锚点", () => {
  it("离线并发插入最终一致，重放更新不重复", () => {
    const a = new Y.Doc(), b = new Y.Doc();
    a.getText("markdown").insert(0, "共同文档"); Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    const av = Y.encodeStateVector(a), bv = Y.encodeStateVector(b);
    a.getText("markdown").insert(2, "甲的离线修改"); b.getText("markdown").insert(2, "乙的在线修改");
    const au = Y.encodeStateAsUpdate(a, bv), bu = Y.encodeStateAsUpdate(b, av);
    Y.applyUpdate(a, bu); Y.applyUpdate(b, au); Y.applyUpdate(a, bu);
    expect(a.getText("markdown").toString()).toBe(b.getText("markdown").toString());
    expect(a.getText("markdown").toString()).toContain("甲的离线修改");
    expect(a.getText("markdown").toString()).toContain("乙的在线修改"); a.destroy(); b.destroy();
  });
  it("评论随前置插入移动，原文删除后位置失效", () => {
    const doc = new Y.Doc(), text = doc.getText("markdown"); text.insert(0, "alpha beta gamma");
    const anchor = encodeAnchor(doc, 6, 10); text.insert(0, "prefix ");
    expect(resolveAnchor(doc, anchor)).toEqual({ from: 13, to: 17 });
    text.delete(13, 4); expect(resolveAnchor(doc, anchor)).toBeNull(); doc.destroy();
  });
  it("拒绝无法解析的评论锚点和伪造卡片", () => {
    const doc = new Y.Doc(); expect(resolveAnchor(doc, { start: "!", end: "!" })).toBeNull(); doc.destroy();
    expect(documentMessage({ contentType: 110, customElem: { data: '{"app":"collab-documents","version":1,"documentId":{}}' } })).toBeNull();
    expect(documentMessage({ contentType: 110, customElem: { data: '{"app":"collab-documents","version":1,"documentId":"doc"}' } })).toEqual({ id: "doc", commentId: undefined, mentions: [] });
  });
  it("对比保留相同前后文并标出改动区间", () => {
    expect(lineChanges("a\nb\nc", "a\nx\ny\nc")).toEqual({ prefix: 1, suffix: 1, removed: ["b"], added: ["x", "y"] });
    expect(lineChanges("a", "a").added).toEqual([]);
  });
});
