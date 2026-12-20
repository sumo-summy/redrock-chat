// The public deployment has a disposable, loopback-only PostgreSQL instance.
// Nothing is imported from a developer's local configuration or database.
import { mkdtempSync, readFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { copyTree } from "../../scripts/files.mjs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import pg from "pg";

const origin = new URL(process.env.RENDER_EXTERNAL_URL || "http://127.0.0.1:3264");
const local = origin.hostname === "127.0.0.1";
if (!local && (origin.protocol !== "https:" || !origin.hostname.endsWith(".onrender.com"))) {
  throw Error("Expected a Render HTTPS origin");
}
const getModule = createRequire(new URL("./pg/package.json", import.meta.url));
const {default: EmbeddedPostgres} = await import(pathToFileURL(getModule.resolve("embedded-postgres")).href);
const tmp = mkdtempSync(join(tmpdir(), "redrockchat-"));
const password = randomBytes(32).toString("hex");
const postgres = new EmbeddedPostgres({
  databaseDir: join(tmp,"pgdata"), user:"postgres", password, port:15435,
  persistent:true, authMethod:"scram-sha-256",
  initdbFlags:["--encoding=UTF8", "--locale=C", "--no-sync"],
  postgresFlags:["-c","listen_addresses=127.0.0.1","-c","shared_buffers=8MB","-c","max_connections=18","-c","work_mem=1MB","-c","jit=off", "-c","unix_socket_directories="],
  onLog:msg=>{ if (/FATAL|ERROR/.test(msg)) console.error(msg); },onError:console.error
});
await postgres.initialise();
await postgres.start();
const connectionString = "postgresql://postgres:"+password+"@127.0.0.1:15435/postgres";
const client = new pg.Client({connectionString});
await client.connect();
try {
  for(const dir of readdirSync("prisma/migrations").sort()) {
    const file = resolve("prisma/migrations",dir,"migration.sql");
    if (existsSync(file)) await client.query(readFileSync(file,"utf8"));
  }
} finally { await client.end(); }
const root = resolve(".next-mvp/standalone");
copyTree(resolve(".next-mvp/static"),join(root,".next-mvp/static"));
Object.assign(process.env,{
  HOSTNAME: local ? "127.0.0.1" : "0.0.0.0",
  NODE_ENV:"production", PORT:local ? origin.port : process.env.PORT || "10000",
  BETTER_AUTH_URL:origin.origin, PUBLIC_DEMO_ORIGIN:origin.origin,
  BETTER_AUTH_SECRET:randomBytes(48).toString("hex"), DATABASE_URL:connectionString,
  CHAT_UPLOAD_DIR:join(tmp,"uploads"), CHAT_WORKSPACE:"mvp", CHAT_TRANSPORT:"legacy",
  AI_API_URL:"",AI_API_KEY:"",AI_MODEL:"",AI_CHAT_API_URL:"",AI_CHAT_API_KEY:"",AI_CHAT_MODEL:"",
  OPENIM_API_URL:"",OPENIM_WS_URL:"",OPENIM_ADMIN_ID:"",OPENIM_SECRET:"",
  DOCUMENT_DATABASE_URL:"",SENTRY_DSN:"",NEXT_PUBLIC_SENTRY_DSN:""
});
for (const signal of ["SIGINT","SIGTERM"]) process.once(signal,async()=>{
  setTimeout(()=>process.exit(0),5000).unref();
  await postgres.stop();
  process.exit(0);
});
await import(pathToFileURL(join(root,"server.js")).href);
