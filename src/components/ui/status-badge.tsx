import React from "react";
import { CheckCircle2, Clock, Eye, Wrench } from "lucide-react";
import {
  REPORT_STATUS_META,
  type ReportStatusValue,
} from "@/modules/reports/schema";

interface StatusBadgeProps {
  status: ReportStatusValue;
}

const STATUS_ICONS: Record<ReportStatusValue, React.ComponentType<{ className?: string }>> = {
  SUBMITTED: Clock,
  IN_REVIEW: Eye,
  IN_PROGRESS: Wrench,
  RESOLVED: CheckCircle2,
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const meta = REPORT_STATUS_META[status];
  const Icon = STATUS_ICONS[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border whitespace-nowrap ${meta.badgeClasses}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
