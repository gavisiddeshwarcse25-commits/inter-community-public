import React from "react";
import { Info } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white py-6 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
            <span>
              <strong>CivicTrack</strong> is an assistive civic-tech platform for infrastructure
              asset monitoring. This deployment operates in <em>Independent / Community Mode</em>{" "}
              without claims of official government endorsement.
            </span>
          </div>
          <div>
            <span>Semester Project Prototype &bull; Homingo Hack Days 2026</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
