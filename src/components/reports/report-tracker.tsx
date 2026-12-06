"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Database,
  FileText,
  Info,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Tag,
} from "lucide-react";
import { useDemoReports } from "@/demo/demo-reports-provider";
import {
  DemoReport,
  formatDemoTimestamp,
} from "@/demo/mock-reports";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  REPORT_STATUS_META,
  referenceIdParamSchema,
  type ReportStatusValue,
} from "@/modules/reports/schema";

interface LiveTimelineEntry {
  id: string;
  previousStatus: ReportStatusValue | null;
  newStatus: ReportStatusValue;
  note: string | null;
  createdAt: string;
}

interface LiveTrackedReport {
  referenceId: string;
  description: string;
  category: string;
  locationText: string;
  status: ReportStatusValue;
  createdAt: string;
  updatedAt: string;
  timeline: LiveTimelineEntry[];
}

type TrackerMode = "LIVE_DB" | "PHASE1_DEMO";

type LiveLookupState =
  | { status: "idle" }
  | { status: "loading"; referenceId: string }
  | { status: "invalid"; referenceId: string; message: string }
  | { status: "not_found"; referenceId: string; message: string }
  | { status: "unavailable"; referenceId: string; message: string }
  | { status: "error"; referenceId: string; message: string }
  | { status: "success"; report: LiveTrackedReport };

const LIFECYCLE_STEPS = [
  { key: "SUBMITTED", label: "Submitted" },
  { key: "IN_REVIEW", label: "In Review" },
  { key: "IN_PROGRESS", label: "In Progress" },
  { key: "RESOLVED", label: "Resolved" },
] as const;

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

export function ReportTracker() {
  const searchParams = useSearchParams();
  const paramRef = searchParams?.get("ref") ?? "";

  const { findReportByReferenceId } = useDemoReports();

  const [trackerMode, setTrackerMode] = useState<TrackerMode>("LIVE_DB");
  const [query, setQuery] = useState<string>(paramRef);
  const [inputError, setInputError] = useState<string | null>(null);
  const [lookupState, setLookupState] = useState<LiveLookupState>({ status: "idle" });
  const [demoSelectedRef, setDemoSelectedRef] = useState<string>("");

  const abortControllerRef = useRef<AbortController | null>(null);

  const performLiveLookup = useCallback(async (rawId: string) => {
    const trimmed = rawId.trim();
    if (!trimmed) {
      setInputError("Please enter a tracking reference ID (for example, REP-2026-7K4M).");
      setLookupState({ status: "idle" });
      return;
    }

    const parsed = referenceIdParamSchema.safeParse(trimmed);
    if (!parsed.success) {
      const validationMessage =
        parsed.error.issues[0]?.message ??
        "Invalid report reference ID format (expected REP-YYYY-XXXX).";
      setInputError(validationMessage);
      setLookupState({
        status: "invalid",
        referenceId: trimmed.toUpperCase(),
        message: validationMessage,
      });
      return;
    }

    const normalizedId = parsed.data;
    setInputError(null);
    setLookupState({ status: "loading", referenceId: normalizedId });

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const response = await fetch(`/api/reports/${encodeURIComponent(normalizedId)}`, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      });

      const payload = (await response.json().catch(() => null)) as {
        report?: LiveTrackedReport;
        error?: string;
      } | null;

      if (controller.signal.aborted) {
        return;
      }

      if (response.status === 400) {
        const message =
          payload?.error ??
          "Invalid report reference ID format (expected REP-YYYY-XXXX).";
        setInputError(message);
        setLookupState({
          status: "invalid",
          referenceId: normalizedId,
          message,
        });
        return;
      }

      if (response.status === 404) {
        setLookupState({
          status: "not_found",
          referenceId: normalizedId,
          message:
            payload?.error ??
            `No PostgreSQL report found with reference ID ${normalizedId}.`,
        });
        return;
      }

      if (response.status === 503) {
        setLookupState({
          status: "unavailable",
          referenceId: normalizedId,
          message:
            payload?.error ??
            "Database service is currently unavailable. Unable to retrieve report status right now.",
        });
        return;
      }

      if (!response.ok || !payload?.report) {
        setLookupState({
          status: "error",
          referenceId: normalizedId,
          message:
            payload?.error ??
            "Unable to retrieve report details from the server. Please try again.",
        });
        return;
      }

      setLookupState({
        status: "success",
        report: payload.report,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      setLookupState({
        status: "unavailable",
        referenceId: normalizedId,
        message:
          "Unable to reach the server to check PostgreSQL report status. Please try again.",
      });
    }
  }, []);

  useEffect(() => {
    const trimmed = paramRef.trim();
    if (trimmed) {
      const normalized = trimmed.toUpperCase();
      setTrackerMode("LIVE_DB");
      setQuery(normalized);
      void performLiveLookup(normalized);
    }

    return () => {
      abortControllerRef.current?.abort();
    };
  }, [paramRef, performLiveLookup]);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void performLiveLookup(query);
  }

  function handleClear() {
    abortControllerRef.current?.abort();
    setQuery("");
    setInputError(null);
    setLookupState({ status: "idle" });
  }

  const isSearching = lookupState.status === "loading";
  const matchedDemoFallback =
    lookupState.status === "invalid"
      ? findReportByReferenceId(lookupState.referenceId)
      : undefined;

  const activeReport =
    lookupState.status === "success" ? lookupState.report : undefined;
  const activeStepIndex = activeReport
    ? LIFECYCLE_STEPS.findIndex((s) => s.key === activeReport.status)
    : -1;

  return (
    <div className="space-y-6">
      {/* Explicit Separation Between Live PostgreSQL Tracking and Phase 1 Demo Fixtures */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTrackerMode("LIVE_DB")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              trackerMode === "LIVE_DB"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Database className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            <span>Live PostgreSQL Tracking</span>
          </button>
          <button
            type="button"
            onClick={() => setTrackerMode("PHASE1_DEMO")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              trackerMode === "PHASE1_DEMO"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Info className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
            <span>Phase 1 Demo Preview</span>
          </button>
        </div>
        <span className="text-xs text-slate-500">
          {trackerMode === "LIVE_DB"
            ? "Queries live PostgreSQL records via /api/reports/[referenceId]"
            : "Inspects isolated in-memory demonstration fixtures only"}
        </span>
      </div>

      {trackerMode === "PHASE1_DEMO" ? (
        <Phase1DemoTrackerPreview initialRef={demoSelectedRef} />
      ) : (
        <>
          {/* Live PostgreSQL Lookup Form */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-3">
            <form onSubmit={handleSubmit} noValidate className="space-y-3">
              <label
                htmlFor="track-reference-id"
                className="block text-sm font-semibold text-slate-900"
              >
                Reference ID
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search
                    className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="track-reference-id"
                    name="referenceId"
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      if (inputError) setInputError(null);
                    }}
                    placeholder="Enter reference ID (e.g., REP-2026-7K4M)"
                    aria-invalid={Boolean(inputError)}
                    aria-describedby={
                      inputError ? "track-id-error" : "track-id-hint"
                    }
                    className={`block w-full rounded-lg border bg-white pl-10 pr-3.5 py-2.5 text-sm font-mono uppercase text-slate-900 placeholder:normal-case placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                      inputError
                        ? "border-red-400 focus:ring-red-500"
                        : "border-slate-300 focus:border-emerald-600 focus:ring-emerald-600"
                    }`}
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSearching}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  {isSearching ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Tracking...</span>
                    </>
                  ) : (
                    <span>Track Report</span>
                  )}
                </button>
              </div>

              {inputError ? (
                <p id="track-id-error" role="alert" className="text-xs font-medium text-red-600">
                  {inputError}
                </p>
              ) : (
                <p id="track-id-hint" className="text-xs text-slate-500">
                  Enter the <code className="font-mono">REP-YYYY-XXXX</code> reference ID from your
                  PostgreSQL submission confirmation.
                </p>
              )}
            </form>
          </section>

          {/* Loading State */}
          {lookupState.status === "loading" && (
            <section
              aria-live="polite"
              aria-label="Loading report status"
              className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4"
            >
              <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600" aria-hidden="true" />
                <span>
                  Looking up <span className="font-mono">{lookupState.referenceId}</span> in
                  PostgreSQL...
                </span>
              </div>
              <div className="h-5 w-48 bg-slate-200 rounded" />
              <div className="h-4 w-full bg-slate-100 rounded" />
              <div className="h-4 w-3/4 bg-slate-100 rounded" />
            </section>
          )}

          {/* Initial Empty State */}
          {lookupState.status === "idle" && (
            <section className="bg-white border border-slate-200 rounded-xl p-8 text-center shadow-sm space-y-2">
              <Search className="h-8 w-8 text-slate-400 mx-auto" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                Enter a reference ID to view status
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Enter a submitted report reference ID above to fetch its live status and
                chronological activity timeline from PostgreSQL.
              </p>
            </section>
          )}

          {/* Invalid Reference Format State */}
          {lookupState.status === "invalid" && (
            <section
              role="alert"
              className="bg-white border border-red-200 rounded-xl p-8 text-center shadow-sm space-y-4"
            >
              <div className="h-11 w-11 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
                <AlertCircle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-slate-900">Invalid Reference ID</h2>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  {lookupState.message} Real PostgreSQL reference IDs use the format{" "}
                  <code className="font-mono">REP-2026-7K4M</code> (excluding ambiguous characters{" "}
                  <code className="font-mono">0</code>, <code className="font-mono">1</code>,{" "}
                  <code className="font-mono">I</code>, and <code className="font-mono">O</code>).
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleClear}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Clear Search
                </button>
                {matchedDemoFallback && (
                  <button
                    type="button"
                    onClick={() => {
                      setDemoSelectedRef(matchedDemoFallback.referenceId);
                      setTrackerMode("PHASE1_DEMO");
                    }}
                    className="px-4 py-2 rounded-lg text-sm font-semibold bg-amber-600 text-white hover:bg-amber-700 transition-colors"
                  >
                    Open in Phase 1 Demo Preview
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Not-Found State (404) */}
          {lookupState.status === "not_found" && (
            <section
              role="status"
              className="bg-white border border-slate-200 rounded-xl p-8 text-center shadow-sm space-y-4"
            >
              <div className="h-11 w-11 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
                <AlertCircle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-slate-900">
                  No report found for{" "}
                  <span className="font-mono tabular-nums">{lookupState.referenceId}</span>
                </h2>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  {lookupState.message} Double-check the characters on your submission confirmation
                  or submit a new infrastructure report.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleClear}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Clear Search
                </button>
                <Link
                  href="/report"
                  className="px-4 py-2 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                >
                  Submit a New Report
                </Link>
              </div>
            </section>
          )}

          {/* Database Unavailable (503) or Unexpected Error State */}
          {(lookupState.status === "unavailable" || lookupState.status === "error") && (
            <section
              role="alert"
              className="bg-amber-50 border border-amber-200 rounded-xl p-6 shadow-sm space-y-4"
            >
              <div className="flex items-start gap-3">
                <AlertCircle
                  className="h-5 w-5 text-amber-700 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-amber-950">
                    {lookupState.status === "unavailable"
                      ? "Database Service Unavailable"
                      : "Unable to Retrieve Report"}
                  </h2>
                  <p className="text-sm text-amber-900 leading-relaxed">{lookupState.message}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void performLiveLookup(lookupState.referenceId)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-white border border-amber-300 text-amber-950 hover:bg-amber-100 transition-colors"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry Lookup</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTrackerMode("PHASE1_DEMO")}
                  className="px-4 py-2 rounded-lg text-xs font-medium bg-amber-900/10 text-amber-950 hover:bg-amber-900/20 transition-colors"
                >
                  Inspect Phase 1 Demo Preview Instead
                </button>
              </div>
            </section>
          )}

          {/* Found PostgreSQL Report Details & Timeline */}
          {activeReport && (
            <div className="space-y-6">
              {/* Status Overview Card */}
              <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <p className="text-xs font-medium text-emerald-800">
                      Database Record (PostgreSQL)
                    </p>
                    <h2 className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                      {activeReport.referenceId}
                    </h2>
                  </div>
                  <div className="flex flex-col sm:items-end gap-1.5">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={activeReport.status} />
                      <button
                        type="button"
                        onClick={() => void performLiveLookup(activeReport.referenceId)}
                        aria-label="Refresh status from PostgreSQL"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                        <span>Refresh</span>
                      </button>
                    </div>
                    <span className="text-xs text-slate-500">
                      {REPORT_STATUS_META[activeReport.status].description}
                    </span>
                  </div>
                </div>

                {/* 4-Stage Progress Bar */}
                <div>
                  <p className="text-xs font-semibold text-slate-700 mb-3">Lifecycle Progress</p>
                  <ol className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {LIFECYCLE_STEPS.map((step, index) => {
                      const isCompleted = index < activeStepIndex;
                      const isCurrent = index === activeStepIndex;
                      return (
                        <li
                          key={step.key}
                          className={`rounded-lg border px-3 py-2.5 text-xs flex items-center gap-2 ${
                            isCurrent
                              ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold"
                              : isCompleted
                                ? "bg-slate-50 border-slate-300 text-slate-800 font-medium"
                                : "bg-white border-slate-200 text-slate-400"
                          }`}
                        >
                          {isCompleted || (isCurrent && step.key === "RESOLVED") ? (
                            <CheckCircle2
                              className="h-4 w-4 text-emerald-600 shrink-0"
                              aria-hidden="true"
                            />
                          ) : (
                            <Clock
                              className={`h-4 w-4 shrink-0 ${
                                isCurrent ? "text-emerald-600" : "text-slate-300"
                              }`}
                              aria-hidden="true"
                            />
                          )}
                          <span>{step.label}</span>
                        </li>
                      );
                    })}
                  </ol>
                </div>

                {/* Report Details */}
                <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-100 text-sm">
                  <div className="flex items-start gap-2">
                    <Tag className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Category</dt>
                      <dd className="text-slate-900 font-medium">{activeReport.category}</dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <MapPin className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Location</dt>
                      <dd className="text-slate-900 font-medium">{activeReport.locationText}</dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Calendar
                      className="h-4 w-4 text-slate-400 mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Submitted</dt>
                      <dd className="text-slate-900 font-medium tabular-nums">
                        {formatTimestamp(activeReport.createdAt)}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Clock className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Last Updated</dt>
                      <dd className="text-slate-900 font-medium tabular-nums">
                        {formatTimestamp(activeReport.updatedAt)}
                      </dd>
                    </div>
                  </div>
                  <div className="sm:col-span-2 lg:col-span-4 flex items-start gap-2 pt-2">
                    <FileText
                      className="h-4 w-4 text-slate-400 mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                    <div className="space-y-1">
                      <dt className="text-xs font-medium text-slate-500">
                        Citizen Description (Immutable Record)
                      </dt>
                      <dd className="text-slate-700 leading-relaxed">
                        {activeReport.description}
                      </dd>
                    </div>
                  </div>
                </dl>
              </section>

              {/* Chronological Progress Timeline */}
              <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-slate-900">
                    Chronological Progress History
                  </h3>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {activeReport.timeline.length}{" "}
                    {activeReport.timeline.length === 1 ? "entry" : "entries"}
                  </span>
                </div>

                {activeReport.timeline.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No activity log entries recorded yet for this report.
                  </p>
                ) : (
                  <ol className="space-y-4">
                    {activeReport.timeline.map((entry, idx) => (
                      <li
                        key={entry.id}
                        className="relative pl-6 pb-4 last:pb-0 border-l border-slate-200 ml-2"
                      >
                        <span
                          className={`absolute -left-1.5 top-1.5 h-3 w-3 rounded-full border-2 border-white ${
                            idx === activeReport.timeline.length - 1
                              ? "bg-emerald-600"
                              : "bg-slate-400"
                          }`}
                          aria-hidden="true"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <StatusBadge status={entry.newStatus} />
                            <span className="text-xs font-medium text-slate-600">
                              {entry.previousStatus
                                ? `Transitioned from ${REPORT_STATUS_META[entry.previousStatus].label}`
                                : "Initial Submission"}
                            </span>
                          </div>
                          <time className="text-xs text-slate-500 tabular-nums">
                            {formatTimestamp(entry.createdAt)}
                          </time>
                        </div>
                        {entry.note && (
                          <p className="mt-2 text-sm text-slate-700 leading-relaxed">
                            {entry.note}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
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
 * Isolated Phase 1 Demonstration Tracker Preview (strictly separated from PostgreSQL records).
 */
function Phase1DemoTrackerPreview({ initialRef }: { initialRef: string }) {
  const { reports, findReportByReferenceId } = useDemoReports();
  const [query, setQuery] = useState<string>(initialRef || (reports[0]?.referenceId ?? ""));
  const [searchedId, setSearchedId] = useState<string>(
    (initialRef || reports[0]?.referenceId || "").trim().toUpperCase()
  );

  const matchedDemo: DemoReport | undefined = searchedId
    ? findReportByReferenceId(searchedId)
    : undefined;

  function handleDemoSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearchedId(query.trim().toUpperCase());
  }

  return (
    <div className="space-y-5">
      <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-xs sm:text-sm text-amber-900">
        <strong>Demonstration Fixtures Only:</strong> These sample records live in browser memory
        and are completely separate from PostgreSQL reports.
      </div>

      <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
        <form onSubmit={handleDemoSearch} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Demo fixture reference ID"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g., REP-2026-1042"
              className="block w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm font-mono uppercase text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-600"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg text-sm font-semibold bg-slate-800 text-white hover:bg-slate-900 transition-colors whitespace-nowrap"
          >
            Preview Demo Fixture
          </button>
        </form>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500">Demo fixtures:</span>
          {reports.slice(0, 5).map((item) => (
            <button
              key={item.referenceId}
              type="button"
              onClick={() => {
                setQuery(item.referenceId);
                setSearchedId(item.referenceId);
              }}
              className={`px-2.5 py-1 rounded text-xs font-mono tabular-nums border transition-colors ${
                searchedId === item.referenceId
                  ? "bg-amber-50 border-amber-300 text-amber-900 font-semibold"
                  : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {item.referenceId}
            </button>
          ))}
        </div>
      </section>

      {matchedDemo ? (
        <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <p className="text-xs font-semibold text-amber-800">
                In-Memory Demo Fixture (Not PostgreSQL)
              </p>
              <h2 className="text-xl font-bold font-mono tabular-nums text-slate-900">
                {matchedDemo.referenceId}
              </h2>
            </div>
            <StatusBadge status={matchedDemo.status} />
          </div>
          <p className="text-xs font-medium text-slate-600">
            {matchedDemo.category} &middot; {matchedDemo.location}
          </p>
          <p className="text-sm text-slate-700 leading-relaxed">{matchedDemo.description}</p>
          <ol className="space-y-3 pt-2 border-t border-slate-100">
            {matchedDemo.timeline.map((entry) => (
              <li
                key={entry.id}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={entry.status} />
                    <span className="font-medium text-slate-600">{entry.actor}</span>
                  </div>
                  <span className="text-slate-500 tabular-nums">
                    {formatDemoTimestamp(entry.timestamp)}
                  </span>
                </div>
                <p className="text-slate-700 pt-1">{entry.note}</p>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-600">
          No in-memory demo fixture found for <span className="font-mono">{searchedId}</span>.
        </section>
      )}
    </div>
  );
}
