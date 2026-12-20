// Run only on a fresh, disposable Render build checkout.
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from "node:fs";
function replace(file, before, after) {
  const body = readFileSync(file, "utf8");
  if (body.includes(after)) return;
  if (!body.includes(before)) throw Error("Demo overlay does not match " + file);
  writeFileSync(file, body.replace(before, () => after));
}
const server = "scripts/e2e-server.mjs";
replace(server, 'HOSTNAME: "127.0.0.1",', 'HOSTNAME: process.env.PUBLIC_DEMO_HOST || "127.0.0.1",');
replace(server, 'BETTER_AUTH_URL: `http://127.0.0.1:${port}`', 'BETTER_AUTH_URL: process.env.PUBLIC_DEMO_ORIGIN || `http://127.0.0.1:${port}`');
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
