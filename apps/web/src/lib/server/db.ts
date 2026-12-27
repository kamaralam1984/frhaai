import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

/** Single Prisma client per server process (reused across hot reloads in dev). */
const g = globalThis as unknown as { __frhaPrisma?: PrismaClient };

export function db(): PrismaClient {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set. Accounts and sync are unavailable.");
  g.__frhaPrisma ??= new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  return g.__frhaPrisma;
}

export const dbConfigured = () => !!process.env.DATABASE_URL;
