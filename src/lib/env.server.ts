import "server-only";
import { z } from "zod";
import { emptyToUndefined } from "./env";

/**
 * Runtime guard preventing privileged server configuration from being
 * evaluated or accessed inside browser/client code (defense-in-depth alongside `server-only`).
 */
export function assertServerRuntime(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "Security violation: privileged server environment configuration cannot be accessed in browser/client code."
    );
  }
}

export interface SanitizedDatabaseMetadata {
  valid: true;
  protocol: string;
  host: string;
  port: string;
  database: string;
  sslmode: string | null;
  connectionLimit: number | null;
}

/**
 * Extracts non-secret metadata from a PostgreSQL URI without exposing
 * credentials, usernames, passwords, or raw query tokens.
 */
export function sanitizeDatabaseUrl(rawUrl: string): SanitizedDatabaseMetadata | { valid: false } {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
      return { valid: false };
    }
    const database = parsed.pathname.replace(/^\/+/, "");
    const limitParam = parsed.searchParams.get("connection_limit");
    const parsedLimit = limitParam !== null ? Number(limitParam) : null;

    return {
      valid: true,
      protocol: parsed.protocol.replace(":", ""),
      host: parsed.hostname,
      port: parsed.port || "5432",
      database,
      sslmode: parsed.searchParams.get("sslmode"),
      connectionLimit:
        parsedLimit !== null && Number.isInteger(parsedLimit) && parsedLimit > 0
          ? parsedLimit
          : null,
    };
  } catch {
    return { valid: false };
  }
}

interface PostgresUriValidationOptions {
  validateConnectionLimit?: boolean;
}

const SUPABASE_SESSION_POOLER_SUFFIX = ".pooler.supabase.com";

function isApprovedSessionPoolerHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return (
    normalized.endsWith(SUPABASE_SESSION_POOLER_SUFFIX) &&
    normalized.length > SUPABASE_SESSION_POOLER_SUFFIX.length &&
    !normalized.startsWith(".")
  );
}

function createPostgresUriSchema(variableName: string, options: PostgresUriValidationOptions = {}) {
  return z.string().superRefine((rawValue, ctx) => {
    let parsed: URL;
    try {
      parsed = new URL(rawValue);
    } catch {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${variableName} must be a valid PostgreSQL connection URI`,
      });
      return;
    }

    if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${variableName} must use the postgresql:// or postgres:// protocol`,
      });
      return;
    }

    if (!parsed.hostname || !isApprovedSessionPoolerHost(parsed.hostname)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${variableName} must target an approved Supabase Shared Session Pooler host (*.pooler.supabase.com)`,
      });
      return;
    }

    const databaseName = parsed.pathname.replace(/^\/+/, "");
    if (!databaseName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${variableName} must include a target database name`,
      });
      return;
    }

    if (parsed.port === "") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${variableName} must explicitly specify Shared Session Pooler port 5432`,
      });
      return;
    }

    if (parsed.port === "6543") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${variableName} must target Shared Session Pooler port 5432 (port 6543 Transaction Pooler is disallowed)`,
      });
      return;
    }

    if (parsed.port !== "5432") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${variableName} must target Shared Session Pooler port 5432`,
      });
      return;
    }

    for (const [paramName, paramValue] of parsed.searchParams.entries()) {
      if (paramName.toLowerCase() === "pgbouncer") {
        const normalizedVal = paramValue.trim().toLowerCase();
        if (normalizedVal === "true" || normalizedVal === "1") {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `${variableName} must not set pgbouncer=true/1 when using Shared Session Pooler on port 5432`,
          });
          return;
        }
      }
    }

    if (options.validateConnectionLimit) {
      const connectionLimit = parsed.searchParams.get("connection_limit");
      if (connectionLimit !== null) {
        const isPositiveInteger = /^\d+$/.test(connectionLimit) && Number(connectionLimit) >= 1;
        if (!isPositiveInteger) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `${variableName} connection_limit parameter must be a positive integer`,
          });
        }
      }
    }
  });
}

export const serverEnvSchema = z.object({
  NODE_ENV: z.preprocess(
    emptyToUndefined,
    z.enum(["development", "test", "production"]).default("development")
  ),
  DATABASE_URL: z.preprocess(
    emptyToUndefined,
    createPostgresUriSchema("DATABASE_URL", { validateConnectionLimit: true }).optional()
  ),
  DIRECT_URL: z.preprocess(emptyToUndefined, createPostgresUriSchema("DIRECT_URL").optional()),
  PGBOSS_DATABASE_URL: z.preprocess(
    emptyToUndefined,
    createPostgresUriSchema("PGBOSS_DATABASE_URL").optional()
  ),
  SUPABASE_SERVICE_ROLE_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  GEMINI_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  REVIEWER_PASSCODE: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export interface ServerEnvInput {
  NODE_ENV?: string;
  DATABASE_URL?: string;
  DIRECT_URL?: string;
  PGBOSS_DATABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  GEMINI_API_KEY?: string;
  REVIEWER_PASSCODE?: string;
}

/**
 * Validates and returns privileged server-only environment configuration.
 * Throws immediately if called from browser/client code, and sanitizes
 * validation errors so no credentials or secret values appear in messages.
 */
export function parseServerEnv(input?: ServerEnvInput): ServerEnv {
  assertServerRuntime();

  const source: ServerEnvInput = input ?? {
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL: process.env.DATABASE_URL,
    DIRECT_URL: process.env.DIRECT_URL,
    PGBOSS_DATABASE_URL: process.env.PGBOSS_DATABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    REVIEWER_PASSCODE: process.env.REVIEWER_PASSCODE,
  };

  const result = serverEnvSchema.safeParse(source);
  if (!result.success) {
    const safeSummary = result.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid server environment configuration (${safeSummary})`);
  }

  return result.data;
}

export function getServerEnv(): ServerEnv {
  return parseServerEnv();
}
