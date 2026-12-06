import "server-only";
import { Prisma, type ActivityLog, type Report } from "@prisma/client";
import { db, isDatabaseConfigured } from "@/lib/db";
import {
  ALLOWED_STATUS_TRANSITIONS,
  listReportsQuerySchema,
  referenceIdParamSchema,
  updateReportStatusSchema,
  type AuthorityReportStatus,
  type UpdateReportStatusInput,
} from "./schema";

export type OperationsServiceErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "INVALID_TRANSITION"
  | "DATABASE_UNAVAILABLE"
  | "INTERNAL_ERROR";

export class OperationsServiceError extends Error {
  public readonly code: OperationsServiceErrorCode;
  public readonly fieldErrors?: Partial<Record<keyof UpdateReportStatusInput, string>>;

  constructor(
    code: OperationsServiceErrorCode,
    message: string,
    fieldErrors?: Partial<Record<keyof UpdateReportStatusInput, string>>
  ) {
    super(message);
    this.name = "OperationsServiceError";
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export interface AuthorityTimelineEntry {
  id: string;
  previousStatus: AuthorityReportStatus | null;
  newStatus: AuthorityReportStatus;
  note: string | null;
  createdAt: string;
}

export interface AuthorityReportRecord {
  id: string;
  referenceId: string;
  description: string;
  category: string;
  locationText: string;
  status: AuthorityReportStatus;
  createdAt: string;
  updatedAt: string;
  timeline: AuthorityTimelineEntry[];
}

type ReportWithLogs = Report & {
  activityLogs: ActivityLog[];
};

function serializeReportWithLogs(record: ReportWithLogs): AuthorityReportRecord {
  return {
    id: record.id,
    referenceId: record.referenceId,
    description: record.description,
    category: record.category,
    locationText: record.locationText,
    status: record.status,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    timeline: record.activityLogs.map((log) => ({
      id: log.id,
      previousStatus: log.previousStatus,
      newStatus: log.newStatus,
      note: log.note,
      createdAt: log.createdAt.toISOString(),
    })),
  };
}

function isDatabaseConnectivityError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientInitializationError) {
    return true;
  }
  if (error instanceof Prisma.PrismaClientRustPanicError) {
    return true;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code.startsWith("P10") || error.code === "P2024";
  }
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return (
      msg.includes("can't reach database server") ||
      msg.includes("connection") ||
      msg.includes("econnrefused") ||
      msg.includes("etimedout") ||
      msg.includes("enotfound")
    );
  }
  return false;
}

export async function listReportsForAuthority(
  rawQuery: unknown = {}
): Promise<AuthorityReportRecord[]> {
  const parsed = listReportsQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    throw new OperationsServiceError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid query parameters."
    );
  }

  if (!isDatabaseConfigured()) {
    throw new OperationsServiceError(
      "DATABASE_UNAVAILABLE",
      "Database service is not configured or unavailable."
    );
  }

  try {
    const records = await db.report.findMany({
      where: parsed.data.status ? { status: parsed.data.status } : undefined,
      orderBy: { createdAt: "desc" },
      include: {
        activityLogs: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    return records.map(serializeReportWithLogs);
  } catch (error) {
    if (error instanceof OperationsServiceError) {
      throw error;
    }
    if (isDatabaseConnectivityError(error)) {
      throw new OperationsServiceError(
        "DATABASE_UNAVAILABLE",
        "Database service is temporarily unavailable."
      );
    }
    throw new OperationsServiceError(
      "INTERNAL_ERROR",
      "Unable to retrieve reports at this time."
    );
  }
}

export async function updateReportStatusAndLog(
  rawReferenceId: string,
  rawInput: unknown
): Promise<AuthorityReportRecord> {
  const parsedRef = referenceIdParamSchema.safeParse(rawReferenceId);
  if (!parsedRef.success) {
    throw new OperationsServiceError(
      "VALIDATION_ERROR",
      parsedRef.error.issues[0]?.message ?? "Invalid report reference ID."
    );
  }

  const parsedInput = updateReportStatusSchema.safeParse(rawInput);
  if (!parsedInput.success) {
    const fieldErrors: Partial<Record<keyof UpdateReportStatusInput, string>> = {};
    for (const issue of parsedInput.error.issues) {
      const key = issue.path[0] as keyof UpdateReportStatusInput | undefined;
      if (key && !fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    throw new OperationsServiceError(
      "VALIDATION_ERROR",
      "Invalid status update request.",
      fieldErrors
    );
  }

  if (!isDatabaseConfigured()) {
    throw new OperationsServiceError(
      "DATABASE_UNAVAILABLE",
      "Database service is not configured or unavailable."
    );
  }

  const referenceId = parsedRef.data;
  const { status: nextStatus, note } = parsedInput.data;

  try {
    const updated = await db.$transaction(async (tx) => {
      const existing = await tx.report.findUnique({
        where: { referenceId },
      });

      if (!existing) {
        throw new OperationsServiceError(
          "NOT_FOUND",
          `No report found with reference ID ${referenceId}.`
        );
      }

      const allowedTargets = ALLOWED_STATUS_TRANSITIONS[existing.status];
      if (!allowedTargets.includes(nextStatus)) {
        const allowedLabel =
          allowedTargets.length > 0 ? allowedTargets.join(", ") : "none (terminal state)";
        throw new OperationsServiceError(
          "INVALID_TRANSITION",
          `Cannot transition report ${referenceId} from ${existing.status} to ${nextStatus}. Allowed next status: ${allowedLabel}.`
        );
      }

      await tx.report.update({
        where: { id: existing.id },
        data: { status: nextStatus },
      });

      await tx.activityLog.create({
        data: {
          reportId: existing.id,
          previousStatus: existing.status,
          newStatus: nextStatus,
          note,
        },
      });

      return tx.report.findUniqueOrThrow({
        where: { id: existing.id },
        include: {
          activityLogs: {
            orderBy: { createdAt: "asc" },
          },
        },
      });
    });

    return serializeReportWithLogs(updated);
  } catch (error) {
    if (error instanceof OperationsServiceError) {
      throw error;
    }
    if (isDatabaseConnectivityError(error)) {
      throw new OperationsServiceError(
        "DATABASE_UNAVAILABLE",
        "Database service is temporarily unavailable."
      );
    }
    throw new OperationsServiceError(
      "INTERNAL_ERROR",
      "Unable to update report status at this time."
    );
  }
}
