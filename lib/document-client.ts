import * as Y from "yjs";
import { diffLines } from "diff";
export type Member = { id: string; name: string; image?: string | null; role: number; imOnline?: boolean };
export type DocMeta = { id: string; title: string; groupId: string; groupName?: string; creatorId: string; updatedAt: string; deletedAt?: string | null; online?: number; snippet?: string; editors?: string[] };
export type Comment = { id: string; actorId: string; text: string; quote: string; anchor: { start: string; end: string }; mentions: string[]; parentId?: string | null; resolved: boolean; createdAt: string };
export type Version = { id: string; actorId: string; content: string; reason: string; createdAt: string };
export async function documentRequest<T>(path = "", method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`/api/documents${path}`, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || "文档服务暂不可用"), { status: response.status });
  return data;
}
export function userColor(id: string) {
  let hash = 0; for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return ["#202020", "#383838", "#505050", "#686868", "#747474", "#444444"][Math.abs(hash) % 6];
}
export function encodeAnchor(doc: Y.Doc, from: number, to: number) {
  const text = doc.getText("markdown");
  const encode = (position: number) => btoa(String.fromCharCode(...Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(text, position))));
  return { start: encode(from), end: encode(to) };
}
export function resolveAnchor(doc: Y.Doc, anchor: Comment["anchor"]) {
  try {
    const decode = (value: string) => Y.createAbsolutePositionFromRelativePosition(Y.decodeRelativePosition(Uint8Array.from(atob(value), c => c.charCodeAt(0))), doc);
    const from = decode(anchor.start), to = decode(anchor.end);
    if (!from || !to || from.type !== doc.getText("markdown") || to.type !== from.type || from.index >= to.index) return null;
    return { from: from.index, to: to.index };
  } catch { return null; }
}
export function lineChanges(oldText: string, newText: string) {
  const before = oldText.split("\n"), after = newText.split("\n");
  let prefix = 0, suffix = 0;
  while (prefix < Math.min(before.length, after.length) && before[prefix] === after[prefix]) prefix++;
  while (suffix < Math.min(before.length, after.length) - prefix && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix++;
  const chunks = diffLines(oldText, newText, { timeout: 100 }) || [
    { value: before.slice(prefix, before.length - suffix).join("\n"), removed: true },
    { value: after.slice(prefix, after.length - suffix).join("\n"), added: true },
  ];
  const lines = (value: string) => value.replace(/\n$/, "").split("\n");
  return { removed: chunks.filter(c => c.removed).flatMap(c => lines(c.value)), added: chunks.filter(c => c.added).flatMap(c => lines(c.value)), prefix, suffix };
}
