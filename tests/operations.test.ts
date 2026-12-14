import { afterEach, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanStandalone, copyTree } from "../scripts/files.mjs";
import { lockState } from "../scripts/db-lock.mjs";

const dirs: string[] = [];
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "redrock-"));
  dirs.push(dir);
  return dir;
}
afterEach(async () => { for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true }); });

it("构建后仅清理 standalone 环境文件，保留源配置和服务入口", () => {
  const root = fixture(), dist = join(root, ".next"), output = join(dist, "standalone");
  mkdirSync(output, { recursive: true });
  writeFileSync(join(root, ".env"), "source");
  for (const name of [".env", ".env.production.local", "server.js"]) writeFileSync(join(output, name), "test");
  cleanStandalone(dist, true);
  expect(existsSync(join(output, ".env"))).toBe(false);
  expect(existsSync(join(output, ".env.production.local"))).toBe(false);
  expect(readFileSync(join(root, ".env"), "utf8")).toBe("source");
  expect(readFileSync(join(output, "server.js"), "utf8")).toBe("test");
});

it("中文路径下递归复制保留二进制内容，拒绝覆盖备份和递归嵌套", () => {
  const root = fixture(), src = join(root, "原始"), dest = join(root, "备份");
  mkdirSync(join(src, "文档"), { recursive: true });
  const bytes = Buffer.from([0, 127, 128, 255]);
  writeFileSync(join(src, "文档", "图片"), bytes);
  copyTree(src, dest, true);
  expect(readFileSync(join(dest, "文档", "图片"))).toEqual(bytes);
  expect(() => copyTree(src, dest, true)).toThrow();
  expect(() => copyTree(src, join(src, "副本"))).toThrow();
});

it("区分缺失、活动和不可识别的数据库锁", () => {
  const file = join(fixture(), "postgres-dev.lock");
  expect(lockState(file)).toBe("free");
  writeFileSync(file, String(process.pid));
  expect(lockState(file)).toBe("active");
  writeFileSync(file, "-1");
  expect(lockState(file)).toBe("unknown");
});
