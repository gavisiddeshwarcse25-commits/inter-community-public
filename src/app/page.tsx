import React from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, FileText, Layers, ShieldCheck, MapPin } from "lucide-react";

export default function HomePage() {
  return (
    <div className="space-y-8">
      {/* Hero / Shell Banner */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 mb-4">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Stage 01 — Application Shell & Foundation</span>
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight sm:text-4xl">
            Public Infrastructure Asset Monitoring System
          </h1>
          <p className="mt-3 text-base text-slate-600 leading-relaxed">
            An asset-centred platform connecting citizen incident reporting, asynchronous multimodal
            AI triage assistance, and verified field maintenance coordination.
          </p>
        </div>
      </section>

      {/* Core Workflow Pillars (Shell / Architecture Representation) */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Pillar 1: Citizen Reporting */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:border-slate-300 transition-all flex flex-col">
          <div className="h-10 w-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
            <MapPin className="h-5 w-5" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">1. Citizen Report Intake</h2>
          <p className="mt-2 text-sm text-slate-600 flex-1">
            Submit infrastructure issues with photos and geolocation coordinates. Receive a
            persistent reference ID for transparent tracking.
          </p>
          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Stage 05 & 06</span>
            <span className="text-blue-600">Pending Stage 02 DB</span>
          </div>
        </div>

        {/* Pillar 2: Admin Triage & AI Review */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:border-slate-300 transition-all flex flex-col">
          <div className="h-10 w-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
            <FileText className="h-5 w-5" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">2. Admin Triage & AI Review</h2>
          <p className="mt-2 text-sm text-slate-600 flex-1">
            Review citizen evidence side-by-side with advisory multimodal AI suggestions. Match
            reports to persistent physical assets.
          </p>
          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Stage 08 & 09</span>
            <span className="text-indigo-600">Human-in-the-Loop</span>
          </div>
        </div>

        {/* Pillar 3: Field Verification */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:border-slate-300 transition-all flex flex-col">
          <div className="h-10 w-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">3. Field Action & Verification</h2>
          <p className="mt-2 text-sm text-slate-600 flex-1">
            Dispatch work orders to field officers, capture post-repair photo proof, and record
            verified outcomes in the immutable asset ledger.
          </p>
          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Stage 11 & 12</span>
            <span className="text-emerald-600">Audit Provenance</span>
          </div>
        </div>
      </section>

      {/* System Architecture Guardrails Notice */}
      <section className="bg-slate-100 border border-slate-200 rounded-xl p-6 text-sm text-slate-700">
        <div className="flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-slate-500 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-semibold text-slate-900">
              Architecture Guardrails & Stage Discipline
            </h3>
            <p className="mt-1 text-slate-600">
              Per <code>AGENTS.md</code> and project specifications, no database models, migrations,
              or background queue code are scaffolded in Stage 01. Live Supabase PostgreSQL and
              pg-boss connectivity verification will take place in Stage 02.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
