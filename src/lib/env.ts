import { z } from "zod";

/**
 * Normalizes blank and whitespace-only environment values to `undefined`
 * so `.default(...)` and `.optional()` behave predictably when env files
 * contain empty placeholders such as `NEXT_PUBLIC_APP_URL=`.
 */
export function emptyToUndefined(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

/**
 * Public client-safe environment schema.
 * Contains ONLY `NEXT_PUBLIC_*` variables safe for browser bundles.
 * Privileged server-only secrets belong exclusively in `src/lib/env.server.ts`.
 */
export const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_ENV: z.preprocess(
    emptyToUndefined,
    z.enum(["development", "staging", "production"]).default("development")
  ),
  NEXT_PUBLIC_APP_URL: z.preprocess(
    emptyToUndefined,
    z.string().url("NEXT_PUBLIC_APP_URL must be a valid URL").default("http://localhost:3000")
  ),
  NEXT_PUBLIC_SUPABASE_URL: z.preprocess(
    emptyToUndefined,
    z.string().url("NEXT_PUBLIC_SUPABASE_URL must be a valid URL").optional()
  ),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

export interface PublicEnvInput {
  NEXT_PUBLIC_APP_ENV?: string;
  NEXT_PUBLIC_APP_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
}

export function parsePublicEnv(input?: PublicEnvInput): PublicEnv {
  const source: PublicEnvInput = input ?? {
    NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };

  return publicEnvSchema.parse(source);
}

export const publicEnv: PublicEnv = parsePublicEnv();
