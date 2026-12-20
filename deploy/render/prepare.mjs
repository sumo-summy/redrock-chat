// Run only on a fresh, disposable Render build checkout.
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
if (process.platform === "linux") {
  execFileSync("npm",["ci","--prefix","deploy/render/pg","--include=optional","--no-audit","--no-fund"],{stdio:"inherit"});
}
function replace(file, before, after) {
  const body = readFileSync(file, "utf8");
  if (body.includes(after)) return;
  if (!body.includes(before)) throw Error("Demo overlay does not match " + file);
  writeFileSync(file, body.replace(before, () => after));
}
mkdirSync("app/api/guest", {recursive: true});
copyFileSync("deploy/render/guest.ts", "app/api/guest/route.ts");
copyFileSync("deploy/render/welcome.tsx", "components/auth-screen.tsx");
writeFileSync("app/api/auth/[...all]/route.ts", `import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";
const handlers = toNextJsHandler(auth);
export const GET = (req:Request) => new URL(req.url).pathname === "/api/auth/get-session" ? handlers.GET(req) : new Response(null,{status:403});
export const POST = (req:Request) => new URL(req.url).pathname === "/api/auth/sign-out" ? handlers.POST(req) : new Response(null,{status:403});
`);
replace("lib/http.ts", "export async function readUploadForm(request: Request, maxBytes: number) {",
  'export async function readUploadForm(request: Request, maxBytes: number) {\n  if (process.env.PUBLIC_DEMO_ORIGIN) throw new HttpError(403,"演示版不开放上传");');
replace("app/api/chat/[...path]/route.ts", "const method = request.method;", `const method = request.method;
  if (resource === "users") return json([]);
  if (method !== "GET" && (resource === "contacts" || action === "members" || (resource === "conversations" && !id))) {
    throw new HttpError(403, "请在独立的示例群中体验聊天");
  }`);

// Use the same single-column breakpoint as workspace.css. Otherwise the empty
// room obscures the conversation list at widths between 721px and 760px.
const sheet = "app/globals.css";
writeFileSync(sheet, readFileSync(sheet, "utf8").replaceAll("@media(max-width:720px)", "@media(max-width:760px)"));
replace("components/chat-app.tsx",
  "if(last&&conversations.some(conversation=>conversation.id===last))setSelected(last);",
  "if(last&&conversations.some(conversation=>conversation.id===last))setSelected(last); else if(mvp && conversations.length===1) setSelected(conversations[0].id);");
replace("components/ai/ai-chat.tsx",
  'AI 服务尚未配置，暂时无法发送。你可以先进入<Link href="/workspace">团队工作区</Link>聊天或编辑文档。',
  '演示版仅提供原文检索。点击「知识库问答」搜索「验收清单」，或回到<Link href="/workspace">团队工作区</Link>。');
