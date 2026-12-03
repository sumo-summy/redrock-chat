import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
const scope = globalThis as unknown as { prisma?: PrismaClient };
export const db = scope.prisma ?? new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:5433/postgres", max: 2 }),
});
if (process.env.NODE_ENV !== "production") scope.prisma = db;
