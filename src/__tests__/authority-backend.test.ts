// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

vi.mock("server-only", () => ({}));

const mockFindMany = vi.fn();
const mockFindUnique = vi.fn();
const mockFindUniqueOrThrow = vi.fn();
const mockReportUpdate = vi.fn();
const mockActivityLogCreate = vi.fn();
const mockTransaction = vi.fn();
const mockIsDatabaseConfigured = vi.fn();

vi.mock("@/lib/db", () => ({
  db: {
    report: {
      findMany: (...args: unknown[]) => mockFindMany(...args),
    },
    $transaction: (...args: unknown[]) => mockTransaction(...args),
  },
  isDatabaseConfigured: () => mockIsDatabaseConfigured(),
}));

import {
  GET as getSession,
  POST as postSession,
  DELETE as deleteSession,
} from "@/app/api/admin/session/route";
import { GET as getReports } from "@/app/api/reports/route";
import { PATCH as patchReport } from "@/app/api/reports/[referenceId]/route";

function extractCookieValue(setCookieHeader: string | null): string {
  if (!setCookieHeader) return "";
  return setCookieHeader.split(";")[0] ?? "";
}

describe("Phase 4 — Authority Dashboard Backend & Reviewer Authentication", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("REVIEWER_PASSCODE", "demo-reviewer-secret-2026");
    mockIsDatabaseConfigured.mockReturnValue(true);

    mockTransaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) => {
        return callback({
          report: {
            findUnique: (...args: unknown[]) => mockFindUnique(...args),
            update: (...args: unknown[]) => mockReportUpdate(...args),
            findUniqueOrThrow: (...args: unknown[]) => mockFindUniqueOrThrow(...args),
          },
          activityLog: {
            create: (...args: unknown[]) => mockActivityLogCreate(...args),
          },
        });
      }
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function obtainReviewerCookie(): Promise<string> {
    const loginRequest = new Request("http://localhost:3000/api/admin/session", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
      },
      body: JSON.stringify({ passcode: "demo-reviewer-secret-2026" }),
    });
    const res = await postSession(loginRequest);
    expect(res.status).toBe(200);
    return extractCookieValue(res.headers.get("Set-Cookie"));
  }

  it("fails closed with 503 when REVIEWER_PASSCODE is not configured", async () => {
    vi.stubEnv("REVIEWER_PASSCODE", "");

    const statusRes = await getSession(new Request("http://localhost:3000/api/admin/session"));
    expect(statusRes.status).toBe(200);
    expect(await statusRes.json()).toEqual({ authenticated: false, configured: false });

    const loginRes = await postSession(
      new Request("http://localhost:3000/api/admin/session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({ passcode: "anything" }),
      })
    );
    expect(loginRes.status).toBe(503);
    const body = (await loginRes.json()) as { error: string };
    expect(body.error).toMatch(/REVIEWER_PASSCODE/i);
  });

  it("rejects invalid passcode with 401 and sets HttpOnly SameSite cookie on valid sign-in", async () => {
    const badRes = await postSession(
      new Request("http://localhost:3000/api/admin/session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({ passcode: "wrong-passcode" }),
      })
    );
    expect(badRes.status).toBe(401);
    expect(badRes.headers.get("Set-Cookie")).toBeNull();

    const goodRes = await postSession(
      new Request("http://localhost:3000/api/admin/session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({ passcode: "demo-reviewer-secret-2026" }),
      })
    );
    expect(goodRes.status).toBe(200);
    const setCookie = goodRes.headers.get("Set-Cookie") ?? "";
    expect(setCookie).toContain("civictrack_reviewer_session=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=None");
    expect(setCookie).toContain("Secure");

    const cookiePair = extractCookieValue(setCookie);
    const checkRes = await getSession(
      new Request("http://localhost:3000/api/admin/session", {
        headers: { Cookie: cookiePair },
      })
    );
    expect(await checkRes.json()).toEqual({ authenticated: true, configured: true });

    const logoutRes = await deleteSession(
      new Request("http://localhost:3000/api/admin/session", {
        method: "DELETE",
        headers: { "X-Requested-With": "XMLHttpRequest" },
      })
    );
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });

  it("rejects unauthenticated GET /api/reports and PATCH /api/reports/[referenceId] with 401", async () => {
    const listRes = await getReports(new Request("http://localhost:3000/api/reports"));
    expect(listRes.status).toBe(401);
    expect(mockFindMany).not.toHaveBeenCalled();

    const patchRes = await patchReport(
      new Request("http://localhost:3000/api/reports/REP-2026-7K4M", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({
          status: "IN_REVIEW",
          note: "Attempting unauthenticated transition.",
        }),
      }),
      { params: Promise.resolve({ referenceId: "REP-2026-7K4M" }) }
    );
    expect(patchRes.status).toBe(401);
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("lists PostgreSQL reports newest-first with progress history and supports status filter", async () => {
    const cookie = await obtainReviewerCookie();
    const createdAt = new Date("2026-12-06T04:15:00.000Z");

    mockFindMany.mockResolvedValue([
      {
        id: "uuid-1",
        referenceId: "REP-2026-7K4M",
        description: "Streetlamp outage near bus shelter.",
        category: "Streetlighting",
        locationText: "MG Road Pillar 42",
        status: "SUBMITTED",
        createdAt,
        updatedAt: createdAt,
        activityLogs: [
          {
            id: "log-1",
            reportId: "uuid-1",
            previousStatus: null,
            newStatus: "SUBMITTED",
            note: "Citizen report submitted.",
            createdAt,
          },
        ],
      },
    ]);

    const res = await getReports(
      new Request("http://localhost:3000/api/reports?status=SUBMITTED", {
        headers: { Cookie: cookie },
      })
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      reports: { referenceId: string; timeline: { newStatus: string }[] }[];
    };
    expect(body.reports).toHaveLength(1);
    expect(body.reports[0].referenceId).toBe("REP-2026-7K4M");
    expect(body.reports[0].timeline[0].newStatus).toBe("SUBMITTED");
    expect(mockFindMany).toHaveBeenCalledWith({
      where: { status: "SUBMITTED" },
      orderBy: { createdAt: "desc" },
      include: { activityLogs: { orderBy: { createdAt: "asc" } } },
    });

    const invalidQueryRes = await getReports(
      new Request("http://localhost:3000/api/reports?status=UNKNOWN", {
        headers: { Cookie: cookie },
      })
    );
    expect(invalidQueryRes.status).toBe(400);
  });

  it("executes valid transitions (SUBMITTED -> IN_REVIEW -> IN_PROGRESS -> RESOLVED) atomically with ActivityLog", async () => {
    const cookie = await obtainReviewerCookie();
    const now = new Date("2026-12-06T04:50:00.000Z");

    const transitions: Array<{ from: "SUBMITTED" | "IN_REVIEW" | "IN_PROGRESS"; to: "IN_REVIEW" | "IN_PROGRESS" | "RESOLVED" }> = [
      { from: "SUBMITTED", to: "IN_REVIEW" },
      { from: "IN_REVIEW", to: "IN_PROGRESS" },
      { from: "IN_PROGRESS", to: "RESOLVED" },
    ];

    for (const step of transitions) {
      mockFindUnique.mockResolvedValueOnce({
        id: "uuid-1",
        referenceId: "REP-2026-7K4M",
        status: step.from,
      });
      mockReportUpdate.mockResolvedValueOnce({ id: "uuid-1", status: step.to });
      mockActivityLogCreate.mockResolvedValueOnce({ id: `log-${step.to}` });
      mockFindUniqueOrThrow.mockResolvedValueOnce({
        id: "uuid-1",
        referenceId: "REP-2026-7K4M",
        description: "Streetlamp outage near bus shelter.",
        category: "Streetlighting",
        locationText: "MG Road Pillar 42",
        status: step.to,
        createdAt: now,
        updatedAt: now,
        activityLogs: [
          {
            id: `log-${step.to}`,
            reportId: "uuid-1",
            previousStatus: step.from,
            newStatus: step.to,
            note: `Transitioned to ${step.to} after review.`,
            createdAt: now,
          },
        ],
      });

      const res = await patchReport(
        new Request("http://localhost:3000/api/reports/REP-2026-7K4M", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: cookie,
            "X-Requested-With": "XMLHttpRequest",
          },
          body: JSON.stringify({
            status: step.to,
            note: `Transitioned to ${step.to} after review.`,
          }),
        }),
        { params: Promise.resolve({ referenceId: "REP-2026-7K4M" }) }
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        report: { status: string; timeline: { previousStatus: string; newStatus: string; note: string }[] };
      };
      expect(body.report.status).toBe(step.to);
      expect(body.report.timeline[0].previousStatus).toBe(step.from);
      expect(body.report.timeline[0].newStatus).toBe(step.to);
      expect(mockActivityLogCreate).toHaveBeenCalledWith({
        data: {
          reportId: "uuid-1",
          previousStatus: step.from,
          newStatus: step.to,
          note: `Transitioned to ${step.to} after review.`,
        },
      });
    }
  });

  it("rejects invalid status transitions, returns 404 for unknown reference IDs, and returns 503 on DB failure", async () => {
    const cookie = await obtainReviewerCookie();

    // Invalid transition: SUBMITTED -> RESOLVED
    mockFindUnique.mockResolvedValueOnce({
      id: "uuid-1",
      referenceId: "REP-2026-7K4M",
      status: "SUBMITTED",
    });

    const invalidTransitionRes = await patchReport(
      new Request("http://localhost:3000/api/reports/REP-2026-7K4M", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookie,
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({
          status: "RESOLVED",
          note: "Trying to skip intermediate review stages.",
        }),
      }),
      { params: Promise.resolve({ referenceId: "REP-2026-7K4M" }) }
    );
    expect(invalidTransitionRes.status).toBe(400);
    expect(mockReportUpdate).not.toHaveBeenCalled();
    expect(mockActivityLogCreate).not.toHaveBeenCalled();

    // Unknown reference ID -> 404
    mockFindUnique.mockResolvedValueOnce(null);
    const notFoundRes = await patchReport(
      new Request("http://localhost:3000/api/reports/REP-2026-9Z9Z", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookie,
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({
          status: "IN_REVIEW",
          note: "Checking unknown report reference.",
        }),
      }),
      { params: Promise.resolve({ referenceId: "REP-2026-9Z9Z" }) }
    );
    expect(notFoundRes.status).toBe(404);

    // Database unavailable -> 503 without leaking credentials
    mockFindMany.mockRejectedValueOnce(
      new Prisma.PrismaClientInitializationError(
        "Can't reach database at postgresql://user:secretpw@pooler.supabase.com:5432/postgres",
        "5.22.0"
      )
    );
    const dbDownListRes = await getReports(
      new Request("http://localhost:3000/api/reports", {
        headers: { Cookie: cookie },
      })
    );
    expect(dbDownListRes.status).toBe(503);
    const dbDownBody = (await dbDownListRes.json()) as { error: string };
    expect(dbDownBody.error).not.toContain("secretpw");
  });

  it("rejects mismatched Origin headers even when X-Requested-With is set and marks responses no-store", async () => {
    const cookie = await obtainReviewerCookie();

    const csrfRes = await patchReport(
      new Request("http://localhost:3000/api/reports/REP-2026-7K4M", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Host: "localhost:3000",
          Origin: "https://evil.example",
          Cookie: cookie,
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({
          status: "IN_REVIEW",
          note: "Attempting cross-origin mutation.",
        }),
      }),
      { params: Promise.resolve({ referenceId: "REP-2026-7K4M" }) }
    );
    expect(csrfRes.status).toBe(403);
    expect(mockTransaction).not.toHaveBeenCalled();

    mockFindMany.mockResolvedValueOnce([]);
    const listRes = await getReports(
      new Request("http://localhost:3000/api/reports", {
        headers: { Cookie: cookie },
      })
    );
    expect(listRes.status).toBe(200);
    expect(listRes.headers.get("Cache-Control")).toBe("no-store");

    const sessionRes = await getSession(
      new Request("http://localhost:3000/api/admin/session", {
        headers: { Cookie: cookie },
      })
    );
    expect(sessionRes.headers.get("Cache-Control")).toBe("no-store");
  });
});
