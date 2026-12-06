import { z } from "zod";

export const REPORT_CATEGORIES = [
  "Streetlighting",
  "Roads & Potholes",
  "Water & Drainage",
  "Sidewalks & Pedestrian",
  "Traffic Signals & Signage",
  "Public Parks & Utilities",
] as const;

export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export const createReportInputSchema = z
  .object({
    category: z.enum(REPORT_CATEGORIES, {
      errorMap: () => ({ message: "Please select a supported infrastructure category." }),
    }),
    locationText: z
      .string({
        required_error: "Location is required.",
        invalid_type_error: "Location must be a text value.",
      })
      .trim()
      .min(5, "Please provide a specific street, junction, or landmark (at least 5 characters).")
      .max(200, "Location must be 200 characters or fewer."),
    description: z
      .string({
        required_error: "Issue description is required.",
        invalid_type_error: "Issue description must be a text value.",
      })
      .trim()
      .min(15, "Please describe the issue in at least 15 characters so reviewers can assess it.")
      .max(1000, "Description must be 1000 characters or fewer."),
  })
  .strict();

export type CreateReportInput = z.infer<typeof createReportInputSchema>;

export const REPORT_STATUS_VALUES = [
  "SUBMITTED",
  "IN_REVIEW",
  "IN_PROGRESS",
  "RESOLVED",
] as const;

export type ReportStatusValue = (typeof REPORT_STATUS_VALUES)[number];

export const REPORT_STATUS_META: Record<
  ReportStatusValue,
  {
    label: string;
    description: string;
    badgeClasses: string;
    dotClasses: string;
  }
> = {
  SUBMITTED: {
    label: "Submitted",
    description: "Received from citizen and awaiting reviewer triage.",
    badgeClasses: "bg-slate-100 text-slate-800 border-slate-300",
    dotClasses: "bg-slate-500",
  },
  IN_REVIEW: {
    label: "In Review",
    description: "Under evaluation by an authority reviewer.",
    badgeClasses: "bg-blue-50 text-blue-800 border-blue-200",
    dotClasses: "bg-blue-600",
  },
  IN_PROGRESS: {
    label: "In Progress",
    description: "Maintenance inspection or repair work is underway.",
    badgeClasses: "bg-amber-50 text-amber-800 border-amber-200",
    dotClasses: "bg-amber-600",
  },
  RESOLVED: {
    label: "Resolved",
    description: "Repair verified and report closed.",
    badgeClasses: "bg-emerald-50 text-emerald-800 border-emerald-200",
    dotClasses: "bg-emerald-600",
  },
};

export const REFERENCE_ID_REGEX = /^REP-\d{4}-[23456789A-HJ-NP-Z]{4}$/;

export const referenceIdParamSchema = z
  .string({
    required_error: "Reference ID is required.",
  })
  .trim()
  .toUpperCase()
  .regex(REFERENCE_ID_REGEX, "Invalid report reference ID format (expected REP-YYYY-XXXX).");
