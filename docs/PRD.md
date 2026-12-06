# Product Requirements Document (PRD)
**Public Infrastructure Asset Monitoring, Management & Accountability Platform**

- **Version:** 2.4 — Final Streamlined & Consistent Baseline
- **Date:** 26 November 2026
- **Status:** Discovery & Planning Baseline (Approved Stack & Post-Submission AI Architecture)
- **Product Stage:** Semester Prototype + Homingo Hack Days (21 Nov – 06 Dec 2026)
- **Operating Context:** Assistive civic-tech platform for public asset lifecycle tracking and maintenance coordination. No claim of official government partnership or authority endorsement unless documented.

---

## 1. Executive Summary
The platform is a unified, asset-centred system for recording public infrastructure, receiving citizen reports, coordinating maintenance workflows, verifying completion through photo evidence, and maintaining auditable asset histories.

The persistent infrastructure asset (e.g., streetlamp, road segment, drainage culvert)—not an isolated complaint ticket—is the central record. Reports, issues, work orders, evidence, and maintenance history link back to that asset over time.

### Core Roles:
1. **Citizens:** Submit infrastructure incident reports with descriptions, geolocation, and photographs; receive unique tracking reference IDs; track status transparently.
2. **Administrators:** Triage citizen reports, review AI-generated suggestions side-by-side with original submissions, match reports to assets, identify and link duplicates, establish formal issues, assign work orders, and verify completion evidence.
3. **Field Officers:** Access assigned work orders on mobile/desktop, update status from dispatch to completion, and submit completion photographic evidence and notes.

### Post-Submission Multimodal AI Workflow:
After a report is successfully validated and persisted in the database, an asynchronous multimodal AI workflow analyses the citizen's written text and attached photographs. It produces structured suggestions (summary, likely category, observed physical conditions, missing information, inconsistency flags) for authorized administrators. AI does **not** decide, assign, prioritize, or close issues autonomously. Human review is mandatory. The AI integration is decoupled behind an abstract provider adapter to allow selecting currently supported multimodal models upon implementation.

---

## 2. Product Principles & Boundaries

1. **Asset-Centred:** Infrastructure assets have persistent identities, spatial coordinates, and cumulative lifecycles.
2. **Distinct Relational Entities:** Assets, Reports, Issues, Work Orders, and Evidence are separate, relationally linked entities.
3. **Immutability of Original Citizen Input:** Multiple reports can be linked to one issue. Original report descriptions and photographs remain unedited and canonical; AI never overwrites them.
4. **Mandatory Human Verification:** Humans decide report acceptance, categorization, severity, officer assignment, deadlines, repair verification, and case closure.
5. **Decoupled Asynchronous Intelligence:** AI processing is post-submission and non-blocking. Report submission and tracking must function even if AI is disabled, slow, or offline.
6. **No False Official Claims:** Clear labels differentiate community/independent data from verified official records. No claims of official government status or guaranteed municipal action.
7. **Least Privilege & Evidence Protection:** Uploaded images and sensitive details are stored privately and accessed via short-lived authenticated URLs.
8. **Pre-Implementation Verification Before Data Scaffolding:** Basic application shell setup (**Stage 01**) may occur, but no database schema, migrations, or queue feature code may be scaffolded until connectivity and compatibility between Prisma, Supabase PostgreSQL, and `pg-boss` are verified (**Stage 02**).

---

## 3. Product Scope Breakdown

```
+---------------------------------------------------------------------------------------------------+
|                                       SCOPE BOUNDARIES                                            |
+----------------------------------+----------------------------------+-----------------------------+
|    SEMESTER / HACKATHON MVP      |     OPTIONAL ENHANCEMENTS        |     LONG-TERM / FUTURE      |
|         (Must Build Now)         |        (Should / Stretch)        |       (Out of Scope)        |
+----------------------------------+----------------------------------+-----------------------------+
| 1. Citizen auth & role access    | 1. Citizen feedback/dispute on   | 1. Authorised government    |
| 2. Seeded asset registry (IDs,   |    closure                       |    integration APIs         |
|    coordinates, categories)      | 2. Interactive Leaflet map with  | 2. Multi-town tenancy       |
| 3. Citizen report submission     |    clustered report pins         | 3. Autonomous AI decisions, |
|    (text + geolocation + photos) | 3. Department directory & filter |    auto-assignment or RAG   |
| 4. Unique tracking reference IDs | 4. Summary KPI count badges      | 4. Automated contractor     |
| 5. Private photo upload handling | 5. Evidence-backed extension     |    billing / procurement    |
|    with orphan cleanup recovery  |    requests                      | 5. IoT hardware telemetry   |
| 6. Reliable asynchronous AI      |                                  | 6. Public leaderboard /     |
|    pipeline (`ai_jobs` outbox,   |                                  |    authority scorecards     |
|    idempotency keys, sweeper)    |                                  | 7. Citizen live chat bot    |
| 7. Structured AI suggestions     |                                  | 8. Multilingual AI          |
| 8. Admin triage & AI review UI   |                                  |    (e.g., Kannada)          |
|    (accept / edit / reject)      |                                  |                             |
| 9. Manual report deduplication   |                                  |                             |
|    and asset linking             |                                  |                             |
| 10. Issue & Work Order lifecycle |                                  |                             |
| 11. Field Officer task queue &   |                                  |                             |
|     completion evidence upload   |                                  |                             |
| 12. Admin completion review &    |                                  |                             |
|     verification/rework flow     |                                  |                             |
| 13. Immutable activity audit log |                                  |                             |
+----------------------------------+----------------------------------+-----------------------------+
```

---

## 4. End-to-End Workflow Specification

### 4.1 Asset Registration & Seeding (Stage 04)
1. Administrators create or seed infrastructure assets with unique codes (e.g., `AST-LMP-0101`), category, coordinates, and maintenance metadata.
2. Asset lifecycle history maintains cumulative records of all associated reports, work orders, and inspections.

### 4.2 Citizen Report Intake & Post-Submission AI Workflow (Stage 05, Stage 07 & Stage 08)
```
[Citizen Input]
  │  (Text Description + Location Coordinates + 1-5 Photos)
  ▼
[Synchronous API Gateway / Route Handler]
  │
  ├─ 1. Validate payload via Zod (MIME type, file size bounds, length)
  ├─ 2. Upload photo buffers to Supabase Storage (private bucket)
  │
  ├─ 3. Atomic Database Transaction (Single Prisma Transaction):
  │      - Persist Report record
  │      - Persist Evidence records
  │      - Insert initial ActivityLog event
  │      - Insert application Outbox record in `ai_jobs` (status: PENDING_DISPATCH)
  │      - [Failure Recovery]: If DB transaction aborts after upload, execute immediate
  │        compensating deletion of uploaded storage objects (failsafe orphan sweeper cleans leaks)
  │
  ├─ 4. Immediate Queue Dispatch (Post-Commit Step):
  │      - Attempt immediate dispatch of `ANALYZE_REPORT_JOB` to pg-boss with stable logical
  │        idempotency key `ai-report-${reportId}`
  │      - On dispatch success: update `ai_jobs.status` to ENQUEUED
  │      - On dispatch failure/process exit: `ai_jobs` remains PENDING_DISPATCH; the Outbox Recovery
  │        Sweeper (Stage 07) detects it and safely dispatches it on next cycle
  │
  ├─ 5. Return HTTP 201 Created with tracking reference ID (e.g., "REP-2026-X8K9")
  │
  ▼
[Citizen Confirmation UI] ── Displays reference ID & tracker immediately (<1.5s)
  │
  │ (Asynchronous Background Execution — At-least-once Delivery)
  ▼
[pg-boss Background Worker (Stage 07 & 08)]
  │
  ├─ 1. Dequeue job, claim lease, update application `ai_jobs` table (`PROCESSING`)
  ├─ 2. Idempotency Check: Verify in `ai_analyses` that this logical job has not completed
  ├─ 3. Fetch authenticated private photo buffers/signed URLs from Supabase Storage
  ├─ 4. Assemble versioned system prompt + citizen text + multimodal image parts
  ├─ 5. Invoke Abstract AI Provider Adapter (Gemini API with verified multimodal model)
  │      using structured JSON Schema output mode
  │
  ├──► [On Valid Response]:
  │      - Validate payload against Zod `AiAnalysisOutputSchema`
  │      - Persist record to `ai_analyses` table (summary, category, observations, flags)
  │      - Update application `ai_jobs` record to `COMPLETED`
  │      - Emit `AI_ANALYSIS_COMPLETED` audit event
  │
  └──► [On Error / Timeout / Schema Violation]:
         - Log safe error in `ai_jobs`, increment retry attempt counter (up to bounded limit)
         - If exhausted, mark `ai_jobs` as `FAILED`
         - Original report remains active, submitted, and fully accessible in Admin UI
```

### 4.3 Administrator Triage & AI Review Workflow (Stage 09 & Stage 10)
1. Admin opens the Triage Cockpit for a submitted report.
2. System displays original citizen text and photo gallery side-by-side with the AI Analysis card.
3. Admin reviews AI suggestions:
   - Accept suggestion (populates issue draft).
   - Edit suggestion (modifies category or summary before saving).
   - Reject suggestion (dismisses AI recommendation).
4. System records the admin's decision in `ai_analysis_reviews` with reviewer ID and timestamp.
5. Admin links the report to an Asset, checks for duplicates, creates a formal Issue, and assigns a Work Order to a Field Officer.

### 4.4 Field Execution & Verification Workflow (Stage 11 & Stage 12)
1. Field Officer views assigned tasks on mobile or desktop.
2. Officer transitions status: `ACKNOWLEDGED` $\rightarrow$ `IN_PROGRESS`.
3. Upon repair completion, Officer uploads after-repair completion photograph(s) and operational notes.
4. Work Order transitions to `PENDING_VERIFICATION`.
5. Administrator inspects before (citizen) and after (field officer) evidence:
   - **Verified & Approved:** Issue and Report marked `RESOLVED`; added to Asset maintenance ledger.
   - **Rework Required:** Returned to Field Officer with feedback; status set to `REWORK_REQUIRED`.

---

## 5. Dedicated AI Requirements Specification

| Req ID | Priority | Requirement Description |
| :--- | :--- | :--- |
| **AI-001** | **Must** | **Trigger:** AI analysis must be triggered asynchronously only *after* the citizen report, evidence, activity log, and `ai_jobs` outbox record are committed atomically in the database. |
| **AI-002** | **Must** | **Dual Input Analysis:** The AI worker must analyze both the citizen's text description and the uploaded photographs together in a single multimodal evaluation context. |
| **AI-003** | **Must** | **Photo Upload Limits:** The system must support analyzing multiple attached photographs per report, up to a configurable cap (default 1 to 5 photos). |
| **AI-004** | **Must** | **Language Scope:** First-version AI prompts and structured outputs must operate in English. |
| **AI-005** | **Must** | **Structured Output Contract:** The model output must strictly conform to a defined schema including: concise summary, suggested category, observed physical conditions, description-extracted details, evidence-consistency check, missing information flags, and uncertainty/human-review indicators. |
| **AI-006** | **Must** | **Runtime Schema Validation:** All model outputs must be validated at runtime against a Zod schema before database insertion. Malformed payloads must be rejected and logged safely. |
| **AI-007** | **Must** | **Separate Persistence:** AI analysis results must be persisted in a dedicated `ai_analyses` table with foreign key linkage to the report. Original citizen report text and evidence records must never be modified or overwritten by AI. |
| **AI-008** | **Must** | **Provenance & Versioning:** Every AI analysis record must store the abstract provider/model identifier (dynamically resolved to the supported model endpoint), prompt template version, processing duration (ms), attempt number, and token usage metadata. |
| **AI-009** | **Must** | **Mandatory Human Review:** An authorized administrator must explicitly review AI suggestions with granular controls to accept, edit, or reject each suggested field. |
| **AI-010** | **Must** | **Zero Autonomous Decisions:** The AI subsystem is strictly prohibited from altering report statuses, setting official severity, assigning field officers, dispatching work orders, or verifying repairs. |
| **AI-011** | **Must** | **Decoupled Failure Isolation:** Any AI provider failure, timeout, or rate-limit error must never block citizen report submission, tracking lookup, or manual administrative review. |
| **AI-012** | **Must** | **At-Least-Once Delivery & Idempotency:** The application outbox (`ai_jobs`) combined with an Outbox Recovery Sweeper provides at-least-once job delivery under normal operational conditions (database accessible, active worker). All dispatches must use a stable logical job key (`ai-report-${reportId}`) to prevent duplicate queue jobs, and worker executions must check `ai_analyses` to guarantee an attempt is never executed twice. |
| **AI-013** | **Must** | **Untrusted Content Sanitization:** Citizen text and images must be treated as untrusted inputs. Prompts must be defensively constructed to prevent prompt injection from executing instructions or leaking system instructions. |
| **AI-014** | **Must** | **Zero Model Privileges:** The AI model must not be provisioned with database credentials, internal system tools, or API write privileges. |
| **AI-015** | **Must** | **Protected Image Access:** Photographs sent to the AI service must be accessed via secure server-side buffers or short-lived signed URLs from Supabase Storage; no public permanent URLs may be generated. |
| **AI-016** | **Should** | **Review Auditability:** Administrator disposition (accepted, edited, rejected) of AI suggestions must be recorded in `ai_analysis_reviews` to track AI suggestion accuracy over time. |
| **AI-017** | **Later** | **Advanced AI Capabilities:** Multilingual processing (Kannada), RAG knowledge-base queries, predictive asset degradation models, and autonomous duplicate image clustering are deferred to future stages. |

---

## 6. Functional Requirements (Core Platform)

### Identity & Access Control
- **FR-001 [Must]:** Authenticate users and associate each account with an authorized role (`CITIZEN`, `ADMIN`, `FIELD_OFFICER`).
- **FR-002 [Must]:** Public self-registration grants citizen role only. Administrative and Field Officer accounts must be provisioned or promoted by authorized admins.
- **FR-003 [Must]:** Enforce role- and record-level permissions on API route handlers and server actions.
- **FR-004 [Must]:** Maintain audit logging for all privileged access and role changes.

### Asset Management
- **FR-005 [Must]:** Maintain persistent, unique asset codes (e.g., `AST-LMP-0492`) for each infrastructure asset.
- **FR-006 [Must]:** Record asset category (roadway, streetlighting, water/drainage, parks), coordinates, status, and metadata.
- **FR-007 [Must]:** Maintain an immutable asset lifecycle history linking historical reports, work orders, inspections, and verified evidence.
- **FR-008 [Should]:** Interactive map showing asset markers with status filters.

### Citizen Reporting & Evidence Intake
- **FR-009 [Must]:** Allow citizens to submit incident reports with text description, location coordinates, address text, and multiple photographs.
- **FR-010 [Must]:** Validate report inputs and uploaded files (file size, MIME types JPEG/PNG/WebP, magic byte verification).
- **FR-011 [Must]:** Implement atomic ingestion and storage upload compensation: create report, evidence, activity log, and `ai_jobs` outbox record in one atomic transaction; execute compensating deletion of uploaded files if the transaction fails.
- **FR-012 [Must]:** Issue an immutable, human-readable Tracking Reference ID (e.g., `REP-2026-X8K9`).
- **FR-013 [Must]:** Provide a public tracking view allowing citizens to check the lifecycle status of their report via reference ID.

### Operations, Maintenance & Verification
- **FR-014 [Must]:** Admin triage inbox to review incoming reports, assess AI suggestions, and confirm classification.
- **FR-015 [Must]:** Ability for admins to link reports to existing physical assets and associate multiple reports with a single Issue.
- **FR-016 [Must]:** Ability for admins to create Work Orders with assigned priority and dispatch them to Field Officers.
- **FR-017 [Must]:** Field Officer task queue with status progression (`DISPATCHED` $\rightarrow$ `IN_PROGRESS` $\rightarrow$ `PENDING_VERIFICATION`).
- **FR-018 [Must]:** Mandatory submission of photographic completion evidence and notes by Field Officers.
- **FR-019 [Must]:** Admin verification workflow to accept and close the issue or return for rework with required notes.
- **FR-020 [Must]:** Append-only activity log auditing all state transitions, user IDs, and timestamps.
