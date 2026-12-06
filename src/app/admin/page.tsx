import React, { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { DemoNotice } from "@/components/ui/demo-notice";
import { AdminDashboard } from "@/components/operations/admin-dashboard";

export default function AdminPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Overview</span>
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Authority Triage Dashboard
        </h1>
        <p className="text-sm text-slate-600">
          Sign in with your reviewer passcode to view submitted PostgreSQL reports, advance
          lifecycle statuses, and append verified progress notes.
        </p>
      </div>

      <DemoNotice
        title="Authority Triage (PostgreSQL):"
        context="Live PostgreSQL Reports require server-configured reviewer authentication (REVIEWER_PASSCODE) and persist updates via /api/reports. Phase 1 Demo Preview remains isolated in browser memory for offline demonstration."
      />

      <Suspense
        fallback={
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm text-sm text-slate-500">
            Loading authority triage dashboard...
          </div>
        }
      >
        <AdminDashboard />
      </Suspense>
    </div>
  );
}
