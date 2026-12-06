import { NextResponse } from "next/server";
import {
  getReviewerSessionFromRequest,
  verifyMutationRequestOrigin,
} from "@/modules/auth/session";
import {
  OperationsServiceError,
  updateReportStatusAndLog,
} from "@/modules/operations/service";
import {
  ReportServiceError,
  getPublicReportByReferenceId,
} from "@/modules/reports/service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ referenceId: string }> }
) {
  const { referenceId } = await context.params;

  try {
    const report = await getPublicReportByReferenceId(referenceId);
    return NextResponse.json(
      { report },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof ReportServiceError) {
      if (error.code === "VALIDATION_ERROR") {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      if (error.code === "NOT_FOUND") {
        return NextResponse.json({ error: error.message }, { status: 404 });
      }

      if (error.code === "DATABASE_UNAVAILABLE") {
        return NextResponse.json(
          {
            error:
              "Database service is currently unavailable. Unable to retrieve report status right now.",
          },
          { status: 503 }
        );
      }

      return NextResponse.json(
        { error: "Unable to retrieve report status at this time." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { error: "An unexpected error occurred while retrieving the report." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ referenceId: string }> }
) {
  if (!verifyMutationRequestOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const session = getReviewerSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Reviewer authentication required." },
      { status: 401 }
    );
  }

  const { referenceId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json({ error: "Request body must be a JSON object." }, { status: 400 });
  }

  try {
    const updatedReport = await updateReportStatusAndLog(referenceId, body);
    return NextResponse.json({ report: updatedReport }, { status: 200 });
  } catch (error) {
    if (error instanceof OperationsServiceError) {
      if (error.code === "VALIDATION_ERROR") {
        return NextResponse.json(
          {
            error: error.message,
            fieldErrors: error.fieldErrors ?? {},
          },
          { status: 400 }
        );
      }

      if (error.code === "INVALID_TRANSITION") {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      if (error.code === "NOT_FOUND") {
        return NextResponse.json({ error: error.message }, { status: 404 });
      }

      if (error.code === "DATABASE_UNAVAILABLE") {
        return NextResponse.json(
          {
            error:
              "Database service is currently unavailable. Status update could not be saved.",
          },
          { status: 503 }
        );
      }

      return NextResponse.json(
        { error: "Unable to update report status at this time." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { error: "An unexpected error occurred while updating the report." },
      { status: 500 }
    );
  }
}
