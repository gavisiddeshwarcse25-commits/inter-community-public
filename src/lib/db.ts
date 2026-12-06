import "server-only";
import { PrismaClient } from "@prisma/client";
import { assertServerRuntime, getServerEnv } from "./env.server";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export function createPrismaClient(): PrismaClient {
  assertServerRuntime();
  const env = getServerEnv();

  return new PrismaClient({
    ...(env.DATABASE_URL
      ? {
          datasources: {
            db: {
              url: env.DATABASE_URL,
            },
          },
        }
      : {}),
    log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

export const db: PrismaClient = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}

export function isDatabaseConfigured(): boolean {
  assertServerRuntime();
  const env = getServerEnv();
  return Boolean(env.DATABASE_URL);
}
