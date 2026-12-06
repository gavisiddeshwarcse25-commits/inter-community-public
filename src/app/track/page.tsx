import React, { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { DemoNotice } from "@/components/ui/demo-notice";
import { ReportTracker } from "@/components/reports/report-tracker";

export default function TrackPage() {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="space-y-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Overview</span>
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Track Infrastructure Report
        </h1>
        <p className="text-sm text-slate-600">
          Enter your CivicTrack reference ID to inspect current resolution status and
          chronological progress history from PostgreSQL.
        </p>
      </div>

      <DemoNotice
        title="Public Tracking (PostgreSQL):"
        context="Live PostgreSQL Tracking fetches persisted citizen reports via GET /api/reports/[referenceId]. Phase 1 Demo Preview remains isolated in browser memory for offline walkthroughs."
      />

      <Suspense
        fallback={
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm text-sm text-slate-500">
            Loading report tracker...
          </div>
        }
      >
        <ReportTracker />
      </Suspense>
    </div>
  );
}
