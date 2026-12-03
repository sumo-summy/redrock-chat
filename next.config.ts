import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  ...(process.env.CHAT_ISOLATED_BUILD === "1" ? { distDir: ".next-mvp" } : {}),
  output: "standalone",
  outputFileTracingExcludes: { "/*": ["./data/**/*", "./backups/**/*", "./artifacts/**/*", "./.env*"] },
  serverExternalPackages: ["pino", "yjs", "y-protocols", "lib0"],
  async headers() { return [{ source: "/:path*", headers: [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  ] }]; },
};
export default nextConfig;
