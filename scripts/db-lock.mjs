import { lstatSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { createConnection } from "node:net";

export function portOpen(host, port) {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ host, port });
    socket.once("connect", () => { socket.destroy(); resolve(true); });
    socket.once("error", error => error.code === "ECONNREFUSED" ? resolve(false) : reject(error));
    socket.setTimeout(2000, () => { socket.destroy(); reject(new Error("端口检查超时")); });
  });
}

export function lockState(file) {
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return "free";
  if (!stat.isFile() || stat.size > 16) return "unknown";
  const pid = readFileSync(file, "utf8").trim();
  if (!/^[1-9]\d{0,9}$/.test(pid) || Number(pid) > 2147483647) return "unknown";
  try { process.kill(Number(pid), 0); return "active"; }
  catch (error) { return error.code === "ESRCH" ? "stale" : "unknown"; }
}

export async function unlockStale(file) {
  if (await portOpen("127.0.0.1", 5433)) throw new Error("5433 端口已有服务，拒绝解锁。");
  const state = lockState(file);
  if (state === "free") return false;
  if (state !== "stale") throw new Error("进程仍在运行或无法确认锁的归属，拒绝解锁。");
  unlinkSync(file);
  return true;
}

export async function acquireLock(file) {
  if (await portOpen("127.0.0.1", 5433)) throw new Error("5433 端口已有服务，请先停止本地数据库。");
  const owner = String(process.pid);
  try { writeFileSync(file, owner, { flag: "wx" }); }
  catch (error) {
    if (error.code !== "EEXIST") throw error;
    throw new Error(lockState(file) === "stale"
      ? "检测到上次退出遗留的数据库锁，请先运行 npm run db:unlock。"
      : "已有数据库锁，请检查数据库或备份进程。");
  }
  process.once("exit", () => {
    try { if (readFileSync(file, "utf8") === owner) unlinkSync(file); }
    catch (error) { if (error.code !== "ENOENT") console.warn("未能释放数据库锁。"); }
  });
}
