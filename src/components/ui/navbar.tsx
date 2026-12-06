import React from "react";
import Link from "next/link";
import { ShieldAlert, Compass, LayoutDashboard, Wrench, Search } from "lucide-react";

export function Navbar() {
  return (
    <header className="border-b border-slate-200 bg-white sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2">
              <ShieldAlert className="h-7 w-7 text-emerald-600" aria-hidden="true" />
              <div>
                <span className="font-bold text-lg text-slate-900 tracking-tight block">
                  CivicTrack
                </span>
                <span className="text-[10px] text-slate-500 font-medium uppercase tracking-wider block -mt-1">
                  Public Infrastructure Monitor
                </span>
              </div>
            </Link>
            <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
              Independent / Community Mode
            </span>
          </div>

          <nav className="flex items-center gap-1 sm:gap-2">
            <Link
              href="/"
              className="px-3 py-1.5 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-50 rounded-md transition-colors flex items-center gap-1.5"
            >
              <Compass className="h-4 w-4 text-slate-500" />
              <span>Overview</span>
            </Link>
            <Link
              href="#track"
              className="px-3 py-1.5 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-50 rounded-md transition-colors flex items-center gap-1.5"
            >
              <Search className="h-4 w-4 text-slate-500" />
              <span>Track Report</span>
            </Link>
            <Link
              href="#triage"
              className="px-3 py-1.5 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-50 rounded-md transition-colors flex items-center gap-1.5"
            >
              <LayoutDashboard className="h-4 w-4 text-slate-500" />
              <span>Admin Triage</span>
            </Link>
            <Link
              href="#field"
              className="px-3 py-1.5 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-50 rounded-md transition-colors flex items-center gap-1.5"
            >
              <Wrench className="h-4 w-4 text-slate-500" />
              <span>Field Tasks</span>
            </Link>
          </nav>
        </div>
      </div>
    </header>
  );
}
