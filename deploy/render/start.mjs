// Public demo only. Do not reuse a development database, uploads or model keys.
const origin = new URL(process.env.RENDER_EXTERNAL_URL || "http://127.0.0.1:3264");
const local = origin.hostname === "127.0.0.1";
if (!local && (origin.protocol !== "https:" || !origin.hostname.endsWith(".onrender.com"))) {
  throw Error("Expected a Render HTTPS origin");
}
process.env.DEMO_PORT = local ? origin.port : (process.env.PORT || "10000");
process.env.DEMO_AI = "0";
process.env.DEMO_DB_PORT = "15435";
process.env.PUBLIC_DEMO_ORIGIN = origin.origin;
process.env.PUBLIC_DEMO_HOST = local ? "127.0.0.1" : "0.0.0.0";
process.argv.push("--demo");
await import("../../scripts/e2e-server.mjs");
