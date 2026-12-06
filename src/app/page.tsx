import React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  FileText,
  MapPin,
  Search,
  ShieldCheck,
} from "lucide-react";
import { DemoNotice } from "@/components/ui/demo-notice";

export default function HomePage() {
  return (
    <div className="space-y-8">
      <DemoNotice
        title="Independent / Community Mode:"
        context="CivicTrack is an assistive civic-tech prototype with no official government endorsement. Citizen reporting, authority triage, and reference tracking connect to PostgreSQL when configured, with isolated Phase 1 Demo Preview modes available in /track and /admin."
      />

      {/* Hero Banner */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800 mb-3">
            <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <span>Exhibition MVP — End-to-End Citizen &amp; Authority Workflow</span>
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight sm:text-4xl text-balance">
            Public Infrastructure Asset Monitoring System
          </h1>
          <p className="mt-3 text-base text-slate-600 leading-relaxed">
            An asset-centred platform connecting citizen incident reporting, human-reviewed
            authority triage, and public reference tracking backed by an immutable activity log.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href="/report"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 whitespace-nowrap"
            >
              <span>Report an Issue</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/track"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 whitespace-nowrap"
            >
              <Search className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span>Track Report</span>
            </Link>
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 whitespace-nowrap"
            >
              <FileText className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span>Authority Dashboard</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Core Workflow Pillars */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Pillar 1: Citizen Reporting */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:border-slate-300 transition-colors flex flex-col">
          <div className="h-10 w-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
            <MapPin className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">1. Citizen Report Intake</h2>
          <p className="mt-2 text-sm text-slate-600 flex-1">
            Submit infrastructure issues with a category, location details, and optional local photo
            preview. Persists via <code className="font-mono text-xs">POST /api/reports</code> and
            issues a unique <code className="font-mono text-xs">REP-YYYY-XXXX</code> reference ID.
          </p>
          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-medium">
            <span className="text-slate-500">Citizen Workflow</span>
            <Link
              href="/report"
              className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-semibold"
            >
              <span>Open Report Form</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Pillar 2: Authority Triage */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:border-slate-300 transition-colors flex flex-col">
          <div className="h-10 w-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">2. Authority Triage Dashboard</h2>
          <p className="mt-2 text-sm text-slate-600 flex-1">
            Authenticated reviewers inspect PostgreSQL reports, advance lifecycle statuses
            (Submitted &rarr; In Review &rarr; In Progress &rarr; Resolved), and append verified
            progress notes.
          </p>
          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-medium">
            <span className="text-slate-500">Reviewer Workflow</span>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-semibold"
            >
              <span>Open Dashboard</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Pillar 3: Public Reference Tracking */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:border-slate-300 transition-colors flex flex-col">
          <div className="h-10 w-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
            <Search className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">3. Citizen Reference Tracking</h2>
          <p className="mt-2 text-sm text-slate-600 flex-1">
            Look up any saved report by its <code className="font-mono text-xs">REP-YYYY-XXXX</code>{" "}
            reference ID to view live PostgreSQL status and chronological progress history.
          </p>
          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-medium">
            <span className="text-slate-500">Public Transparency</span>
            <Link
              href="/track"
              className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-semibold"
            >
              <span>Track a Report</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* Architecture Guardrails & Exhibition Scope */}
      <section className="bg-slate-100 border border-slate-200 rounded-xl p-6 text-sm text-slate-700">
        <div className="flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h3 className="font-semibold text-slate-900">
              Architecture Guardrails &amp; Exhibition Scope
            </h3>
            <p className="mt-1 text-slate-600 leading-relaxed">
              Citizen reports, authority status transitions, and activity logs persist in
              PostgreSQL via Prisma when <code className="font-mono text-xs">DATABASE_URL</code> is
              configured, and fail safely with HTTP 503 if unconfigured. Isolated{" "}
              <strong>Phase 1 Demo Preview</strong> tabs remain separate inside{" "}
              <Link href="/track" className="underline hover:text-slate-900">
                Track Report
              </Link>{" "}
              and{" "}
              <Link href="/admin" className="underline hover:text-slate-900">
                Admin Triage
              </Link>{" "}
              so demonstration fixtures are never mixed with database records. Photo upload storage
              and advisory AI triage are not enabled in this exhibition build.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
