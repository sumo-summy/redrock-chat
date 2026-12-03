// 首次准备本地配置，不覆盖已有密钥或数据库。
import { existsSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
if (!existsSync(".env")) {
  const template = readFileSync(".env.example", "utf8");
  writeFileSync(".env", template.replace("replace-with-random-secret", randomBytes(48).toString("hex")));
  console.log("已生成 .env，本地认证密钥不会输出到终端。");
}
mkdirSync("public/openim", { recursive: true });
for (const name of ["openIM.wasm", "sql-wasm.wasm", "wasm_exec.js"]) {
  copyFileSync(`node_modules/@openim/wasm-client-sdk/assets/${name}`, `public/openim/${name}`);
}
console.log("OpenIM WASM 静态资源已准备。");
