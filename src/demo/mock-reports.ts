import {
  REPORT_STATUS_META,
  type ReportStatusValue,
} from "@/modules/reports/schema";

export type DemoReportCategory =
  | "Streetlighting"
  | "Roads & Potholes"
  | "Water & Drainage"
  | "Sidewalks & Pedestrian"
  | "Traffic Signals & Signage"
  | "Public Parks & Utilities";

export type DemoReportStatus = ReportStatusValue;

export interface DemoTimelineEntry {
  id: string;
  status: DemoReportStatus;
  note: string;
  actor: string;
  timestamp: string;
}

export interface DemoReport {
  referenceId: string;
  description: string;
  category: DemoReportCategory;
  location: string;
  status: DemoReportStatus;
  photoName?: string;
  photoSizeLabel?: string;
  photoPreviewUrl?: string;
  createdAt: string;
  updatedAt: string;
  timeline: DemoTimelineEntry[];
}

export const INFRASTRUCTURE_CATEGORIES: readonly DemoReportCategory[] = [
  "Streetlighting",
  "Roads & Potholes",
  "Water & Drainage",
  "Sidewalks & Pedestrian",
  "Traffic Signals & Signage",
  "Public Parks & Utilities",
] as const;

export { REPORT_STATUS_META };

export const INITIAL_DEMO_REPORTS: DemoReport[] = [
  {
    referenceId: "REP-2026-1042",
    description:
      "Two consecutive LED streetlamps along the pedestrian crossing have been completely out for three nights, leaving the bus stop intersection dark after 6:30 PM.",
    category: "Streetlighting",
    location: "MG Road, near Metro Pillar 42 (Eastbound Bus Stop)",
    status: "IN_PROGRESS",
    photoName: "streetlamp_pillar42_night.jpg",
    photoSizeLabel: "1.4 MB (demo attachment)",
    createdAt: "2026-12-04T18:45:00Z",
    updatedAt: "2026-12-05T11:20:00Z",
    timeline: [
      {
        id: "tl-1042-1",
        status: "SUBMITTED",
        note: "Citizen report submitted with intersection details and night-time visibility concern.",
        actor: "Citizen Reporter",
        timestamp: "2026-12-04T18:45:00Z",
      },
      {
        id: "tl-1042-2",
        status: "IN_REVIEW",
        note: "Verified lighting circuit zone L-14 and matched to feeder pole cluster near Pillar 42.",
        actor: "Authority Reviewer",
        timestamp: "2026-12-05T09:15:00Z",
      },
      {
        id: "tl-1042-3",
        status: "IN_PROGRESS",
        note: "Electrical maintenance crew scheduled for relay replacement and luminaire inspection.",
        actor: "Authority Reviewer",
        timestamp: "2026-12-05T11:20:00Z",
      },
    ],
  },
  {
    referenceId: "REP-2026-1038",
    description:
      "Deep asphalt pothole (~45 cm wide) near the outer left lane is collecting rainwater and causing sudden braking by two-wheelers.",
    category: "Roads & Potholes",
    location: "12th Main Road, Indiranagar Junction opposite Community Library",
    status: "SUBMITTED",
    photoName: "pothole_12th_main.jpg",
    photoSizeLabel: "2.1 MB (demo attachment)",
    createdAt: "2026-12-05T14:10:00Z",
    updatedAt: "2026-12-05T14:10:00Z",
    timeline: [
      {
        id: "tl-1038-1",
        status: "SUBMITTED",
        note: "Citizen report submitted awaiting initial reviewer triage.",
        actor: "Citizen Reporter",
        timestamp: "2026-12-05T14:10:00Z",
      },
    ],
  },
  {
    referenceId: "REP-2026-1029",
    description:
      "Stormwater grate at the corner culvert is clogged with silt and dry leaves, causing water stagnation across the crosswalk during light rain.",
    category: "Water & Drainage",
    location: "4th Block Market Road & 8th Cross Corner Drain",
    status: "RESOLVED",
    createdAt: "2026-12-01T08:30:00Z",
    updatedAt: "2026-12-03T16:05:00Z",
    timeline: [
      {
        id: "tl-1029-1",
        status: "SUBMITTED",
        note: "Citizen reported blocked stormwater culvert grate.",
        actor: "Citizen Reporter",
        timestamp: "2026-12-01T08:30:00Z",
      },
      {
        id: "tl-1029-2",
        status: "IN_REVIEW",
        note: "Confirmed drainage asset segment DRN-084 and prioritized before weekend rain.",
        actor: "Authority Reviewer",
        timestamp: "2026-12-01T13:40:00Z",
      },
      {
        id: "tl-1029-3",
        status: "IN_PROGRESS",
        note: "Sanitation and desilting crew dispatched to clear grate and catch basin.",
        actor: "Authority Reviewer",
        timestamp: "2026-12-02T10:00:00Z",
      },
      {
        id: "tl-1029-4",
        status: "RESOLVED",
        note: "Silt cleared, grate reseated, and normal stormwater flow confirmed.",
        actor: "Authority Reviewer",
        timestamp: "2026-12-03T16:05:00Z",
      },
    ],
  },
  {
    referenceId: "REP-2026-1034",
    description:
      "Concrete paving slabs along the school footpath have lifted by ~6 cm due to tree root growth, creating a tripping hazard.",
    category: "Sidewalks & Pedestrian",
    location: "Parkview Avenue, outside Government High School Gate 2",
    status: "IN_REVIEW",
    createdAt: "2026-12-03T07:50:00Z",
    updatedAt: "2026-12-04T15:00:00Z",
    timeline: [
      {
        id: "tl-1034-1",
        status: "SUBMITTED",
        note: "Citizen reported uneven footpath slabs near school entrance.",
        actor: "Citizen Reporter",
        timestamp: "2026-12-03T07:50:00Z",
      },
      {
        id: "tl-1034-2",
        status: "IN_REVIEW",
        note: "Flagged for pedestrian safety assessment and root-barrier repair estimate.",
        actor: "Authority Reviewer",
        timestamp: "2026-12-04T15:00:00Z",
      },
    ],
  },
];

export function generateDemoReferenceId(existingIds: string[]): string {
  const year = new Date().getFullYear();
  const existingSet = new Set(existingIds.map((id) => id.toUpperCase()));
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const num = Math.floor(2000 + Math.random() * 7999);
    const candidate = `REP-${year}-${num}`;
    if (!existingSet.has(candidate)) {
      return candidate;
    }
  }
  return `REP-${year}-${Date.now().toString().slice(-4)}`;
}

export function formatDemoTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
