import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ReviewerAuthConfigError,
  buildClearReviewerSessionCookieHeader,
  buildReviewerSessionCookieHeader,
  createReviewerSessionToken,
  getReviewerSessionFromRequest,
  isReviewerAuthConfigured,
  verifyMutationRequestOrigin,
  verifyReviewerPasscode,
} from "@/modules/auth/session";

const reviewerLoginSchema = z
  .object({
    passcode: z
      .string({
        required_error: "Reviewer passcode is required.",
        invalid_type_error: "Reviewer passcode must be a text value.",
      })
      .min(1, "Reviewer passcode is required.")
      .max(200, "Reviewer passcode is too long."),
  })
  .strict();

export async function GET(request: Request) {
  const configured = isReviewerAuthConfigured();
  const session = getReviewerSessionFromRequest(request);

  return NextResponse.json(
    {
      authenticated: Boolean(session),
      configured,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: Request) {
  if (!verifyMutationRequestOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json({ error: "Request body must be a JSON object." }, { status: 400 });
  }

  const parsed = reviewerLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid passcode payload." },
      { status: 400 }
    );
  }

  try {
    const valid = verifyReviewerPasscode(parsed.data.passcode);
    if (!valid) {
      return NextResponse.json({ error: "Invalid reviewer passcode." }, { status: 401 });
    }

    const token = createReviewerSessionToken();
    const response = NextResponse.json({ authenticated: true }, { status: 200 });
    response.headers.set("Set-Cookie", buildReviewerSessionCookieHeader(token));
    return response;
  } catch (error) {
    if (error instanceof ReviewerAuthConfigError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    return NextResponse.json(
      { error: "Unable to verify reviewer credentials at this time." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  if (!verifyMutationRequestOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const response = NextResponse.json({ authenticated: false }, { status: 200 });
  response.headers.set("Set-Cookie", buildClearReviewerSessionCookieHeader());
  return response;
}
