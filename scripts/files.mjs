import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

export function cleanStandalone(dist, required) {
  const output = join(dist, "standalone");
  if (!required && !existsSync(output)) return;
  for (const dir of [dist, output]) {
    if (!lstatSync(dir).isDirectory()) throw new Error("构建目录异常，已停止处理。");
  }
  for (const name of readdirSync(output)) {
    if (/^\.env(?:\.|$)/i.test(name)) unlinkSync(join(output, name));
  }
  if (required && !existsSync(join(output, "server.js"))) throw new Error("未生成 standalone 入口。");
}

// Avoid fs.cpSync on Windows with Node 24.12 and non-ASCII paths.
export function copyTree(source, target, exclusive = false) {
  const path = relative(resolve(source), resolve(target));
  if (!isAbsolute(path) && !path.startsWith(".." + sep)) {
    throw new Error("目标目录不能在源目录内。");
  }
  if (!lstatSync(source).isDirectory()) throw new Error("源目录无效或是符号链接。");
  function copy(from, to) {
    mkdirSync(to, { recursive: true });
    if (!lstatSync(to).isDirectory()) throw new Error("目标目录不能是符号链接。");
    for (const entry of readdirSync(from, { withFileTypes: true })) {
      const src = join(from, entry.name);
      const dest = join(to, entry.name);
      if (entry.isDirectory()) copy(src, dest);
      else if (entry.isFile()) {
        if (existsSync(dest) && !lstatSync(dest).isFile()) throw new Error("目标文件类型异常。");
        writeFileSync(dest, readFileSync(src), { flag: exclusive ? "wx" : "w" });
      } else throw new Error("不能复制链接或特殊文件。");
    }
  }
  copy(source, target);
}
