import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DemoReportsProvider } from "@/demo/demo-reports-provider";
import { ReportForm } from "@/components/reports/report-form";
import { ReportTracker } from "@/components/reports/report-tracker";
import { AdminDashboard } from "@/components/operations/admin-dashboard";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
}));

describe("Phase 1 & Phase 3 Exhibition MVP Interfaces", () => {
  it("validates required fields, submits to /api/reports, and displays the saved reference ID", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        report: {
          id: "11111111-1111-4111-8111-111111111111",
          referenceId: "REP-2026-7K4M",
          category: "Streetlighting",
          locationText: "5th Cross, Malleswaram Bus Stop",
          description: "Pole light is flickering continuously and shuts off after 8 PM.",
          status: "SUBMITTED",
          createdAt: "2026-12-06T04:30:00.000Z",
          updatedAt: "2026-12-06T04:30:00.000Z",
        },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<ReportForm />);

    fireEvent.click(screen.getByRole("button", { name: /submit report/i }));

    expect(
      await screen.findByText(/please select a supported infrastructure category/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/please provide a specific street, junction, or landmark/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/please describe the issue in at least 15 characters/i)
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/infrastructure category/i), {
      target: { value: "Streetlighting" },
    });
    fireEvent.change(screen.getByLabelText(/location \/ nearest landmark/i), {
      target: { value: "5th Cross, Malleswaram Bus Stop" },
    });
    fireEvent.change(screen.getByLabelText(/issue description/i), {
      target: {
        value: "Pole light is flickering continuously and shuts off after 8 PM.",
      },
    });

    fireEvent.click(screen.getByRole("button", { name: /submit report/i }));

    const refNode = await screen.findByTestId("submitted-reference-id");
    expect(refNode.textContent).toBe("REP-2026-7K4M");
    expect(screen.getByText(/Database Submission Saved/i)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/reports",
      expect.objectContaining({
        method: "POST",
      })
    );

    vi.unstubAllGlobals();
  });

  it("shows a clear error, preserves form values, and shows no fake ID when database is unavailable", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({
        error:
          "Database service is currently unavailable. Your report was not saved; please try again shortly.",
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<ReportForm />);

    const categorySelect = screen.getByLabelText(/infrastructure category/i) as HTMLSelectElement;
    const locationInput = screen.getByLabelText(
      /location \/ nearest landmark/i
    ) as HTMLInputElement;
    const descriptionTextarea = screen.getByLabelText(
      /issue description/i
    ) as HTMLTextAreaElement;

    fireEvent.change(categorySelect, { target: { value: "Roads & Potholes" } });
    fireEvent.change(locationInput, { target: { value: "Outer Ring Road Service Lane" } });
    fireEvent.change(descriptionTextarea, {
      target: { value: "Large pothole near the bus bay causing traffic slowdown." },
    });

    fireEvent.click(screen.getByRole("button", { name: /submit report/i }));

    expect(
      await screen.findByText(/database service is currently unavailable/i)
    ).toBeInTheDocument();
    expect(screen.queryByTestId("submitted-reference-id")).not.toBeInTheDocument();
    expect(categorySelect.value).toBe("Roads & Potholes");
    expect(locationInput.value).toBe("Outer Ring Road Service Lane");
    expect(descriptionTextarea.value).toBe(
      "Large pothole near the bus bay causing traffic slowdown."
    );

    vi.unstubAllGlobals();
  });

  it("validates tracking IDs, fetches PostgreSQL reports, handles 404/503 states, and keeps Demo Preview separate", async () => {
    let resolvePendingLookup: ((value: unknown) => void) | null = null;

    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      const target = String(url);

      if (target === "/api/reports/REP-2026-7K4M") {
        return new Promise((resolve) => {
          resolvePendingLookup = resolve;
        });
      }

      if (target === "/api/reports/REP-2026-9Z9Z") {
        return {
          ok: false,
          status: 404,
          json: async () => ({
            error: "No report found with reference ID REP-2026-9Z9Z.",
          }),
        };
      }

      if (target === "/api/reports/REP-2026-5W3N") {
        return {
          ok: false,
          status: 503,
          json: async () => ({
            error:
              "Database service is currently unavailable. Unable to retrieve report status right now.",
          }),
        };
      }

      return { ok: false, status: 500, json: async () => ({ error: "Unexpected error" }) };
    });

    vi.stubGlobal("fetch", fetchMock);

    render(
      <DemoReportsProvider>
        <ReportTracker />
      </DemoReportsProvider>
    );

    const input = screen.getByLabelText(/^reference id$/i);

    // Invalid reference ID format (must not call fetch or mix demo records)
    fireEvent.change(input, { target: { value: "invalid-ref" } });
    fireEvent.click(screen.getByRole("button", { name: /track report/i }));

    expect(await screen.findByText(/invalid reference id/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    // Valid PostgreSQL ID triggers loading state, then renders DB record & timeline
    fireEvent.change(input, { target: { value: "rep-2026-7k4m" } });
    fireEvent.click(screen.getByRole("button", { name: /track report/i }));

    expect(
      await screen.findByLabelText(/loading report status/i)
    ).toBeInTheDocument();

    resolvePendingLookup!({
      ok: true,
      status: 200,
      json: async () => ({
        report: {
          referenceId: "REP-2026-7K4M",
          category: "Streetlighting",
          locationText: "5th Cross, Malleswaram Bus Stop",
          description: "Pole light flickering near pedestrian crossing.",
          status: "IN_REVIEW",
          createdAt: "2026-12-06T03:00:00.000Z",
          updatedAt: "2026-12-06T04:15:00.000Z",
          timeline: [
            {
              id: "log-1",
              previousStatus: null,
              newStatus: "SUBMITTED",
              note: "Citizen report submitted.",
              createdAt: "2026-12-06T03:00:00.000Z",
            },
            {
              id: "log-2",
              previousStatus: "SUBMITTED",
              newStatus: "IN_REVIEW",
              note: "Assigned to electrical triage desk.",
              createdAt: "2026-12-06T04:15:00.000Z",
            },
          ],
        },
      }),
    });

    expect(await screen.findByText(/Database Record \(PostgreSQL\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Chronological Progress History/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Assigned to electrical triage desk\./i)
    ).toBeInTheDocument();

    // Unknown ID returns 404 not-found state
    fireEvent.change(input, { target: { value: "REP-2026-9Z9Z" } });
    fireEvent.click(screen.getByRole("button", { name: /track report/i }));
    expect(await screen.findByText(/no report found for/i)).toBeInTheDocument();

    // 503 database unavailable state
    fireEvent.change(input, { target: { value: "REP-2026-5W3N" } });
    fireEvent.click(screen.getByRole("button", { name: /track report/i }));
    expect(await screen.findByText(/Database Service Unavailable/i)).toBeInTheDocument();

    // Switching to Phase 1 Demo Preview displays isolated in-memory fixture labeling
    fireEvent.click(screen.getByRole("button", { name: /^phase 1 demo preview$/i }));
    expect(
      await screen.findByText(/In-Memory Demo Fixture \(Not PostgreSQL\)/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Electrical maintenance crew scheduled for relay replacement/i)
    ).toBeInTheDocument();

    vi.unstubAllGlobals();
  });

  it("requires reviewer sign-in, loads PostgreSQL reports, and updates status + timeline via PATCH", async () => {
    const initialLiveReports = [
      {
        id: "db-rep-1",
        referenceId: "REP-2026-7K4M",
        category: "Roads & Potholes",
        locationText: "12th Main Road Junction",
        description: "Deep pothole near bus stop causing traffic hazard.",
        status: "SUBMITTED",
        createdAt: "2026-12-06T04:00:00.000Z",
        updatedAt: "2026-12-06T04:00:00.000Z",
        timeline: [
          {
            id: "log-1",
            previousStatus: null,
            newStatus: "SUBMITTED",
            note: "Citizen report submitted.",
            createdAt: "2026-12-06T04:00:00.000Z",
          },
        ],
      },
    ];

    const updatedReport = {
      ...initialLiveReports[0],
      status: "IN_REVIEW",
      updatedAt: "2026-12-06T04:45:00.000Z",
      timeline: [
        ...initialLiveReports[0].timeline,
        {
          id: "log-2",
          previousStatus: "SUBMITTED",
          newStatus: "IN_REVIEW",
          note: "Verified junction location and scheduled road inspector visit.",
          createdAt: "2026-12-06T04:45:00.000Z",
        },
      ],
    };

    const fetchMock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const target = String(url);
      const method = init?.method ?? "GET";

      if (target === "/api/admin/session" && method === "GET") {
        return {
          ok: true,
          status: 200,
          json: async () => ({ authenticated: false, configured: true }),
        };
      }
      if (target === "/api/admin/session" && method === "POST") {
        const body = JSON.parse(String(init?.body ?? "{}")) as { passcode?: string };
        if (body.passcode !== "exhibition-pass") {
          return {
            ok: false,
            status: 401,
            json: async () => ({ error: "Invalid reviewer passcode." }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ authenticated: true }),
        };
      }
      if (target === "/api/reports" && method === "GET") {
        return {
          ok: true,
          status: 200,
          json: async () => ({ reports: initialLiveReports }),
        };
      }
      if (target === "/api/reports/REP-2026-7K4M" && method === "PATCH") {
        return {
          ok: true,
          status: 200,
          json: async () => ({ report: updatedReport }),
        };
      }

      return { ok: false, status: 404, json: async () => ({ error: "Not found" }) };
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<AdminDashboard />);

    // Renders reviewer sign-in card
    const passcodeInput = await screen.findByLabelText(/reviewer passcode/i);
    fireEvent.change(passcodeInput, { target: { value: "wrong-code" } });
    fireEvent.click(screen.getByRole("button", { name: /sign in to authority dashboard/i }));

    expect(await screen.findByText(/invalid reviewer passcode/i)).toBeInTheDocument();

    fireEvent.change(passcodeInput, { target: { value: "exhibition-pass" } });
    fireEvent.click(screen.getByRole("button", { name: /sign in to authority dashboard/i }));

    // Loads live report from GET /api/reports
    expect(
      await screen.findByRole("heading", { name: "REP-2026-7K4M" })
    ).toBeInTheDocument();

    // Empty note validation
    fireEvent.click(screen.getByRole("button", { name: /save update/i }));
    expect(
      await screen.findByText(/please enter a progress note \(at least 5 characters\)/i)
    ).toBeInTheDocument();

    // Save valid IN_REVIEW transition
    fireEvent.change(screen.getByLabelText(/progress note/i), {
      target: { value: "Verified junction location and scheduled road inspector visit." },
    });
    fireEvent.click(screen.getByRole("button", { name: /save update/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Saved In Review update for REP-2026-7K4M in PostgreSQL\./i)
      ).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Verified junction location and scheduled road inspector visit\./i)
    ).toBeInTheDocument();

    vi.unstubAllGlobals();
  });
});
