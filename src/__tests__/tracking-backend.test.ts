// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

vi.mock("server-only", () => ({}));

const mockFindUnique = vi.fn();
const mockIsDatabaseConfigured = vi.fn();

vi.mock("@/lib/db", () => ({
  db: {
    report: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
    },
  },
  isDatabaseConfigured: () => mockIsDatabaseConfigured(),
}));

import { GET } from "@/app/api/reports/[referenceId]/route";
import {
  ReportServiceError,
  getPublicReportByReferenceId,
} from "@/modules/reports/service";

describe("Phase 5 — Public Citizen Report Tracking API (Mocked Prisma)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsDatabaseConfigured.mockReturnValue(true);
  });

  it("returns 200 with report details and chronological activity history without reviewer auth", async () => {
    const t1 = new Date("2026-12-06T03:00:00.000Z");
    const t2 = new Date("2026-12-06T04:15:00.000Z");
    const t3 = new Date("2026-12-06T05:30:00.000Z");

    mockFindUnique.mockResolvedValueOnce({
      referenceId: "REP-2026-7K4M",
      description: "Streetlamp flickering continuously near the pedestrian crossing.",
      category: "Streetlighting",
      locationText: "MG Road, Metro Pillar 42",
      status: "IN_PROGRESS",
      createdAt: t1,
      updatedAt: t3,
      activityLogs: [
        {
          id: "log-1",
          previousStatus: null,
          newStatus: "SUBMITTED",
          note: "Citizen report submitted.",
          createdAt: t1,
        },
        {
          id: "log-2",
          previousStatus: "SUBMITTED",
          newStatus: "IN_REVIEW",
          note: "Assigned to electrical triage desk.",
          createdAt: t2,
        },
        {
          id: "log-3",
          previousStatus: "IN_REVIEW",
          newStatus: "IN_PROGRESS",
          note: "Technician crew dispatched with replacement ballast.",
          createdAt: t3,
        },
      ],
    });

    const response = await GET(
      new Request("http://localhost:3000/api/reports/rep-2026-7k4m"),
      { params: Promise.resolve({ referenceId: "rep-2026-7k4m" }) }
    );

    expect(response.status).toBe(200);
    expect(mockFindUnique).toHaveBeenCalledWith({
      where: { referenceId: "REP-2026-7K4M" },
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

    const body = (await response.json()) as {
      report: Record<string, unknown> & {
        referenceId: string;
        status: string;
        timeline: Array<{ newStatus: string; createdAt: string; note: string | null }>;
      };
    };

    expect(body.report.referenceId).toBe("REP-2026-7K4M");
    expect(body.report.status).toBe("IN_PROGRESS");
    expect(body.report.id).toBeUndefined();
    expect(body.report.timeline.map((e) => e.newStatus)).toEqual([
      "SUBMITTED",
      "IN_REVIEW",
      "IN_PROGRESS",
    ]);
    expect(body.report.timeline[0].createdAt).toBe(t1.toISOString());
    expect(body.report.timeline[2].note).toBe(
      "Technician crew dispatched with replacement ballast."
    );
  });

  it("returns 404 when the reference ID does not exist in PostgreSQL", async () => {
    mockFindUnique.mockResolvedValueOnce(null);

    const response = await GET(
      new Request("http://localhost:3000/api/reports/REP-2026-9Z9Z"),
      { params: Promise.resolve({ referenceId: "REP-2026-9Z9Z" }) }
    );

    expect(response.status).toBe(404);
    const body = (await response.json()) as { error: string; report?: unknown };
    expect(body.report).toBeUndefined();
    expect(body.error).toMatch(/REP-2026-9Z9Z/);
  });

  it("returns 400 for invalid reference ID formats and never queries PostgreSQL", async () => {
    const malformedRes = await GET(
      new Request("http://localhost:3000/api/reports/bad-format"),
      { params: Promise.resolve({ referenceId: "bad-format" }) }
    );
    expect(malformedRes.status).toBe(400);

    // Phase 1 demo fixture IDs (containing 1/0) are also rejected by live PostgreSQL format
    const demoIdRes = await GET(
      new Request("http://localhost:3000/api/reports/REP-2026-1042"),
      { params: Promise.resolve({ referenceId: "REP-2026-1042" }) }
    );
    expect(demoIdRes.status).toBe(400);
    expect(mockFindUnique).not.toHaveBeenCalled();
  });

  it("returns 503 without leaking credentials when database is unconfigured or unreachable", async () => {
    mockIsDatabaseConfigured.mockReturnValue(false);

    const unconfiguredRes = await GET(
      new Request("http://localhost:3000/api/reports/REP-2026-7K4M"),
      { params: Promise.resolve({ referenceId: "REP-2026-7K4M" }) }
    );
    expect(unconfiguredRes.status).toBe(503);
    const unconfiguredBody = (await unconfiguredRes.json()) as { error: string };
    expect(unconfiguredBody.error).toMatch(/unavailable/i);

    mockIsDatabaseConfigured.mockReturnValue(true);
    mockFindUnique.mockRejectedValueOnce(
      new Prisma.PrismaClientInitializationError(
        "Can't reach database server at postgresql://secretuser:secretpass@pooler.supabase.com:5432/postgres",
        "5.22.0"
      )
    );

    const downRes = await GET(
      new Request("http://localhost:3000/api/reports/REP-2026-7K4M"),
      { params: Promise.resolve({ referenceId: "REP-2026-7K4M" }) }
    );
    expect(downRes.status).toBe(503);
    const downBody = (await downRes.json()) as { error: string };
    expect(downBody.error).not.toContain("secretpass");
    expect(downBody.error).not.toContain("secretuser");
  });

  it("maps unexpected errors to sanitized 500 responses without internal error details", async () => {
    mockFindUnique.mockRejectedValueOnce(new Error("Internal PG driver panic details"));

    await expect(getPublicReportByReferenceId("REP-2026-7K4M")).rejects.toBeInstanceOf(
      ReportServiceError
    );

    mockFindUnique.mockRejectedValueOnce(new Error("Internal PG driver panic details"));
    const res = await GET(
      new Request("http://localhost:3000/api/reports/REP-2026-7K4M"),
      { params: Promise.resolve({ referenceId: "REP-2026-7K4M" }) }
    );
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: string };
    expect(body.error).not.toContain("Internal PG driver panic details");
  });
});
