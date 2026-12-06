// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

vi.mock("server-only", () => ({}));

const mockReportCreate = vi.fn();
const mockActivityLogCreate = vi.fn();
const mockTransaction = vi.fn();
const mockIsDatabaseConfigured = vi.fn();

vi.mock("@/lib/db", () => ({
  db: {
    $transaction: (...args: unknown[]) => mockTransaction(...args),
  },
  isDatabaseConfigured: () => mockIsDatabaseConfigured(),
}));

import { REFERENCE_ID_REGEX, createReportInputSchema } from "@/modules/reports/schema";
import { ReportServiceError, createCitizenReport } from "@/modules/reports/service";
import { POST } from "@/app/api/reports/route";

describe("Phase 3 — Citizen Reporting Schema, Service & API (Mocked Prisma)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsDatabaseConfigured.mockReturnValue(true);

    mockTransaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) => {
        return callback({
          report: {
            create: (...args: unknown[]) => mockReportCreate(...args),
          },
          activityLog: {
            create: (...args: unknown[]) => mockActivityLogCreate(...args),
          },
        });
      }
    );
  });

  it("validates valid input and rejects missing description, invalid category, missing location, and extra keys", () => {
    const valid = createReportInputSchema.safeParse({
      category: "Streetlighting",
      locationText: "MG Road, near Metro Pillar 42",
      description: "Two consecutive streetlamps are unlit near the pedestrian crossing.",
    });
    expect(valid.success).toBe(true);

    const missingDescription = createReportInputSchema.safeParse({
      category: "Streetlighting",
      locationText: "MG Road, near Metro Pillar 42",
    });
    expect(missingDescription.success).toBe(false);

    const invalidCategory = createReportInputSchema.safeParse({
      category: "Spaceport Launchpad",
      locationText: "MG Road, near Metro Pillar 42",
      description: "Valid length description for invalid category check.",
    });
    expect(invalidCategory.success).toBe(false);

    const missingLocation = createReportInputSchema.safeParse({
      category: "Roads & Potholes",
      locationText: "",
      description: "Deep pothole near bus stop causing sudden braking.",
    });
    expect(missingLocation.success).toBe(false);

    const unexpectedKeys = createReportInputSchema.safeParse({
      category: "Roads & Potholes",
      locationText: "MG Road, near Metro Pillar 42",
      description: "Deep pothole near bus stop causing sudden braking.",
      status: "RESOLVED",
    });
    expect(unexpectedKeys.success).toBe(false);
  });

  it("creates Report and initial SUBMITTED ActivityLog atomically with a valid REP-YYYY-XXXX ID", async () => {
    const now = new Date("2026-12-06T04:40:00.000Z");

    mockReportCreate.mockImplementation(
      async ({ data }: { data: { referenceId: string; category: string; locationText: string; description: string; status: string } }) => ({
        id: "uuid-report-1",
        ...data,
        createdAt: now,
        updatedAt: now,
      })
    );
    mockActivityLogCreate.mockResolvedValue({ id: "uuid-log-1" });

    const result = await createCitizenReport({
      category: "Water & Drainage",
      locationText: "4th Block Market Road Corner Drain",
      description: "Stormwater grate is clogged with silt causing water overflow onto the street.",
    });

    expect(result.referenceId).toMatch(REFERENCE_ID_REGEX);
    expect(result.status).toBe("SUBMITTED");
    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(mockReportCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        referenceId: result.referenceId,
        category: "Water & Drainage",
        locationText: "4th Block Market Road Corner Drain",
        status: "SUBMITTED",
      }),
    });
    expect(mockActivityLogCreate).toHaveBeenCalledWith({
      data: {
        reportId: "uuid-report-1",
        previousStatus: null,
        newStatus: "SUBMITTED",
        note: "Citizen report submitted.",
      },
    });
  });

  it("retries safely on referenceId P2002 collision and succeeds with a new unique ID", async () => {
    const now = new Date("2026-12-06T04:40:00.000Z");
    const uniqueError = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
      code: "P2002",
      clientVersion: "5.22.0",
      meta: { target: ["reference_id"] },
    });

    let callCount = 0;
    mockReportCreate.mockImplementation(
      async ({ data }: { data: { referenceId: string; category: string; locationText: string; description: string; status: string } }) => {
        callCount += 1;
        if (callCount === 1) {
          throw uniqueError;
        }
        return {
          id: "uuid-report-2",
          ...data,
          createdAt: now,
          updatedAt: now,
        };
      }
    );
    mockActivityLogCreate.mockResolvedValue({ id: "uuid-log-2" });

    const result = await createCitizenReport({
      category: "Streetlighting",
      locationText: "Parkview Avenue Entrance",
      description: "Streetlamp pole light has been completely off for two nights.",
    });

    expect(callCount).toBe(2);
    expect(result.referenceId).toMatch(REFERENCE_ID_REGEX);
    expect(mockActivityLogCreate).toHaveBeenCalledTimes(1);
  });

  it("returns HTTP 201 from POST /api/reports on successful database persistence", async () => {
    const now = new Date("2026-12-06T04:40:00.000Z");

    mockReportCreate.mockImplementation(
      async ({ data }: { data: { referenceId: string; category: string; locationText: string; description: string; status: string } }) => ({
        id: "uuid-report-api-1",
        ...data,
        createdAt: now,
        updatedAt: now,
      })
    );
    mockActivityLogCreate.mockResolvedValue({ id: "uuid-log-api-1" });

    const request = new Request("http://localhost:3000/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: "Roads & Potholes",
        locationText: "12th Main Road Junction",
        description: "Large pothole near the pedestrian zebra crossing needs patching.",
      }),
    });

    const response = await POST(request);
    const body = (await response.json()) as {
      report: { referenceId: string; status: string; category: string };
    };

    expect(response.status).toBe(201);
    expect(body.report.referenceId).toMatch(REFERENCE_ID_REGEX);
    expect(body.report.status).toBe("SUBMITTED");
    expect(body.report.category).toBe("Roads & Potholes");
  });

  it("returns HTTP 400 for invalid input and never invokes database transaction", async () => {
    const badRequest = new Request("http://localhost:3000/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: "Invalid Category",
        locationText: "",
        description: "short",
      }),
    });

    const response = await POST(badRequest);
    const body = (await response.json()) as { error: string; fieldErrors: Record<string, string> };

    expect(response.status).toBe(400);
    expect(body.error).toBe("Invalid report submission input.");
    expect(body.fieldErrors.category).toBeDefined();
    expect(body.fieldErrors.locationText).toBeDefined();
    expect(body.fieldErrors.description).toBeDefined();
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("returns HTTP 503 and no fake reference ID when database is unconfigured or unreachable", async () => {
    mockIsDatabaseConfigured.mockReturnValue(false);

    const request = new Request("http://localhost:3000/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: "Streetlighting",
        locationText: "MG Road near Metro Pillar 42",
        description: "Streetlight outage affecting evening pedestrian crossing.",
      }),
    });

    const response = await POST(request);
    const body = (await response.json()) as { error: string; report?: unknown };

    expect(response.status).toBe(503);
    expect(body.report).toBeUndefined();
    expect(body.error).toMatch(/unavailable/i);

    // Also verify Prisma connection failure throws sanitized DATABASE_UNAVAILABLE without leaking URI
    mockIsDatabaseConfigured.mockReturnValue(true);
    mockTransaction.mockRejectedValue(
      new Prisma.PrismaClientInitializationError(
        "Can't reach database server at postgresql://secretuser:secretpass@pooler.supabase.com:5432/postgres",
        "5.22.0"
      )
    );

    let thrown: unknown;
    try {
      await createCitizenReport({
        category: "Streetlighting",
        locationText: "MG Road near Metro Pillar 42",
        description: "Streetlight outage affecting evening pedestrian crossing.",
      });
    } catch (err) {
      thrown = err;
    }

    expect(thrown).toBeInstanceOf(ReportServiceError);
    expect((thrown as ReportServiceError).code).toBe("DATABASE_UNAVAILABLE");
    expect((thrown as ReportServiceError).message).not.toContain("secretpass");
    expect((thrown as ReportServiceError).message).not.toContain("secretuser");
  });

  it("returns HTTP 500 with generic message when transaction fails unexpectedly (no false success)", async () => {
    mockTransaction.mockRejectedValue(new Error("Unexpected internal failure"));

    const request = new Request("http://localhost:3000/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: "Traffic Signals & Signage",
        locationText: "Trinity Circle Signal",
        description: "Pedestrian signal indicator is dark on the northbound corner.",
      }),
    });

    const response = await POST(request);
    const body = (await response.json()) as { error: string; report?: unknown };

    expect(response.status).toBe(500);
    expect(body.report).toBeUndefined();
    expect(body.error).not.toContain("Unexpected internal failure");
  });
});
