import "dotenv/config";
import { createServer, type IncomingMessage } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import * as Y from "yjs";
import * as sync from "y-protocols/sync";
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from "y-protocols/awareness";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import { documentDb as db } from "../lib/document-db";
import { requireUser } from "../lib/http";
import { documentAccess } from "../lib/document-access";
import { loadDocument, documentSnapshot } from "../lib/document-content";
import { logger } from "../lib/logger";
import { userColor } from "../lib/document-client";

type Peer = { user: { id: string; name: string; image?: string | null }; request: Request; clients: Set<number>; presenceId: string };
type Room = { doc: Y.Doc; awareness: Awareness; peers: Map<WebSocket, Peer>; queue: Promise<void>; last: bigint; timer: ReturnType<typeof setInterval>; snapshots: ReturnType<typeof setInterval> };
const rooms = new Map<string, Promise<Room>>();
const origin = process.env.BETTER_AUTH_URL || "http://127.0.0.1:3000";
const server = createServer((_req, res) => { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ service: "document-collaboration", rooms: rooms.size })); });
const wss = new WebSocketServer({ noServer: true, maxPayload: 2 * 1024 * 1024 });

function send(ws: WebSocket, bytes: Uint8Array) { if (ws.readyState === WebSocket.OPEN) ws.send(bytes); }
function broadcast(room: Room, bytes: Uint8Array) { for (const ws of room.peers.keys()) send(ws, bytes); }
function updateMessage(update: Uint8Array) { const out = encoding.createEncoder(); encoding.writeVarUint(out, 0); sync.writeUpdate(out, update); return encoding.toUint8Array(out); }
function awarenessMessage(room: Room, ids: number[]) { const out = encoding.createEncoder(); encoding.writeVarUint(out, 1); encoding.writeVarUint8Array(out, encodeAwarenessUpdate(room.awareness, ids)); return encoding.toUint8Array(out); }
function enqueue(room: Room, work: () => Promise<void>, ws?: WebSocket) {
  room.queue = room.queue.then(work).catch(error => { logger.warn({ err: error }, "document_channel_failure"); ws?.close(1008, "权限失效或文档服务不可用"); });
}
async function pull(id: string, room: Room) {
  const updates = await db.documentUpdate.findMany({ where: { documentId: id, id: { gt: room.last } }, orderBy: { id: "asc" } });
  for (const update of updates) { Y.applyUpdate(room.doc, update.data); room.last = update.id; broadcast(room, updateMessage(update.data)); }
}
async function roomFor(id: string) {
  let promise = rooms.get(id);
  if (!promise) {
    promise = (async () => {
      // Load from zero then pull once; updates committed during hydration cannot be skipped.
      const doc = await loadDocument(id);
      const awareness = new Awareness(doc); awareness.setLocalState(null);
      const room = { doc, awareness, peers: new Map(), queue: Promise.resolve(), last: 0n } as Room;
      await pull(id, room);
      awareness.on("update", ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }) => broadcast(room, awarenessMessage(room, [...added, ...updated, ...removed])));
      room.timer = setInterval(() => enqueue(room, async () => {
        await pull(id, room);
        for (const [ws, peer] of room.peers) {
          try {
            await requireUser(peer.request); await documentAccess(peer.user.id, id);
            await db.documentPresence.updateMany({ where: { id: peer.presenceId }, data: { lastSeen: new Date() } });
            ws.ping();
          } catch { ws.close(1008, "文档已删除或权限失效"); }
        }
      }), 2000);
      room.snapshots = setInterval(() => enqueue(room, async () => { const peer = room.peers.values().next().value; if (peer) await documentSnapshot(id, peer.user.id, "automatic"); }), 10 * 60 * 1000);
      return room;
    })();
    rooms.set(id, promise);
    promise.catch(() => rooms.delete(id));
  }
  return promise;
}

function requestFor(req: IncomingMessage) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) if (value) headers.set(key, Array.isArray(value) ? value.join(",") : value);
  return new Request(`${origin}/api/documents`, { headers });
}
server.on("upgrade", async (req, socket, head) => {
  const reject = () => { socket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n"); socket.destroy(); };
  try {
    if (req.headers.origin !== origin) return reject();
    const id = decodeURIComponent(new URL(req.url || "", origin).pathname.slice(1));
    if (!id || id.includes("/")) return reject();
    const request = requestFor(req);
    const user = await requireUser(request);
    await documentAccess(user.id, id);
    const room = await roomFor(id);
    if (room.peers.size >= 50) return reject();
    wss.handleUpgrade(req, socket, head, ws => {
      const peer: Peer = { user, request, clients: new Set(), presenceId: crypto.randomUUID() };
      room.peers.set(ws, peer);
      ws.on("error", error => logger.warn({ err: error }, "document_socket_error"));
      enqueue(room, async () => { await db.documentPresence.create({ data: { id: peer.presenceId, documentId: id, userId: user.id } }); }, ws);
      const out = encoding.createEncoder(); encoding.writeVarUint(out, 0); sync.writeSyncStep1(out, room.doc); send(ws, encoding.toUint8Array(out));
      send(ws, awarenessMessage(room, [...room.awareness.getStates().keys()]));
      ws.on("message", raw => enqueue(room, async () => {
        if (ws.readyState !== WebSocket.OPEN) return;
        await requireUser(request); await documentAccess(user.id, id);
        const input = decoding.createDecoder(new Uint8Array(raw as Buffer));
        const type = decoding.readVarUint(input);
        if (type === 0) {
          const subtype = decoding.readVarUint(input);
          if (subtype === sync.messageYjsSyncStep1) {
            await pull(id, room);
            const out = encoding.createEncoder(); encoding.writeVarUint(out, 0); sync.writeSyncStep2(out, room.doc, decoding.readVarUint8Array(input)); send(ws, encoding.toUint8Array(out));
          } else if (subtype === sync.messageYjsSyncStep2 || subtype === sync.messageYjsUpdate) {
            const update = decoding.readVarUint8Array(input);
            const candidate = new Y.Doc();
            try {
              Y.applyUpdate(candidate, Y.encodeStateAsUpdate(room.doc)); Y.applyUpdate(candidate, update);
              if (candidate.getText("markdown").length > 1000000) throw new Error("文档超过 100 万字符");
              await db.$transaction([
                db.documentUpdate.create({ data: { documentId: id, actorId: user.id, data: new Uint8Array(update) } }),
                db.collabDocument.update({ where: { id }, data: { updatedAt: new Date() } }),
              ]);
              await pull(id, room);
            } finally { candidate.destroy(); }
          }
        } else if (type === 1) {
          // Never trust client-supplied identity or permit one peer to modify another's cursor.
          const payload = decoding.createDecoder(decoding.readVarUint8Array(input));
          const count = decoding.readVarUint(payload);
          if (count > 50) throw new Error("不合法的在线状态");
          const entries: { clientId: number; clock: number; state: unknown }[] = [];
          for (let i = 0; i < count; i++) {
            const clientId = decoding.readVarUint(payload), clock = decoding.readVarUint(payload);
            const state = JSON.parse(decoding.readVarString(payload));
            // The standard provider echoes remote awareness changes. Ignore those entries.
            if ([...room.peers].some(([other, p]) => other !== ws && p.clients.has(clientId))) continue;
            if (!peer.clients.has(clientId) && peer.clients.size) continue;
            peer.clients.add(clientId);
            const color = userColor(user.id);
            const safe = state === null ? null : { cursor: state.cursor, user: { name: user.name, id: user.id, image: user.image, color, colorLight: `${color}33` } };
            entries.push({ clientId, clock, state: safe });
          }
          const sanitized = encoding.createEncoder(); encoding.writeVarUint(sanitized, entries.length);
          for (const entry of entries) { encoding.writeVarUint(sanitized, entry.clientId); encoding.writeVarUint(sanitized, entry.clock); encoding.writeVarString(sanitized, JSON.stringify(entry.state)); }
          applyAwarenessUpdate(room.awareness, encoding.toUint8Array(sanitized), ws);
        } else if (type === 3) send(ws, awarenessMessage(room, [...room.awareness.getStates().keys()]));
      }, ws));
      ws.on("close", () => enqueue(room, async () => {
        room.peers.delete(ws); removeAwarenessStates(room.awareness, [...peer.clients], ws);
        await db.documentPresence.deleteMany({ where: { id: peer.presenceId } });
        if (!room.peers.size) {
          await documentSnapshot(id, user.id, "last-disconnect");
          if (!room.peers.size) { clearInterval(room.timer); clearInterval(room.snapshots); room.awareness.destroy(); room.doc.destroy(); rooms.delete(id); }
        }
      }));
    });
  } catch (error) { logger.warn({ err: error }, "document_upgrade_rejected"); reject(); }
});
server.listen(Number(process.env.DOCUMENT_PORT || 1234), process.env.DOCUMENT_HOST || "127.0.0.1", () => logger.info("Document WebSocket service listening"));
async function shutdown() {
  setTimeout(() => process.exit(0), 3000).unref();
  server.close();
  for (const promise of rooms.values()) {
    const room = await promise;
    for (const ws of room.peers.keys()) ws.close(1001, "服务重启");
    await room.queue;
    clearInterval(room.timer); clearInterval(room.snapshots);
  }
  await db.$disconnect(); process.exit(0);
}
process.once("SIGTERM", () => void shutdown()); process.once("SIGINT", () => void shutdown());
if ((process.env.E2E_RUN_ID || process.env.DOCUMENT_MANAGED === "1") && !process.stdin.isTTY) {
  process.stdin.resume();
  process.stdin.once("end", () => void shutdown());
}
