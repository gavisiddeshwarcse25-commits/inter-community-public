import { NextResponse } from "next/server";
import { createCitizenReport, ReportServiceError } from "@/modules/reports/service";
import { getReviewerSessionFromRequest } from "@/modules/auth/session";
import {
  listReportsForAuthority,
  OperationsServiceError,
} from "@/modules/operations/service";

export async function GET(request: Request) {
  const session = getReviewerSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Reviewer authentication required." },
      { status: 401 }
    );
  }

  const url = new URL(request.url);
  const rawQuery: Record<string, string> = {};
  for (const [key, value] of url.searchParams.entries()) {
    if (key === "status" && value.trim() === "") {
      continue;
    }
    rawQuery[key] = value;
  }

  try {
    const reports = await listReportsForAuthority(rawQuery);
    return NextResponse.json(
      { reports },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof OperationsServiceError) {
      if (error.code === "VALIDATION_ERROR") {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      if (error.code === "DATABASE_UNAVAILABLE") {
        return NextResponse.json(
          { error: "Database service is currently unavailable. Please try again shortly." },
          { status: 503 }
        );
      }
      return NextResponse.json(
        { error: "Unable to load reports at this time." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { error: "An unexpected error occurred while loading reports." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Request body must be a JSON object." },
      { status: 400 }
    );
  }

  try {
    const saved = await createCitizenReport(body);

    return NextResponse.json(
      {
        report: {
          id: saved.id,
          referenceId: saved.referenceId,
          category: saved.category,
          locationText: saved.locationText,
          description: saved.description,
          status: saved.status,
          createdAt: saved.createdAt.toISOString(),
          updatedAt: saved.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ReportServiceError) {
      if (error.code === "VALIDATION_ERROR") {
        return NextResponse.json(
          {
            error: error.message,
            fieldErrors: error.fieldErrors ?? {},
          },
          { status: 400 }
        );
      }

      if (error.code === "DATABASE_UNAVAILABLE") {
        return NextResponse.json(
          {
            error:
              "Database service is currently unavailable. Your report was not saved; please try again shortly.",
          },
          { status: 503 }
        );
      }

      return NextResponse.json(
        {
          error: "Unable to save your report at this time. Please try again.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { error: "An unexpected error occurred while processing your report." },
      { status: 500 }
    );
  }
}
