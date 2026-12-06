// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReportStatus } from "@prisma/client";

vi.mock("server-only", () => ({}));

interface StoredReport {
  id: string;
  referenceId: string;
  description: string;
  category: string;
  locationText: string;
  status: ReportStatus;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredLog {
  id: string;
  reportId: string;
  previousStatus: ReportStatus | null;
  newStatus: ReportStatus;
  note: string | null;
  createdAt: Date;
}

const storedReports: StoredReport[] = [];
const storedLogs: StoredLog[] = [];
let tick = 0;

function nextDate(): Date {
  tick += 1;
  return new Date(Date.UTC(2026, 11, 6, 5, tick, 0));
}

function buildReportWithLogs(report: StoredReport) {
  const logs = storedLogs
    .filter((l) => l.reportId === report.id)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  return {
    ...report,
    activityLogs: logs,
  };
}

vi.mock("@/lib/db", () => {
  const reportModel = {
    create: async ({
      data,
    }: {
      data: {
        referenceId: string;
        category: string;
        locationText: string;
        description: string;
        status: ReportStatus;
      };
    }) => {
      const now = nextDate();
      const created: StoredReport = {
        id: `rep-uuid-${storedReports.length + 1}`,
        referenceId: data.referenceId,
        category: data.category,
        locationText: data.locationText,
        description: data.description,
        status: data.status,
        createdAt: now,
        updatedAt: now,
      };
      storedReports.push(created);
      return created;
    },
    findMany: async () =>
      [...storedReports]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(buildReportWithLogs),
    findUnique: async ({
      where,
    }: {
      where: { referenceId?: string; id?: string };
    }) => {
      const found = storedReports.find(
        (r) =>
          (where.referenceId && r.referenceId === where.referenceId) ||
          (where.id && r.id === where.id)
      );
      return found ? buildReportWithLogs(found) : null;
    },
    findUniqueOrThrow: async ({ where }: { where: { id: string } }) => {
      const found = storedReports.find((r) => r.id === where.id);
      if (!found) {
        throw new Error("Record not found");
      }
      return buildReportWithLogs(found);
    },
    update: async ({
      where,
      data,
    }: {
      where: { id: string };
      data: { status: ReportStatus };
    }) => {
      const found = storedReports.find((r) => r.id === where.id);
      if (!found) {
        throw new Error("Record not found");
      }
      found.status = data.status;
      found.updatedAt = nextDate();
      return found;
    },
  };

  const activityLogModel = {
    create: async ({
      data,
    }: {
      data: {
        reportId: string;
        previousStatus: ReportStatus | null;
        newStatus: ReportStatus;
        note: string | null;
      };
    }) => {
      const log: StoredLog = {
        id: `log-uuid-${storedLogs.length + 1}`,
        reportId: data.reportId,
        previousStatus: data.previousStatus,
        newStatus: data.newStatus,
        note: data.note,
        createdAt: nextDate(),
      };
      storedLogs.push(log);
      return log;
    },
  };

  return {
    db: {
      report: reportModel,
      activityLog: activityLogModel,
      $transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({ report: reportModel, activityLog: activityLogModel }),
    },
    isDatabaseConfigured: () => true,
  };
});

import { POST as postSession } from "@/app/api/admin/session/route";
import { GET as listReports, POST as createReport } from "@/app/api/reports/route";
import {
  GET as trackReport,
  PATCH as updateReport,
} from "@/app/api/reports/[referenceId]/route";

describe("Phase 6 — End-to-End Exhibition Workflow Integration (In-Memory Prisma Mock)", () => {
  beforeEach(() => {
    storedReports.length = 0;
    storedLogs.length = 0;
    tick = 0;
    vi.stubEnv("REVIEWER_PASSCODE", "exhibition-demo-pass-2026");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("completes citizen submit -> reviewer sign-in -> list -> status transitions -> public tracking timeline", async () => {
    // 1. Citizen submits report via POST /api/reports
    const submitRes = await createReport(
      new Request("http://localhost:3000/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: "Streetlighting",
          locationText: "MG Road, near Metro Pillar 42",
          description: "Two consecutive streetlamps at the crosswalk are completely unlit.",
        }),
      })
    );
    expect(submitRes.status).toBe(201);
    const submitBody = (await submitRes.json()) as {
      report: { referenceId: string; status: string };
    };
    const referenceId = submitBody.report.referenceId;
    expect(submitBody.report.status).toBe("SUBMITTED");

    // 2. Reviewer signs in via POST /api/admin/session
    const loginRes = await postSession(
      new Request("http://localhost:3000/api/admin/session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({ passcode: "exhibition-demo-pass-2026" }),
      })
    );
    expect(loginRes.status).toBe(200);
    const cookie = (loginRes.headers.get("Set-Cookie") ?? "").split(";")[0] ?? "";

    // 3. Reviewer lists reports via GET /api/reports
    const listRes = await listReports(
      new Request("http://localhost:3000/api/reports", {
        headers: { Cookie: cookie },
      })
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      reports: Array<{ referenceId: string; status: string; timeline: unknown[] }>;
    };
    expect(listBody.reports).toHaveLength(1);
    expect(listBody.reports[0].referenceId).toBe(referenceId);
    expect(listBody.reports[0].timeline).toHaveLength(1);

    // 4. Reviewer advances status SUBMITTED -> IN_REVIEW -> IN_PROGRESS via PATCH
    const reviewRes = await updateReport(
      new Request(`http://localhost:3000/api/reports/${referenceId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookie,
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({
          status: "IN_REVIEW",
          note: "Verified lighting circuit zone L-14 with field map.",
        }),
      }),
      { params: Promise.resolve({ referenceId }) }
    );
    expect(reviewRes.status).toBe(200);

    const progressRes = await updateReport(
      new Request(`http://localhost:3000/api/reports/${referenceId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookie,
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({
          status: "IN_PROGRESS",
          note: "Electrical maintenance crew dispatched to Pillar 42.",
        }),
      }),
      { params: Promise.resolve({ referenceId }) }
    );
    expect(progressRes.status).toBe(200);

    // 5. Citizen tracks report publicly via GET /api/reports/[referenceId] (no cookie)
    const trackRes = await trackReport(
      new Request(`http://localhost:3000/api/reports/${referenceId}`),
      { params: Promise.resolve({ referenceId }) }
    );
    expect(trackRes.status).toBe(200);
    const trackBody = (await trackRes.json()) as {
      report: {
        id?: string;
        referenceId: string;
        status: string;
        timeline: Array<{
          previousStatus: string | null;
          newStatus: string;
          note: string | null;
        }>;
      };
    };

    expect(trackBody.report.id).toBeUndefined();
    expect(trackBody.report.referenceId).toBe(referenceId);
    expect(trackBody.report.status).toBe("IN_PROGRESS");
    expect(trackBody.report.timeline).toHaveLength(3);
    expect(trackBody.report.timeline.map((t) => t.newStatus)).toEqual([
      "SUBMITTED",
      "IN_REVIEW",
      "IN_PROGRESS",
    ]);
    expect(trackBody.report.timeline[2].note).toBe(
      "Electrical maintenance crew dispatched to Pillar 42."
    );
  });
});
