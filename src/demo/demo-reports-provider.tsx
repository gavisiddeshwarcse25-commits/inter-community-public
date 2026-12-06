"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import {
  DemoReport,
  DemoReportCategory,
  DemoReportStatus,
  INITIAL_DEMO_REPORTS,
  generateDemoReferenceId,
} from "./mock-reports";

export interface CreateDemoReportInput {
  description: string;
  category: DemoReportCategory;
  location: string;
  photoName?: string;
  photoSizeLabel?: string;
  photoPreviewUrl?: string;
}

export interface UpdateDemoReportInput {
  referenceId: string;
  status: DemoReportStatus;
  note: string;
}

interface DemoReportsContextValue {
  reports: DemoReport[];
  createReport: (input: CreateDemoReportInput) => DemoReport;
  updateReportStatus: (input: UpdateDemoReportInput) => DemoReport | null;
  findReportByReferenceId: (referenceId: string) => DemoReport | undefined;
  resetDemoData: () => void;
}

const DemoReportsContext = createContext<DemoReportsContextValue | null>(null);

export function DemoReportsProvider({ children }: { children: React.ReactNode }) {
  const [reports, setReports] = useState<DemoReport[]>(INITIAL_DEMO_REPORTS);

  const createReport = useCallback(
    (input: CreateDemoReportInput): DemoReport => {
      const now = new Date().toISOString();
      const referenceId = generateDemoReferenceId(reports.map((r) => r.referenceId));
      const newReport: DemoReport = {
        referenceId,
        description: input.description.trim(),
        category: input.category,
        location: input.location.trim(),
        status: "SUBMITTED",
        photoName: input.photoName,
        photoSizeLabel: input.photoSizeLabel,
        photoPreviewUrl: input.photoPreviewUrl,
        createdAt: now,
        updatedAt: now,
        timeline: [
          {
            id: `tl-${referenceId}-1`,
            status: "SUBMITTED",
            note: "Citizen report submitted via demonstration intake form.",
            actor: "Citizen Reporter",
            timestamp: now,
          },
        ],
      };

      setReports((prev) => [newReport, ...prev]);
      return newReport;
    },
    [reports]
  );

  const updateReportStatus = useCallback(
    (input: UpdateDemoReportInput): DemoReport | null => {
      const normalizedId = input.referenceId.trim().toUpperCase();
      const now = new Date().toISOString();
      let updatedReport: DemoReport | null = null;

      setReports((prev) =>
        prev.map((report) => {
          if (report.referenceId.toUpperCase() !== normalizedId) {
            return report;
          }
          const nextEntry = {
            id: `tl-${report.referenceId}-${report.timeline.length + 1}`,
            status: input.status,
            note: input.note.trim(),
            actor: "Authority Reviewer (Demo)",
            timestamp: now,
          };
          updatedReport = {
            ...report,
            status: input.status,
            updatedAt: now,
            timeline: [...report.timeline, nextEntry],
          };
          return updatedReport;
        })
      );

      return updatedReport;
    },
    []
  );

  const findReportByReferenceId = useCallback(
    (referenceId: string): DemoReport | undefined => {
      const normalized = referenceId.trim().toUpperCase();
      if (!normalized) return undefined;
      return reports.find((r) => r.referenceId.toUpperCase() === normalized);
    },
    [reports]
  );

  const resetDemoData = useCallback(() => {
    setReports(INITIAL_DEMO_REPORTS);
  }, []);

  const value = useMemo<DemoReportsContextValue>(
    () => ({
      reports,
      createReport,
      updateReportStatus,
      findReportByReferenceId,
      resetDemoData,
    }),
    [reports, createReport, updateReportStatus, findReportByReferenceId, resetDemoData]
  );

  return <DemoReportsContext.Provider value={value}>{children}</DemoReportsContext.Provider>;
}

export function useDemoReports(): DemoReportsContextValue {
  const ctx = useContext(DemoReportsContext);
  if (ctx) {
    return ctx;
  }

  // Safe fallback for isolated unit tests rendering components outside RootLayout
  return {
    reports: INITIAL_DEMO_REPORTS,
    createReport: (input) => {
      const now = new Date().toISOString();
      const referenceId = generateDemoReferenceId(INITIAL_DEMO_REPORTS.map((r) => r.referenceId));
      return {
        referenceId,
        description: input.description.trim(),
        category: input.category,
        location: input.location.trim(),
        status: "SUBMITTED",
        photoName: input.photoName,
        photoSizeLabel: input.photoSizeLabel,
        photoPreviewUrl: input.photoPreviewUrl,
        createdAt: now,
        updatedAt: now,
        timeline: [
          {
            id: `tl-${referenceId}-1`,
            status: "SUBMITTED",
            note: "Citizen report submitted via demonstration intake form.",
            actor: "Citizen Reporter",
            timestamp: now,
          },
        ],
      };
    },
    updateReportStatus: () => null,
    findReportByReferenceId: (id) =>
      INITIAL_DEMO_REPORTS.find((r) => r.referenceId.toUpperCase() === id.trim().toUpperCase()),
    resetDemoData: () => {},
  };
}
