import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { db } from "./db";

export const auth = betterAuth({
  appName: "一起聊",
  baseURL: process.env.BETTER_AUTH_URL || "http://127.0.0.1:3000",
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: { enabled: true, minPasswordLength: 10, maxPasswordLength: 128 },
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
  trustedOrigins: [process.env.BETTER_AUTH_URL || "http://127.0.0.1:3000"],
  rateLimit: { enabled: true, window: 60, max: 60 },
});
