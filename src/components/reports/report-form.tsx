"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ImagePlus,
  Loader2,
  MapPin,
  Search,
  Trash2,
} from "lucide-react";
import {
  REPORT_CATEGORIES,
  createReportInputSchema,
  type ReportStatusValue,
} from "@/modules/reports/schema";
import { StatusBadge } from "@/components/ui/status-badge";

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

interface FormErrors {
  category?: string;
  location?: string;
  description?: string;
  photo?: string;
}

interface SavedReportResponse {
  id: string;
  referenceId: string;
  category: string;
  locationText: string;
  description: string;
  status: ReportStatusValue;
  createdAt: string;
  updatedAt: string;
}

const SAMPLE_LOCATIONS = [
  "MG Road, near Metro Pillar 42",
  "12th Main Road & 4th Cross Junction",
  "Parkview Avenue outside High School Gate",
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatSavedTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function ReportForm() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [category, setCategory] = useState<string>("");
  const [location, setLocation] = useState<string>("");
  const [description, setDescription] = useState<string>("");

  const [photoName, setPhotoName] = useState<string | undefined>(undefined);
  const [photoSizeLabel, setPhotoSizeLabel] = useState<string | undefined>(undefined);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | undefined>(undefined);

  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submittedReport, setSubmittedReport] = useState<SavedReportResponse | null>(null);
  const [copiedRef, setCopiedRef] = useState<boolean>(false);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  function clearPhoto() {
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    setPhotoName(undefined);
    setPhotoSizeLabel(undefined);
    setPhotoPreviewUrl(undefined);
    setErrors((prev) => ({ ...prev, photo: undefined }));
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handlePhotoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      clearPhoto();
      setErrors((prev) => ({
        ...prev,
        photo: "Unsupported file type. Please choose a JPEG, PNG, or WebP image.",
      }));
      return;
    }

    if (file.size > MAX_PHOTO_BYTES) {
      clearPhoto();
      setErrors((prev) => ({
        ...prev,
        photo: "Image exceeds the 5 MB preview limit. Please select a smaller file.",
      }));
      return;
    }

    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
    }

    const objectUrl = URL.createObjectURL(file);
    setPhotoName(file.name);
    setPhotoSizeLabel(`${formatFileSize(file.size)} (local preview only)`);
    setPhotoPreviewUrl(objectUrl);
    setErrors((prev) => ({ ...prev, photo: undefined }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    const parsed = createReportInputSchema.safeParse({
      category: category || undefined,
      locationText: location,
      description,
    });

    if (!parsed.success) {
      const nextErrors: FormErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === "category" && !nextErrors.category) {
          nextErrors.category = issue.message;
        } else if (key === "locationText" && !nextErrors.location) {
          nextErrors.location = issue.message;
        } else if (key === "description" && !nextErrors.description) {
          nextErrors.description = issue.message;
        }
      }
      setErrors(nextErrors);
      setSubmitError("Please fix the highlighted fields before submitting your report.");
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          category: parsed.data.category,
          locationText: parsed.data.locationText,
          description: parsed.data.description,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        report?: SavedReportResponse;
        error?: string;
        fieldErrors?: {
          category?: string;
          locationText?: string;
          description?: string;
        };
      } | null;

      if (!response.ok || !payload?.report?.referenceId) {
        if (response.status === 400 && payload?.fieldErrors) {
          setErrors({
            category: payload.fieldErrors.category,
            location: payload.fieldErrors.locationText,
            description: payload.fieldErrors.description,
          });
        }

        setSubmitError(
          payload?.error ??
            "Your report could not be saved right now. Your entered details have been kept so you can retry."
        );
        setIsSubmitting(false);
        return;
      }

      setIsSubmitting(false);
      setSubmittedReport(payload.report);
    } catch {
      setIsSubmitting(false);
      setSubmitError(
        "Unable to reach the report submission service. Your entered details have been kept so you can retry."
      );
    }
  }

  function handleResetForNewReport() {
    setCategory("");
    setLocation("");
    setDescription("");
    setErrors({});
    setSubmitError(null);
    setCopiedRef(false);
    clearPhoto();
    setSubmittedReport(null);
  }

  async function handleCopyReferenceId() {
    if (!submittedReport) return;
    try {
      await navigator.clipboard.writeText(submittedReport.referenceId);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      setCopiedRef(false);
    }
  }

  if (submittedReport) {
    return (
      <section
        aria-live="polite"
        className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm space-y-6"
      >
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-emerald-800">Database Submission Saved</p>
            <h2 className="text-xl font-bold text-slate-900">
              Your infrastructure report has been saved
            </h2>
            <p className="text-sm text-slate-600">
              Save your unique reference ID below. Your report and initial submission log have been
              recorded in PostgreSQL.
            </p>
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-medium text-slate-500 block">
              Saved Reference ID
            </span>
            <span
              data-testid="submitted-reference-id"
              className="text-2xl font-bold font-mono tabular-nums text-slate-900 tracking-tight"
            >
              {submittedReport.referenceId}
            </span>
          </div>
          <button
            type="button"
            onClick={handleCopyReferenceId}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            {copiedRef ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <span>Copied ID</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <span>Copy Reference ID</span>
              </>
            )}
          </button>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-t border-slate-100 pt-5">
          <div>
            <dt className="text-xs font-medium text-slate-500">Status</dt>
            <dd className="mt-1">
              <StatusBadge status={submittedReport.status} />
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Submitted At</dt>
            <dd className="mt-1 text-slate-900 font-medium tabular-nums">
              {formatSavedTimestamp(submittedReport.createdAt)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Category</dt>
            <dd className="mt-1 text-slate-900 font-medium">{submittedReport.category}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Location</dt>
            <dd className="mt-1 text-slate-900 font-medium">{submittedReport.locationText}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs font-medium text-slate-500">Issue Description</dt>
            <dd className="mt-1 text-slate-700 leading-relaxed">{submittedReport.description}</dd>
          </div>
          {photoName && (
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium text-slate-500">
                Local Photo Preview (Not Uploaded)
              </dt>
              <dd className="mt-1 text-slate-600">
                {photoName} &middot; {photoSizeLabel}
              </dd>
            </div>
          )}
        </dl>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          <Link
            href={`/track?ref=${encodeURIComponent(submittedReport.referenceId)}`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>Track This Report</span>
          </Link>
          <button
            type="button"
            onClick={handleResetForNewReport}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <span>Submit Another Report</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm space-y-6"
    >
      {submitError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-800 flex items-start gap-2.5"
        >
          <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Category Selection */}
      <div>
        <label htmlFor="report-category" className="block text-sm font-semibold text-slate-900">
          Infrastructure Category <span className="text-red-600">*</span>
        </label>
        <p className="mt-0.5 text-xs text-slate-500">
          Choose the public asset type closest to the observed problem.
        </p>
        <select
          id="report-category"
          name="category"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            if (errors.category) setErrors((prev) => ({ ...prev, category: undefined }));
          }}
          aria-invalid={Boolean(errors.category)}
          aria-describedby={errors.category ? "report-category-error" : undefined}
          className={`mt-2 block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
            errors.category
              ? "border-red-400 focus:ring-red-500"
              : "border-slate-300 focus:border-emerald-600 focus:ring-emerald-600"
          }`}
        >
          <option value="">Select a category...</option>
          {REPORT_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        {errors.category && (
          <p id="report-category-error" className="mt-1.5 text-xs font-medium text-red-600">
            {errors.category}
          </p>
        )}
      </div>

      {/* Location Input */}
      <div>
        <label htmlFor="report-location" className="block text-sm font-semibold text-slate-900">
          Location / Nearest Landmark <span className="text-red-600">*</span>
        </label>
        <p className="mt-0.5 text-xs text-slate-500">
          Provide street name, intersection, ward, or nearest recognizable landmark.
        </p>
        <div className="relative mt-2">
          <MapPin
            className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="report-location"
            name="location"
            type="text"
            value={location}
            onChange={(e) => {
              setLocation(e.target.value);
              if (errors.location) setErrors((prev) => ({ ...prev, location: undefined }));
            }}
            placeholder="e.g., MG Road near Metro Pillar 42, Ward 18"
            aria-invalid={Boolean(errors.location)}
            aria-describedby={errors.location ? "report-location-error" : undefined}
            className={`block w-full rounded-lg border bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
              errors.location
                ? "border-red-400 focus:ring-red-500"
                : "border-slate-300 focus:border-emerald-600 focus:ring-emerald-600"
            }`}
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-500">Quick sample locations:</span>
          {SAMPLE_LOCATIONS.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setLocation(sample);
                if (errors.location) setErrors((prev) => ({ ...prev, location: undefined }));
              }}
              className="text-xs px-2 py-1 rounded bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
            >
              {sample}
            </button>
          ))}
        </div>
        {errors.location && (
          <p id="report-location-error" className="mt-1.5 text-xs font-medium text-red-600">
            {errors.location}
          </p>
        )}
      </div>

      {/* Issue Description */}
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <label
            htmlFor="report-description"
            className="block text-sm font-semibold text-slate-900"
          >
            Issue Description <span className="text-red-600">*</span>
          </label>
          <span className="text-xs text-slate-500 tabular-nums">
            {description.trim().length} / 1000
          </span>
        </div>
        <p className="mt-0.5 text-xs text-slate-500">
          Describe what is damaged or malfunctioning, how long it has persisted, and any safety
          risk.
        </p>
        <textarea
          id="report-description"
          name="description"
          rows={4}
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            if (errors.description) setErrors((prev) => ({ ...prev, description: undefined }));
          }}
          placeholder="Example: Streetlamp #14 at the bus stop has been flickering and completely unlit after 7 PM since Tuesday..."
          aria-invalid={Boolean(errors.description)}
          aria-describedby={errors.description ? "report-description-error" : undefined}
          className={`mt-2 block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
            errors.description
              ? "border-red-400 focus:ring-red-500"
              : "border-slate-300 focus:border-emerald-600 focus:ring-emerald-600"
          }`}
        />
        {errors.description && (
          <p id="report-description-error" className="mt-1.5 text-xs font-medium text-red-600">
            {errors.description}
          </p>
        )}
      </div>

      {/* Optional Photo Selection (Preview Only — No Storage Yet) */}
      <div>
        <label htmlFor="report-photo" className="block text-sm font-semibold text-slate-900">
          Optional Photo Evidence{" "}
          <span className="text-xs font-normal text-slate-500">(Optional)</span>
        </label>
        <p className="mt-0.5 text-xs text-slate-500">
          Select a JPEG, PNG, or WebP image (max 5 MB) for local browser preview. Cloud photo
          upload storage will be connected in a later phase.
        </p>

        <div className="mt-2">
          <input
            ref={fileInputRef}
            id="report-photo"
            name="photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handlePhotoChange}
            className="sr-only"
          />

          {!photoPreviewUrl ? (
            <label
              htmlFor="report-photo"
              className="flex flex-col items-center justify-center border border-dashed border-slate-300 rounded-lg px-4 py-6 text-center cursor-pointer hover:border-emerald-500 hover:bg-slate-50 transition-colors"
            >
              <ImagePlus className="h-6 w-6 text-slate-400 mb-2" aria-hidden="true" />
              <span className="text-sm font-medium text-slate-700">
                Choose a photo from your device
              </span>
              <span className="text-xs text-slate-500 mt-0.5">
                JPEG, PNG, or WebP &middot; Local preview only (not uploaded)
              </span>
            </label>
          ) : (
            <div className="border border-slate-200 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50">
              <div className="flex items-center gap-3 min-w-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoPreviewUrl}
                  alt={`Preview of selected file ${photoName ?? "attachment"}`}
                  className="h-16 w-20 object-cover rounded border border-slate-200 bg-white shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{photoName}</p>
                  <p className="text-xs text-slate-500">{photoSizeLabel}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={clearPhoto}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 transition-colors self-start sm:self-center shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Remove photo</span>
              </button>
            </div>
          )}
        </div>

        {errors.photo && (
          <p className="mt-1.5 text-xs font-medium text-red-600">{errors.photo}</p>
        )}
      </div>

      {/* Submit Actions */}
      <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          Saves the report to PostgreSQL and generates a unique tracking ID.
        </p>
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 whitespace-nowrap"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Submitting Report...</span>
            </>
          ) : (
            <span>Submit Report</span>
          )}
        </button>
      </div>
    </form>
  );
}
