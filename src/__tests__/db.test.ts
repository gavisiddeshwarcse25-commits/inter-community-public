import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("Database Client Foundation (Offline — No Live DB Connection)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
    delete (globalThis as { prisma?: unknown }).prisma;
  });

  it("blocks database client initialization in browser/client environments", async () => {
    // Vitest runs under jsdom where window is defined by default
    await expect(import("@/lib/db")).rejects.toThrow(/browser\/client code/i);
  });

  it("reuses a single PrismaClient instance via globalThis in non-production", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv(
      "DATABASE_URL",
      "postgresql://user:pass@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?connection_limit=5&sslmode=require"
    );

    const firstImport = await import("@/lib/db");
    const firstClient = firstImport.db;
    expect(firstImport.isDatabaseConfigured()).toBe(true);

    vi.resetModules();
    const secondImport = await import("@/lib/db");
    expect(secondImport.db).toBe(firstClient);
  });

  it("validates DATABASE_URL via env.server.ts without leaking credentials in errors", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubEnv("NODE_ENV", "development");
    const secret = "super-secret-db-pass-123";
    vi.stubEnv(
      "DATABASE_URL",
      `postgresql://dbuser:${secret}@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`
    );

    let message = "";
    try {
      await import("@/lib/db");
    } catch (err) {
      message = err instanceof Error ? err.message : String(err);
    }

    expect(message).toMatch(/port 5432/i);
    expect(message).not.toContain(secret);
    expect(message).not.toContain("dbuser");
  });

  it("reports isDatabaseConfigured() as false when DATABASE_URL is unset", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("DATABASE_URL", "");

    const { isDatabaseConfigured } = await import("@/lib/db");
    expect(isDatabaseConfigured()).toBe(false);
  });
});
