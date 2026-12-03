import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { db } from "./db";

const scope = globalThis as unknown as { documentPrisma?: PrismaClient };
// Local demos reuse PostgreSQL; a separate URL physically isolates document data in deployment.
export const documentDb = process.env.DOCUMENT_DATABASE_URL
  ? scope.documentPrisma ?? new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DOCUMENT_DATABASE_URL, max: 4 }) })
  : db;
if (process.env.NODE_ENV !== "production") scope.documentPrisma = documentDb;
