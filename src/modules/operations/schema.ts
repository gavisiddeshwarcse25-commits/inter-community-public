import { z } from "zod";
import {
  REPORT_STATUS_VALUES,
  referenceIdParamSchema,
} from "@/modules/reports/schema";

export { REPORT_STATUS_VALUES, referenceIdParamSchema };

export type AuthorityReportStatus = (typeof REPORT_STATUS_VALUES)[number];

export const ALLOWED_STATUS_TRANSITIONS: Record<
  AuthorityReportStatus,
  readonly AuthorityReportStatus[]
> = {
  SUBMITTED: ["IN_REVIEW"],
  IN_REVIEW: ["IN_PROGRESS"],
  IN_PROGRESS: ["RESOLVED"],
  RESOLVED: [],
};

export function getAllowedNextStatuses(
  currentStatus: AuthorityReportStatus
): readonly AuthorityReportStatus[] {
  return ALLOWED_STATUS_TRANSITIONS[currentStatus];
}

export const listReportsQuerySchema = z
  .object({
    status: z
      .enum(REPORT_STATUS_VALUES, {
        errorMap: () => ({
          message: "Status filter must be SUBMITTED, IN_REVIEW, IN_PROGRESS, or RESOLVED.",
        }),
      })
      .optional(),
  })
  .strict();

export const updateReportStatusSchema = z
  .object({
    status: z.enum(REPORT_STATUS_VALUES, {
      errorMap: () => ({
        message: "Target status must be SUBMITTED, IN_REVIEW, IN_PROGRESS, or RESOLVED.",
      }),
    }),
    note: z
      .string({
        required_error: "Progress note is required.",
        invalid_type_error: "Progress note must be a text value.",
      })
      .trim()
      .min(5, "Progress note must be at least 5 characters.")
      .max(1000, "Progress note must be 1000 characters or fewer."),
  })
  .strict();

export type ListReportsQuery = z.infer<typeof listReportsQuerySchema>;
export type UpdateReportStatusInput = z.infer<typeof updateReportStatusSchema>;
