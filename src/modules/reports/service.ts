import "server-only";
import { randomInt } from "crypto";
import { Prisma, type Report } from "@prisma/client";
import { db, isDatabaseConfigured } from "@/lib/db";
import {
  createReportInputSchema,
  referenceIdParamSchema,
  type CreateReportInput,
} from "./schema";

const REFERENCE_CHARSET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const MAX_REFERENCE_COLLISION_ATTEMPTS = 5;

export type ReportServiceErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "DATABASE_UNAVAILABLE"
  | "REFERENCE_COLLISION"
  | "INTERNAL_ERROR";

export class ReportServiceError extends Error {
  public readonly code: ReportServiceErrorCode;
  public readonly fieldErrors?: Partial<Record<keyof CreateReportInput, string>>;

  constructor(
    code: ReportServiceErrorCode,
    message: string,
    fieldErrors?: Partial<Record<keyof CreateReportInput, string>>
  ) {
    super(message);
    this.name = "ReportServiceError";
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export interface CreatedReportResult {
  id: string;
  referenceId: string;
  description: string;
  category: string;
  locationText: string;
  status: Report["status"];
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicTimelineEntry {
  id: string;
  previousStatus: Report["status"] | null;
  newStatus: Report["status"];
  note: string | null;
  createdAt: string;
}

export interface PublicTrackedReport {
  referenceId: string;
  description: string;
  category: string;
  locationText: string;
  status: Report["status"];
  createdAt: string;
  updatedAt: string;
  timeline: PublicTimelineEntry[];
}

export function generateCandidateReferenceId(year: number = new Date().getFullYear()): string {
  let suffix = "";
  for (let i = 0; i < 4; i += 1) {
    suffix += REFERENCE_CHARSET[randomInt(0, REFERENCE_CHARSET.length)];
  }
  return `REP-${year}-${suffix}`;
}

function isUniqueReferenceIdViolation(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return false;
  }
  if (error.code !== "P2002") {
    return false;
  }
  const target = error.meta?.target;
  if (Array.isArray(target)) {
    return target.some((col) => String(col).includes("reference"));
  }
  if (typeof target === "string") {
    return target.includes("reference");
  }
  return true;
}

function isDatabaseConnectivityError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientInitializationError) {
    return true;
  }
  if (error instanceof Prisma.PrismaClientRustPanicError) {
    return true;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    // P1000-P1017 are Prisma connection/auth/reachability errors; P2024 is pool timeout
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

export async function createCitizenReport(rawInput: unknown): Promise<CreatedReportResult> {
  const parsed = createReportInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<keyof CreateReportInput, string>> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof CreateReportInput | undefined;
      if (key && !fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    throw new ReportServiceError(
      "VALIDATION_ERROR",
      "Invalid report submission input.",
      fieldErrors
    );
  }

  if (!isDatabaseConfigured()) {
    throw new ReportServiceError(
      "DATABASE_UNAVAILABLE",
      "Database service is not configured or unavailable."
    );
  }

  const { category, locationText, description } = parsed.data;

  for (let attempt = 1; attempt <= MAX_REFERENCE_COLLISION_ATTEMPTS; attempt += 1) {
    const candidateReferenceId = generateCandidateReferenceId();

    try {
      const savedReport = await db.$transaction(async (tx) => {
        const created = await tx.report.create({
          data: {
            referenceId: candidateReferenceId,
            category,
            locationText,
            description,
            status: "SUBMITTED",
          },
        });

        await tx.activityLog.create({
          data: {
            reportId: created.id,
            previousStatus: null,
            newStatus: "SUBMITTED",
            note: "Citizen report submitted.",
          },
        });

        return created;
      });

      return {
        id: savedReport.id,
        referenceId: savedReport.referenceId,
        description: savedReport.description,
        category: savedReport.category,
        locationText: savedReport.locationText,
        status: savedReport.status,
        createdAt: savedReport.createdAt,
        updatedAt: savedReport.updatedAt,
      };
    } catch (error) {
      if (isUniqueReferenceIdViolation(error)) {
        if (attempt === MAX_REFERENCE_COLLISION_ATTEMPTS) {
          throw new ReportServiceError(
            "REFERENCE_COLLISION",
            "Unable to allocate a unique tracking reference ID. Please retry."
          );
        }
        continue;
      }

      if (isDatabaseConnectivityError(error)) {
        throw new ReportServiceError(
          "DATABASE_UNAVAILABLE",
          "Database service is temporarily unavailable."
        );
      }

      throw new ReportServiceError(
        "INTERNAL_ERROR",
        "An unexpected error occurred while saving the report."
      );
    }
  }

  throw new ReportServiceError(
    "REFERENCE_COLLISION",
    "Unable to allocate a unique tracking reference ID. Please retry."
  );
}

export async function getPublicReportByReferenceId(
  rawReferenceId: string
): Promise<PublicTrackedReport> {
  const parsedRef = referenceIdParamSchema.safeParse(rawReferenceId);
  if (!parsedRef.success) {
    throw new ReportServiceError(
      "VALIDATION_ERROR",
      parsedRef.error.issues[0]?.message ??
        "Invalid report reference ID format (expected REP-YYYY-XXXX)."
    );
  }

  if (!isDatabaseConfigured()) {
    throw new ReportServiceError(
      "DATABASE_UNAVAILABLE",
      "Database service is not configured or unavailable."
    );
  }

  const referenceId = parsedRef.data;

  try {
    const record = await db.report.findUnique({
      where: { referenceId },
      select: {
        referenceId: true,
        description: true,
        category: true,
        locationText: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        activityLogs: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            previousStatus: true,
            newStatus: true,
            note: true,
            createdAt: true,
          },
        },
      },
    });

    if (!record) {
      throw new ReportServiceError(
        "NOT_FOUND",
        `No report found with reference ID ${referenceId}.`
      );
    }

    return {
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
  } catch (error) {
    if (error instanceof ReportServiceError) {
      throw error;
    }

    if (isDatabaseConnectivityError(error)) {
      throw new ReportServiceError(
        "DATABASE_UNAVAILABLE",
        "Database service is temporarily unavailable."
      );
    }

    throw new ReportServiceError(
      "INTERNAL_ERROR",
      "Unable to retrieve report status at this time."
    );
  }
}
