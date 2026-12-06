import React from "react";
import { Info } from "lucide-react";

interface DemoNoticeProps {
  title?: string;
  context?: string;
}

export function DemoNotice({
  title = "Exhibition Prototype Notice:",
  context = "Reports and status updates persist in PostgreSQL when configured, with isolated Phase 1 Demo Preview modes available for offline exhibition walkthroughs.",
}: DemoNoticeProps) {
  return (
    <div
      role="status"
      className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-xs sm:text-sm text-amber-900 flex items-start gap-2.5"
    >
      <Info className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
      <div>
        <span className="font-semibold">{title}</span>{" "}
        <span className="text-amber-800">{context}</span>
      </div>
    </div>
  );
}
