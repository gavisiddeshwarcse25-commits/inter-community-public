"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Database,
  Info,
  KeyRound,
  Loader2,
  LogOut,
  MapPin,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Wrench,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { useDemoReports } from "@/demo/demo-reports-provider";
import {
  DemoReport,
  DemoReportStatus,
  formatDemoTimestamp,
} from "@/demo/mock-reports";
import { REPORT_STATUS_META } from "@/modules/reports/schema";
import {
  getAllowedNextStatuses,
  type AuthorityReportStatus,
} from "@/modules/operations/schema";

interface LiveReportRecord {
  id: string;
  referenceId: string;
  description: string;
  category: string;
  locationText: string;
  status: AuthorityReportStatus;
  createdAt: string;
  updatedAt: string;
  timeline: {
    id: string;
    previousStatus: AuthorityReportStatus | null;
    newStatus: AuthorityReportStatus;
    note: string | null;
    createdAt: string;
  }[];
}

type WorkspaceMode = "LIVE_DB" | "PHASE1_DEMO";
type StatusFilter = "ALL" | AuthorityReportStatus;

const STATUS_FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "SUBMITTED", label: "Submitted" },
  { value: "IN_REVIEW", label: "In Review" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "RESOLVED", label: "Resolved" },
];

function formatTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function AdminDashboard() {
  const searchParams = useSearchParams();
  const initialRef = searchParams?.get("ref")?.trim().toUpperCase() ?? "";

  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>("LIVE_DB");

  // Reviewer session state
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authenticated, setAuthenticated] = useState<boolean>(false);
  const [authConfigured, setAuthConfigured] = useState<boolean>(true);
  const [passcode, setPasscode] = useState<string>("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);

  // Live PostgreSQL state
  const [liveReports, setLiveReports] = useState<LiveReportRecord[]>([]);
  const [reportsLoading, setReportsLoading] = useState<boolean>(false);
  const [reportsError, setReportsError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedRefId, setSelectedRefId] = useState<string>(initialRef);

  const [nextStatus, setNextStatus] = useState<AuthorityReportStatus>("IN_REVIEW");
  const [progressNote, setProgressNote] = useState<string>("");
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [updateSuccess, setUpdateSuccess] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const loadLiveReports = useCallback(async () => {
    setReportsLoading(true);
    setReportsError(null);

    try {
      const response = await fetch("/api/reports", {
        method: "GET",
        cache: "no-store",
      });

      const payload = (await response.json().catch(() => null)) as {
        reports?: LiveReportRecord[];
        error?: string;
      } | null;

      if (response.status === 401) {
        setAuthenticated(false);
        setLiveReports([]);
        setAuthError("Reviewer session expired. Please sign in again.");
        setReportsLoading(false);
        return;
      }

      if (!response.ok || !Array.isArray(payload?.reports)) {
        setReportsError(
          payload?.error ?? "Unable to load reports from the PostgreSQL database."
        );
        setReportsLoading(false);
        return;
      }

      setLiveReports(payload.reports);
      setReportsLoading(false);
    } catch {
      setReportsError("Unable to reach the server to load PostgreSQL reports.");
      setReportsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function checkSession() {
      setAuthLoading(true);
      try {
        const res = await fetch("/api/admin/session", { cache: "no-store" });
        const data = (await res.json().catch(() => null)) as {
          authenticated?: boolean;
          configured?: boolean;
        } | null;
        if (!active) return;

        const isAuth = Boolean(data?.authenticated);
        setAuthenticated(isAuth);
        setAuthConfigured(data?.configured ?? true);
        setAuthLoading(false);

        if (isAuth) {
          void loadLiveReports();
        }
      } catch {
        if (!active) return;
        setAuthenticated(false);
        setAuthError("Unable to verify reviewer session status.");
        setAuthLoading(false);
      }
    }

    void checkSession();

    return () => {
      active = false;
    };
  }, [loadLiveReports]);

  async function handleSignIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthError(null);

    if (!passcode.trim()) {
      setAuthError("Please enter the reviewer passcode.");
      return;
    }

    setIsSigningIn(true);
    try {
      const response = await fetch("/api/admin/session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({ passcode }),
      });

      const payload = (await response.json().catch(() => null)) as {
        authenticated?: boolean;
        error?: string;
      } | null;

      if (!response.ok || !payload?.authenticated) {
        setAuthError(payload?.error ?? "Unable to sign in with the provided passcode.");
        setIsSigningIn(false);
        return;
      }

      setPasscode("");
      setAuthenticated(true);
      setIsSigningIn(false);
      await loadLiveReports();
    } catch {
      setAuthError("Network error while verifying reviewer passcode.");
      setIsSigningIn(false);
    }
  }

  async function handleSignOut() {
    try {
      await fetch("/api/admin/session", {
        method: "DELETE",
        headers: { "X-Requested-With": "XMLHttpRequest" },
      });
    } finally {
      setAuthenticated(false);
      setLiveReports([]);
      setSelectedRefId("");
      setUpdateSuccess(null);
      setUpdateError(null);
      setReportsError(null);
    }
  }

  const counts = useMemo(() => {
    return {
      submitted: liveReports.filter((r) => r.status === "SUBMITTED").length,
      inProgress: liveReports.filter((r) => r.status === "IN_PROGRESS").length,
      resolved: liveReports.filter((r) => r.status === "RESOLVED").length,
      inReview: liveReports.filter((r) => r.status === "IN_REVIEW").length,
    };
  }, [liveReports]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return liveReports.filter((report) => {
      if (statusFilter !== "ALL" && report.status !== statusFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        report.referenceId.toLowerCase().includes(q) ||
        report.category.toLowerCase().includes(q) ||
        report.locationText.toLowerCase().includes(q) ||
        report.description.toLowerCase().includes(q)
      );
    });
  }, [liveReports, statusFilter, searchQuery]);

  const selectedReport = useMemo(() => {
    return (
      liveReports.find((r) => r.referenceId === selectedRefId) ??
      filteredReports[0] ??
      liveReports[0]
    );
  }, [liveReports, filteredReports, selectedRefId]);

  const selectedId = selectedReport?.referenceId;
  const selectedStatus = selectedReport?.status;

  useEffect(() => {
    if (selectedId && selectedStatus) {
      const allowed = getAllowedNextStatuses(selectedStatus);
      setNextStatus(allowed[0] ?? selectedStatus);
      setProgressNote("");
      setUpdateError(null);
    }
  }, [selectedId, selectedStatus]);

  async function handleSaveUpdate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedReport) return;

    const allowedTargets = getAllowedNextStatuses(selectedReport.status);
    if (allowedTargets.length === 0) {
      setUpdateError("Resolved reports are closed and cannot transition further.");
      return;
    }

    const trimmedNote = progressNote.trim();
    if (trimmedNote.length < 5) {
      setUpdateError("Please enter a progress note (at least 5 characters) before saving.");
      setUpdateSuccess(null);
      return;
    }

    setUpdateError(null);
    setUpdateSuccess(null);
    setIsSaving(true);

    try {
      const response = await fetch(
        `/api/reports/${encodeURIComponent(selectedReport.referenceId)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "X-Requested-With": "XMLHttpRequest",
          },
          body: JSON.stringify({
            status: nextStatus,
            note: trimmedNote,
          }),
        }
      );

      const payload = (await response.json().catch(() => null)) as {
        report?: LiveReportRecord;
        error?: string;
        fieldErrors?: { status?: string; note?: string };
      } | null;

      if (response.status === 401) {
        setAuthenticated(false);
        setAuthError("Reviewer session expired. Please sign in again to save changes.");
        setIsSaving(false);
        return;
      }

      if (!response.ok || !payload?.report) {
        setUpdateError(
          payload?.fieldErrors?.note ??
            payload?.fieldErrors?.status ??
            payload?.error ??
            "Unable to save the report update."
        );
        setIsSaving(false);
        return;
      }

      const updatedRecord = payload.report;
      setLiveReports((prev) =>
        prev.map((item) =>
          item.referenceId === updatedRecord.referenceId ? updatedRecord : item
        )
      );
      setProgressNote("");
      setIsSaving(false);
      setUpdateSuccess(
        `Saved ${REPORT_STATUS_META[updatedRecord.status].label} update for ${updatedRecord.referenceId} in PostgreSQL.`
      );
    } catch {
      setUpdateError("Network error while saving update to the server.");
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Explicit Separation Between Live PostgreSQL Mode and Phase 1 Demo Fixtures */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setWorkspaceMode("LIVE_DB")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              workspaceMode === "LIVE_DB"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Database className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            <span>Live PostgreSQL Reports</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceMode("PHASE1_DEMO")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              workspaceMode === "PHASE1_DEMO"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Info className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
            <span>Phase 1 Demo Preview</span>
          </button>
        </div>

        {workspaceMode === "LIVE_DB" && authenticated && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadLiveReports()}
              disabled={reportsLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${reportsLoading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </div>

      {workspaceMode === "PHASE1_DEMO" ? (
        <Phase1DemoPreview />
      ) : authLoading ? (
        <section className="bg-white border border-slate-200 rounded-xl p-8 shadow-sm flex items-center justify-center gap-3 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" aria-hidden="true" />
          <span>Checking reviewer authentication status...</span>
        </section>
      ) : !authenticated ? (
        <section className="max-w-md mx-auto bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Authority Reviewer Sign-In</h2>
              <p className="mt-1 text-xs text-slate-600">
                Enter the server-configured reviewer passcode to inspect and update live
                PostgreSQL citizen reports.
              </p>
            </div>
          </div>

          {!authConfigured && (
            <div
              role="alert"
              className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-xs text-amber-900 flex items-start gap-2"
            >
              <AlertCircle
                className="h-4 w-4 text-amber-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                <strong>Configuration Required:</strong> <code>REVIEWER_PASSCODE</code> is not set
                in the server environment (<code>.env.local</code>). Reviewer sign-in is disabled
                until configured.
              </span>
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-xs sm:text-sm text-red-800 flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleSignIn} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="reviewer-passcode"
                className="block text-xs font-semibold text-slate-700"
              >
                Reviewer Passcode
              </label>
              <input
                id="reviewer-passcode"
                name="passcode"
                type="password"
                autoComplete="current-password"
                value={passcode}
                onChange={(e) => {
                  setPasscode(e.target.value);
                  if (authError) setAuthError(null);
                }}
                disabled={!authConfigured || isSigningIn}
                placeholder="Enter reviewer passcode"
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-50"
              />
            </div>

            <button
              type="submit"
              disabled={!authConfigured || isSigningIn}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors"
            >
              {isSigningIn ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Verifying...</span>
                </>
              ) : (
                <span>Sign In to Authority Dashboard</span>
              )}
            </button>
          </form>
        </section>
      ) : (
        <>
          {/* Summary Cards */}
          <section
            aria-label="Live report summary counts"
            className="grid grid-cols-1 sm:grid-cols-3 gap-4"
          >
            <button
              type="button"
              onClick={() =>
                setStatusFilter((prev) => (prev === "SUBMITTED" ? "ALL" : "SUBMITTED"))
              }
              className={`text-left bg-white border rounded-xl p-5 shadow-sm transition-colors ${
                statusFilter === "SUBMITTED"
                  ? "border-slate-900 ring-1 ring-slate-900"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Submitted Reports</span>
                <Clock className="h-4 w-4 text-slate-500" aria-hidden="true" />
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
                {counts.submitted}
              </p>
              <p className="mt-1 text-xs text-slate-500">Awaiting initial triage</p>
            </button>

            <button
              type="button"
              onClick={() =>
                setStatusFilter((prev) => (prev === "IN_PROGRESS" ? "ALL" : "IN_PROGRESS"))
              }
              className={`text-left bg-white border rounded-xl p-5 shadow-sm transition-colors ${
                statusFilter === "IN_PROGRESS"
                  ? "border-amber-600 ring-1 ring-amber-600"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">In-Progress Reports</span>
                <Wrench className="h-4 w-4 text-amber-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
                {counts.inProgress}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Active maintenance ({counts.inReview} in review)
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                setStatusFilter((prev) => (prev === "RESOLVED" ? "ALL" : "RESOLVED"))
              }
              className={`text-left bg-white border rounded-xl p-5 shadow-sm transition-colors ${
                statusFilter === "RESOLVED"
                  ? "border-emerald-600 ring-1 ring-emerald-600"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Resolved Reports</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
                {counts.resolved}
              </p>
              <p className="mt-1 text-xs text-slate-500">Verified &amp; closed in PostgreSQL</p>
            </button>
          </section>

          {/* Database Error Banner */}
          {reportsError && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-800 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{reportsError}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadLiveReports()}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-red-300 text-red-800 hover:bg-red-100 transition-colors"
              >
                Retry
              </button>
            </div>
          )}

          {/* Toolbar */}
          <section className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {STATUS_FILTER_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setStatusFilter(option.value)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    statusFilter === option.value
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <div className="relative flex-1 lg:max-w-xs">
              <Search
                className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Filter PostgreSQL reports by ID, category, or location"
                placeholder="Search ID, category, location..."
                className="block w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </section>

          {/* Loading State */}
          {reportsLoading ? (
            <section className="bg-white border border-slate-200 rounded-xl p-8 shadow-sm flex items-center justify-center gap-3 text-sm text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" aria-hidden="true" />
              <span>Loading reports from PostgreSQL...</span>
            </section>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Pane: Report List */}
              <section
                aria-label="Submitted reports list"
                className="lg:col-span-5 bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">PostgreSQL Report Queue</h2>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {filteredReports.length} of {liveReports.length}
                  </span>
                </div>

                {reportsError && liveReports.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <p className="text-sm font-medium text-slate-900">
                      Unable to load PostgreSQL report queue
                    </p>
                    <p className="text-xs text-slate-500">
                      Resolve the database connection notice above and retry loading reports.
                    </p>
                    <button
                      type="button"
                      onClick={() => void loadLiveReports()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-800 hover:bg-slate-200 transition-colors"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Retry</span>
                    </button>
                  </div>
                ) : liveReports.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <p className="text-sm font-medium text-slate-900">
                      No database reports submitted yet
                    </p>
                    <p className="text-xs text-slate-500">
                      Submit a real citizen report on the Report Issue page to see it appear here.
                    </p>
                    <Link
                      href="/report"
                      className="inline-flex items-center px-3 py-1.5 rounded-md text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                    >
                      Submit First Report
                    </Link>
                  </div>
                ) : filteredReports.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <p className="text-sm font-medium text-slate-900">No matching reports</p>
                    <p className="text-xs text-slate-500">
                      Try clearing your search or switching back to all statuses.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter("ALL");
                        setSearchQuery("");
                      }}
                      className="px-3 py-1.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-800 hover:bg-slate-200 transition-colors"
                    >
                      Clear Filters
                    </button>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {filteredReports.map((report) => {
                      const isSelected = selectedReport?.referenceId === report.referenceId;
                      return (
                        <li key={report.referenceId}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRefId(report.referenceId);
                              setUpdateSuccess(null);
                              setUpdateError(null);
                            }}
                            aria-current={isSelected ? "true" : undefined}
                            className={`w-full text-left p-4 transition-colors space-y-2 ${
                              isSelected ? "bg-emerald-50/70" : "hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                                {report.referenceId}
                              </span>
                              <StatusBadge status={report.status} />
                            </div>
                            <p className="text-xs font-medium text-slate-700">
                              {report.category} &middot; {report.locationText}
                            </p>
                            <p className="text-xs text-slate-500 line-clamp-2">
                              {report.description}
                            </p>
                            <p className="text-[11px] text-slate-400 tabular-nums">
                              Submitted {formatTimestamp(report.createdAt)}
                            </p>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* Right Pane: Selected Report Details & Transition Controls */}
              <section
                aria-label="Report details and review controls"
                className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6"
              >
                {!selectedReport ? (
                  <div className="py-12 text-center text-sm text-slate-500">
                    Select a database report from the queue to review details and log progress.
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100">
                      <div>
                        <p className="text-xs font-medium text-emerald-800">
                          Database Record (PostgreSQL)
                        </p>
                        <h2 className="text-xl font-bold font-mono tabular-nums text-slate-900">
                          {selectedReport.referenceId}
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {selectedReport.category} &middot; Submitted{" "}
                          {formatTimestamp(selectedReport.createdAt)}
                        </p>
                      </div>
                      <div className="flex flex-col sm:items-end gap-2">
                        <StatusBadge status={selectedReport.status} />
                        <Link
                          href={`/track?ref=${encodeURIComponent(selectedReport.referenceId)}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800"
                        >
                          <Search className="h-3 w-3" aria-hidden="true" />
                          <span>View in Public Tracker</span>
                        </Link>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                          Location
                        </h3>
                        <p className="mt-1 text-sm font-medium text-slate-900 flex items-start gap-1.5">
                          <MapPin
                            className="h-4 w-4 text-slate-400 mt-0.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{selectedReport.locationText}</span>
                        </p>
                      </div>

                      <div>
                        <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                          Citizen Description (Immutable)
                        </h3>
                        <p className="mt-1 text-sm text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                          {selectedReport.description}
                        </p>
                      </div>
                    </div>

                    {/* Status Update & Progress Note Form */}
                    <form
                      onSubmit={handleSaveUpdate}
                      noValidate
                      className="pt-5 border-t border-slate-200 space-y-4"
                    >
                      <h3 className="text-sm font-semibold text-slate-900">
                        Update Status &amp; Add Progress Note
                      </h3>

                      {updateSuccess && (
                        <div
                          role="status"
                          className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 text-xs sm:text-sm text-emerald-900 flex items-center gap-2"
                        >
                          <CheckCircle2
                            className="h-4 w-4 text-emerald-600 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{updateSuccess}</span>
                        </div>
                      )}

                      {updateError && (
                        <div
                          role="alert"
                          className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-xs sm:text-sm text-red-800 flex items-start gap-2"
                        >
                          <AlertCircle
                            className="h-4 w-4 text-red-600 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{updateError}</span>
                        </div>
                      )}

                      {getAllowedNextStatuses(selectedReport.status).length === 0 ? (
                        <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 text-xs sm:text-sm text-slate-700">
                          This report is <strong>Resolved</strong>. No further status transitions
                          are allowed.
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label
                                htmlFor="admin-status-select"
                                className="block text-xs font-semibold text-slate-700"
                              >
                                Next Allowed Status
                              </label>
                              <select
                                id="admin-status-select"
                                value={nextStatus}
                                onChange={(e) =>
                                  setNextStatus(e.target.value as AuthorityReportStatus)
                                }
                                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                              >
                                {getAllowedNextStatuses(selectedReport.status).map(
                                  (statusOption) => (
                                    <option key={statusOption} value={statusOption}>
                                      {REPORT_STATUS_META[statusOption].label}
                                    </option>
                                  )
                                )}
                              </select>
                            </div>
                          </div>

                          <div>
                            <label
                              htmlFor="admin-progress-note"
                              className="block text-xs font-semibold text-slate-700"
                            >
                              Progress Note <span className="text-red-600">*</span>
                            </label>
                            <textarea
                              id="admin-progress-note"
                              rows={3}
                              value={progressNote}
                              onChange={(e) => {
                                setProgressNote(e.target.value);
                                if (updateError) setUpdateError(null);
                              }}
                              placeholder="Record inspection findings, dispatch actions, or repair verification notes..."
                              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                            />
                          </div>

                          <div className="flex items-center justify-end">
                            <button
                              type="submit"
                              disabled={isSaving}
                              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors whitespace-nowrap"
                            >
                              {isSaving ? (
                                <>
                                  <Loader2
                                    className="h-4 w-4 animate-spin"
                                    aria-hidden="true"
                                  />
                                  <span>Saving Update...</span>
                                </>
                              ) : (
                                <>
                                  <Save className="h-4 w-4" aria-hidden="true" />
                                  <span>Save Update</span>
                                </>
                              )}
                            </button>
                          </div>
                        </>
                      )}
                    </form>

                    {/* Chronological ActivityLog Timeline */}
                    <div className="pt-5 border-t border-slate-200 space-y-3">
                      <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        Progress History ({selectedReport.timeline.length})
                      </h3>
                      <ul className="space-y-2.5">
                        {selectedReport.timeline.map((entry) => (
                          <li
                            key={entry.id}
                            className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <StatusBadge status={entry.newStatus} />
                                {entry.previousStatus && (
                                  <span className="text-slate-500">
                                    from {REPORT_STATUS_META[entry.previousStatus].label}
                                  </span>
                                )}
                              </div>
                              <span className="text-slate-500 tabular-nums">
                                {formatTimestamp(entry.createdAt)}
                              </span>
                            </div>
                            {entry.note && <p className="text-slate-700 pt-1">{entry.note}</p>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Isolated Phase 1 Demonstration Preview (strictly separated from PostgreSQL records).
 */
function Phase1DemoPreview() {
  const { reports, updateReportStatus, resetDemoData } = useDemoReports();
  const [selectedRefId, setSelectedRefId] = useState<string>(reports[0]?.referenceId ?? "");
  const [nextStatus, setNextStatus] = useState<DemoReportStatus>("IN_REVIEW");
  const [note, setNote] = useState<string>("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const selected: DemoReport | undefined =
    reports.find((r) => r.referenceId === selectedRefId) ?? reports[0];

  function handleDemoUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || note.trim().length < 5) {
      setFeedback("Enter a note (5+ chars) to test the in-memory demonstration preview.");
      return;
    }
    const updated = updateReportStatus({
      referenceId: selected.referenceId,
      status: nextStatus,
      note: note.trim(),
    });
    if (updated) {
      setNote("");
      setFeedback(`Updated in-memory demo fixture ${updated.referenceId} (not stored in PostgreSQL).`);
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-xs sm:text-sm text-amber-900 flex flex-wrap items-center justify-between gap-3">
        <span>
          <strong>Demonstration Fixtures Only:</strong> These sample records live in browser memory
          and are separate from PostgreSQL reports.
        </span>
        <button
          type="button"
          onClick={() => {
            resetDemoData();
            setFeedback("Demo fixtures reset.");
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium bg-white border border-amber-300 text-amber-900 hover:bg-amber-100"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset Demo Fixtures</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
            Demo Fixtures ({reports.length})
          </div>
          <ul className="divide-y divide-slate-100">
            {reports.map((r) => (
              <li key={r.referenceId}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRefId(r.referenceId);
                    setNextStatus(r.status);
                    setFeedback(null);
                  }}
                  className={`w-full text-left p-4 space-y-1.5 ${
                    selected?.referenceId === r.referenceId ? "bg-amber-50/60" : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {r.referenceId}
                    </span>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="text-xs text-slate-600">
                    {r.category} &middot; {r.location}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          {selected && (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-amber-800">
                    In-Memory Demo Fixture (Not PostgreSQL)
                  </span>
                  <h3 className="text-lg font-bold font-mono text-slate-900">
                    {selected.referenceId}
                  </h3>
                </div>
                <StatusBadge status={selected.status} />
              </div>
              <p className="text-sm text-slate-700">{selected.description}</p>
              <form onSubmit={handleDemoUpdate} className="space-y-3 pt-3 border-t border-slate-100">
                {feedback && (
                  <p className="text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded px-3 py-2">
                    {feedback}
                  </p>
                )}
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as DemoReportStatus)}
                  aria-label="Demo fixture status"
                  className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {(["SUBMITTED", "IN_REVIEW", "IN_PROGRESS", "RESOLVED"] as const).map((s) => (
                    <option key={s} value={s}>
                      {REPORT_STATUS_META[s].label}
                    </option>
                  ))}
                </select>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Demo note..."
                  className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-800 text-white hover:bg-slate-900"
                >
                  Update Demo Fixture
                </button>
              </form>
              <ul className="space-y-2 pt-2">
                {selected.timeline.map((t) => (
                  <li key={t.id} className="text-xs border border-slate-200 rounded p-2.5">
                    <div className="flex items-center justify-between">
                      <StatusBadge status={t.status} />
                      <span className="text-slate-500 tabular-nums">
                        {formatDemoTimestamp(t.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-700">{t.note}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
