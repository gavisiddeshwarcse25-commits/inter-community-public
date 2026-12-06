import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { DemoNotice } from "@/components/ui/demo-notice";
import { ReportForm } from "@/components/reports/report-form";

export default function ReportPage() {
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="space-y-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Overview</span>
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Submit Infrastructure Issue Report
        </h1>
        <p className="text-sm text-slate-600">
          Report damaged streetlights, potholes, drainage blockages, or public utility hazards to
          receive a unique tracking reference ID.
        </p>
      </div>

      <DemoNotice
        title="Live Intake (PostgreSQL):"
        context="This form saves reports directly to PostgreSQL (/api/reports) and generates a REP-YYYY-XXXX reference ID for Track Report and Admin Triage. Optional photo selection remains a local browser preview only."
      />

      <ReportForm />
    </div>
  );
}
