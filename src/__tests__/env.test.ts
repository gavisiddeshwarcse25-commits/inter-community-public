import { afterEach, describe, expect, it, vi } from "vitest";
import { publicEnvSchema, parsePublicEnv } from "@/lib/env";

// Allow testing env.server.ts logic inside Vitest (which runs without --conditions=react-server).
// Next.js production builds and client bundling enforce the real `server-only` package boundary.
vi.mock("server-only", () => ({}));

import {
  assertServerRuntime,
  getServerEnv,
  parseServerEnv,
  sanitizeDatabaseUrl,
} from "@/lib/env.server";

describe("Environment Configuration — Public Client Config", () => {
  it("parses valid public configuration values", () => {
    const parsed = parsePublicEnv({
      NEXT_PUBLIC_APP_ENV: "staging",
      NEXT_PUBLIC_APP_URL: "https://civictrack.example.org",
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "public-anon-key-placeholder",
    });

    expect(parsed).toEqual({
      NEXT_PUBLIC_APP_ENV: "staging",
      NEXT_PUBLIC_APP_URL: "https://civictrack.example.org",
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "public-anon-key-placeholder",
    });
  });

  it("applies defaults and allows missing optional public values", () => {
    const parsed = parsePublicEnv({});

    expect(parsed.NEXT_PUBLIC_APP_ENV).toBe("development");
    expect(parsed.NEXT_PUBLIC_APP_URL).toBe("http://localhost:3000");
    expect(parsed.NEXT_PUBLIC_SUPABASE_URL).toBeUndefined();
    expect(parsed.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBeUndefined();
  });

  it("treats blank and whitespace-only public values as undefined", () => {
    const parsed = parsePublicEnv({
      NEXT_PUBLIC_APP_ENV: "   ",
      NEXT_PUBLIC_APP_URL: "",
      NEXT_PUBLIC_SUPABASE_URL: "  \t  ",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
    });

    expect(parsed.NEXT_PUBLIC_APP_ENV).toBe("development");
    expect(parsed.NEXT_PUBLIC_APP_URL).toBe("http://localhost:3000");
    expect(parsed.NEXT_PUBLIC_SUPABASE_URL).toBeUndefined();
    expect(parsed.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBeUndefined();
  });

  it("never exposes privileged server keys in publicEnvSchema", () => {
    const publicKeys = Object.keys(publicEnvSchema.shape);
    expect(publicKeys).toEqual([
      "NEXT_PUBLIC_APP_ENV",
      "NEXT_PUBLIC_APP_URL",
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    ]);
    expect(publicKeys).not.toContain("DATABASE_URL");
    expect(publicKeys).not.toContain("DIRECT_URL");
    expect(publicKeys).not.toContain("PGBOSS_DATABASE_URL");
    expect(publicKeys).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(publicKeys).not.toContain("GEMINI_API_KEY");
  });
});

describe("Environment Configuration — Privileged Server Config", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("blocks access to server configuration when running in a browser environment", () => {
    // Vitest runs under jsdom by default where window is defined
    expect(() => assertServerRuntime()).toThrow(/browser\/client code/i);
    expect(() => parseServerEnv({})).toThrow(/browser\/client code/i);
    expect(() => getServerEnv()).toThrow(/browser\/client code/i);
  });

  it("parses valid Shared Session Pooler (*.pooler.supabase.com:5432) URLs", () => {
    vi.stubGlobal("window", undefined);

    const parsed = parseServerEnv({
      NODE_ENV: "production",
      DATABASE_URL:
        "postgresql://user:pass@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?connection_limit=5&sslmode=require",
      DIRECT_URL:
        "postgresql://user:pass@AWS-0-US-EAST-1.POOLER.SUPABASE.COM:5432/postgres?sslmode=require",
      PGBOSS_DATABASE_URL:
        "postgres://user:pass@aws-0-eu-west-1.pooler.supabase.com:5432/postgres?sslmode=require",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-placeholder",
      GEMINI_API_KEY: "gemini-key-placeholder",
    });

    expect(parsed.NODE_ENV).toBe("production");
    expect(parsed.DATABASE_URL).toContain(":5432/");
    expect(parsed.DIRECT_URL).toContain(":5432/");
    expect(parsed.PGBOSS_DATABASE_URL).toContain(":5432/");
    expect(parsed.SUPABASE_SERVICE_ROLE_KEY).toBe("service-role-placeholder");
    expect(parsed.GEMINI_API_KEY).toBe("gemini-key-placeholder");
  });

  it("treats missing, blank, and whitespace-only server values as undefined", () => {
    vi.stubGlobal("window", undefined);

    const parsed = parseServerEnv({
      NODE_ENV: "  ",
      DATABASE_URL: "",
      DIRECT_URL: "   ",
      PGBOSS_DATABASE_URL: "\t",
      SUPABASE_SERVICE_ROLE_KEY: "",
      GEMINI_API_KEY: "   ",
    });

    expect(parsed.NODE_ENV).toBe("development");
    expect(parsed.DATABASE_URL).toBeUndefined();
    expect(parsed.DIRECT_URL).toBeUndefined();
    expect(parsed.PGBOSS_DATABASE_URL).toBeUndefined();
    expect(parsed.SUPABASE_SERVICE_ROLE_KEY).toBeUndefined();
    expect(parsed.GEMINI_API_KEY).toBeUndefined();
  });

  it("rejects missing port, wrong port, and wrong hostname", () => {
    vi.stubGlobal("window", undefined);

    // Missing port
    expect(() =>
      parseServerEnv({
        DATABASE_URL:
          "postgresql://user:secret@aws-0-region.pooler.supabase.com/postgres?connection_limit=5",
      })
    ).toThrow(/explicitly specify.*5432/i);

    // Wrong port: 6543 Transaction Pooler
    expect(() =>
      parseServerEnv({
        PGBOSS_DATABASE_URL:
          "postgresql://user:secret@aws-0-region.pooler.supabase.com:6543/postgres",
      })
    ).toThrow(/port 5432/i);

    // Wrong port: arbitrary non-5432 port
    expect(() =>
      parseServerEnv({
        DIRECT_URL: "postgresql://user:secret@aws-0-region.pooler.supabase.com:5433/postgres",
      })
    ).toThrow(/port 5432/i);

    // Wrong hostname: direct db host
    expect(() =>
      parseServerEnv({
        DATABASE_URL: "postgresql://user:secret@db.abcdefghijklmnop.supabase.co:5432/postgres",
      })
    ).toThrow(/\.pooler\.supabase\.com/i);

    // Wrong hostname: localhost
    expect(() =>
      parseServerEnv({
        DIRECT_URL: "postgresql://user:secret@localhost:5432/postgres",
      })
    ).toThrow(/\.pooler\.supabase\.com/i);

    // Wrong hostname: lookalike domain missing dot boundary
    expect(() =>
      parseServerEnv({
        PGBOSS_DATABASE_URL: "postgresql://user:secret@evilpooler.supabase.com:5432/postgres",
      })
    ).toThrow(/\.pooler\.supabase\.com/i);
  });

  it("rejects pgbouncer=true, pgbouncer=1, and uppercase parameter/value variants", () => {
    vi.stubGlobal("window", undefined);

    const disallowedVariants = [
      "pgbouncer=true",
      "pgbouncer=TRUE",
      "pgbouncer=1",
      "PGBOUNCER=true",
      "PGBOUNCER=TRUE",
      "PGBOUNCER=1",
      "PgBouncer=True",
    ];

    for (const query of disallowedVariants) {
      expect(() =>
        parseServerEnv({
          DATABASE_URL: `postgresql://user:secret@aws-0-region.pooler.supabase.com:5432/postgres?${query}`,
        })
      ).toThrow(/pgbouncer/i);
    }

    expect(() =>
      parseServerEnv({
        DATABASE_URL:
          "postgresql://user:secret@aws-0-region.pooler.supabase.com:5432/postgres?connection_limit=0",
      })
    ).toThrow(/connection_limit/i);
  });

  it("never exposes raw credentials in validation errors or sanitized URL metadata", () => {
    vi.stubGlobal("window", undefined);

    const secretPassword = "super-secret-db-password-999";
    let capturedError = "";

    try {
      parseServerEnv({
        PGBOSS_DATABASE_URL: `postgresql://admin_user:${secretPassword}@db.example.com:6543/postgres`,
      });
    } catch (error) {
      capturedError = error instanceof Error ? error.message : String(error);
    }

    expect(capturedError).not.toBe("");
    expect(capturedError).not.toContain(secretPassword);
    expect(capturedError).not.toContain("admin_user");

    const sanitized = sanitizeDatabaseUrl(
      `postgresql://admin_user:${secretPassword}@aws-0-region.pooler.supabase.com:5432/postgres?connection_limit=5&sslmode=require`
    );

    expect(sanitized).toEqual({
      valid: true,
      protocol: "postgresql",
      host: "aws-0-region.pooler.supabase.com",
      port: "5432",
      database: "postgres",
      sslmode: "require",
      connectionLimit: 5,
    });
    expect(JSON.stringify(sanitized)).not.toContain(secretPassword);
    expect(JSON.stringify(sanitized)).not.toContain("admin_user");
  });
});
