// @vitest-environment node
import { describe, expect, it } from "vitest";
import { Prisma, type PrismaClient } from "@prisma/client";
import PgBoss from "pg-boss";
import { Pool, type PoolConfig } from "pg";

describe("Static Package & Type Compatibility (Offline — No DB Connection)", () => {
  it("resolves Prisma Client 5.22.0 metadata and types without initializing a connection", () => {
    expect(Prisma.prismaVersion.client).toBe("5.22.0");

    // Compile-time type check only: verifies PrismaClient type resolves
    const placeholderRef: PrismaClient | null = null;
    expect(placeholderRef).toBeNull();
  });

  it("verifies pg-boss 10.1.4 constructor, queue policy, singletonKey, and worker batch types", () => {
    expect(PgBoss.policies).toEqual({
      standard: "standard",
      short: "short",
      singleton: "singleton",
      stately: "stately",
    });
    expect(PgBoss.states.created).toBe("created");
    expect(PgBoss.states.completed).toBe("completed");
    expect(PgBoss.states.failed).toBe("failed");

    const bossOptions: PgBoss.ConstructorOptions = {
      connectionString: "postgresql://user:pass@localhost:5432/postgres",
      schema: "pgboss",
      max: 3,
      ssl: { rejectUnauthorized: true },
    };
    expect(bossOptions.max).toBe(3);
    expect(bossOptions.schema).toBe("pgboss");

    const queueOptions: PgBoss.Queue = {
      name: "ANALYZE_REPORT_JOB",
      policy: "singleton",
      retryLimit: 3,
      retryDelay: 30,
      retryBackoff: true,
    };
    expect(queueOptions.policy).toBe("singleton");

    const sendOptions: PgBoss.SendOptions = {
      singletonKey: "ai-report-rep-123",
      retryLimit: 3,
    };
    expect(sendOptions.singletonKey).toBe("ai-report-rep-123");

    // pg-boss v10 work handlers receive an array of jobs
    const handler: PgBoss.WorkHandler<{ reportId: string }> = async (jobs) => {
      return jobs.map((job) => job.data.reportId);
    };
    expect(typeof handler).toBe("function");
    expect(typeof PgBoss.getConstructionPlans("pgboss")).toBe("string");
  });

  it("verifies pg Pool and PoolConfig TypeScript compatibility without opening sockets", () => {
    const poolConfig: PoolConfig = {
      connectionString: "postgresql://user:pass@localhost:5432/postgres",
      max: 3,
      ssl: { rejectUnauthorized: true },
      connectionTimeoutMillis: 5000,
    };

    expect(typeof Pool).toBe("function");
    expect(poolConfig.max).toBe(3);
  });

  it("verifies server-only package rejects imports outside react-server runtime", async () => {
    await expect(import("server-only")).rejects.toThrow(/Client Component/i);
  });
});
