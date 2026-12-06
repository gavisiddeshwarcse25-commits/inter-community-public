import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { assertServerRuntime, getServerEnv } from "@/lib/env.server";

export const REVIEWER_SESSION_COOKIE_NAME = "civictrack_reviewer_session";
const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 hours

const globalForAuth = globalThis as unknown as {
  civictrackReviewerSessionSecret: string | undefined;
};

export interface ReviewerSessionPayload {
  role: "REVIEWER";
  iat: number;
  exp: number;
}

export class ReviewerAuthConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReviewerAuthConfigError";
  }
}

function getSessionSigningSecret(): string {
  assertServerRuntime();
  const configured = process.env.REVIEWER_SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (!globalForAuth.civictrackReviewerSessionSecret) {
    globalForAuth.civictrackReviewerSessionSecret = randomBytes(32).toString("hex");
  }
  return globalForAuth.civictrackReviewerSessionSecret;
}

export function isReviewerAuthConfigured(): boolean {
  assertServerRuntime();
  const env = getServerEnv();
  return Boolean(env.REVIEWER_PASSCODE);
}

function sha256Digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

export function verifyReviewerPasscode(providedPasscode: string): boolean {
  assertServerRuntime();
  const env = getServerEnv();
  if (!env.REVIEWER_PASSCODE) {
    throw new ReviewerAuthConfigError(
      "Reviewer authentication is not configured. Set REVIEWER_PASSCODE in the server environment (.env.local)."
    );
  }

  const providedHash = sha256Digest(providedPasscode);
  const expectedHash = sha256Digest(env.REVIEWER_PASSCODE);
  return timingSafeEqual(providedHash, expectedHash);
}

function signPayload(encodedPayload: string): string {
  const secret = getSessionSigningSecret();
  return createHmac("sha256", secret).update(encodedPayload).digest("base64url");
}

export function createReviewerSessionToken(nowMs: number = Date.now()): string {
  assertServerRuntime();
  const iat = Math.floor(nowMs / 1000);
  const payload: ReviewerSessionPayload = {
    role: "REVIEWER",
    iat,
    exp: iat + SESSION_TTL_SECONDS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = signPayload(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

export function verifyReviewerSessionToken(
  token: string | undefined | null,
  nowMs: number = Date.now()
): ReviewerSessionPayload | null {
  assertServerRuntime();
  if (!token || !isReviewerAuthConfigured()) {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) {
    return null;
  }

  const expectedSignature = signPayload(encodedPayload);
  const providedBuf = Buffer.from(providedSignature, "utf8");
  const expectedBuf = Buffer.from(expectedSignature, "utf8");

  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as Partial<ReviewerSessionPayload>;
    const nowSeconds = Math.floor(nowMs / 1000);
    if (
      decoded.role !== "REVIEWER" ||
      typeof decoded.exp !== "number" ||
      decoded.exp <= nowSeconds
    ) {
      return null;
    }
    return decoded as ReviewerSessionPayload;
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader: string | null): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }
  const cookies: Record<string, string> = {};
  for (const part of cookieHeader.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawValue = part.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch {
      cookies[key] = rawValue;
    }
  }
  return cookies;
}

export function getReviewerSessionFromRequest(request: Request): ReviewerSessionPayload | null {
  const cookies = parseCookieHeader(request.headers.get("cookie"));
  const token = cookies[REVIEWER_SESSION_COOKIE_NAME];
  return verifyReviewerSessionToken(token);
}

export function buildReviewerSessionCookieHeader(token: string): string {
  return `${REVIEWER_SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export function buildClearReviewerSessionCookieHeader(): string {
  return `${REVIEWER_SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export function verifyMutationRequestOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const expectedHost = (
        request.headers.get("x-forwarded-host") ??
        request.headers.get("host") ??
        ""
      ).toLowerCase();
      return Boolean(expectedHost) && originHost === expectedHost;
    } catch {
      return false;
    }
  }

  return true;
}
