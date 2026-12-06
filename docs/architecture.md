# System Architecture Specification
**Project:** Public Infrastructure Asset Monitoring System  
**Pattern:** Modular Monolith  
**Tech Stack:** Next.js (App Router, TypeScript) + PostgreSQL (Supabase) + Prisma ORM + pg-boss + Gemini API (abstract multimodal integration) + Supabase Storage + Leaflet

---

## 1. High-Level Architecture Overview

The system is architected as a **Modular Monolith**. All core domain logic resides within a single codebase for maintainability, unified type safety, and operational simplicity, while maintaining strict separation of concerns across domain boundaries.

```
+-------------------------------------------------------------------------------------------------------+
|                                        APPLICATION MONOLITH                                          |
|                                                                                                       |
|  +-----------------------------+  +-------------------------------+  +-----------------------------+  |
|  |       Citizen Web App       |  |      Admin Triage Console     |  |    Field Officer Mobile     |  |
|  | - Incident Report Intake    |  | - Dual Triage Cockpit         |  | - Work Order Dispatch Queue |  |
|  | - Public Reference Tracking |  | - AI Suggestion Review Cards  |  | - In-Field Status Updates   |  |
|  | - Photo Upload Client       |  | - Duplicate Linker & Asset Map|  | - Post-Repair Evidence Form |  |
|  +--------------+--------------+  +---------------+---------------+  +--------------+--------------+  |
|                 |                                 |                                 |                 |
|                 +---------------------------------+---------------------------------+                 |
|                                                   |                                                   |
|                                                   v                                                   |
|  +-------------------------------------------------------------------------------------------------+  |
|  |                       NEXT.JS ROUTE HANDLERS & SERVER ACTIONS (API LAYER)                       |  |
|  |  - Auth Middleware (Supabase Auth Session Validation & Role Gates)                              |  |
|  |  - Zod Input Sanitization, File Signature Validation, & Storage Compensation Logic              |  |
|  +------------------------------------------------+------------------------------------------------+  |
|                                                   |                                                   |
|                                                   v                                                   |
|  +-------------------------------------------------------------------------------------------------+  |
|  |                                       DOMAIN SERVICE LAYER                                      |  |
|  |   +-----------------------+  +-----------------------+  +------------------------------------+  |  |
|  |   |     Asset Service     |  |     Report Service    |  |    Issue & Work Order Service      |  |  |
|  |   +-----------------------+  +-----------------------+  +------------------------------------+  |  |
|  |   +-----------------------+  +-----------------------+  +------------------------------------+  |  |
|  |   |    Evidence Service   |  |   Activity/Audit Log  |  |   Outbox & Recovery Sweeper        |  |  |
|  |   +-----------------------+  +-----------------------+  +------------------------------------+  |  |
|  +------------------------------------------------+------------------------------------------------+  |
|                                                   |                                                   |
|                         +-------------------------+-------------------------+                         |
|                         |                                                   |                         |
|                         v                                                   v                         |
|  +------------------------------------------------+  +---------------------------------------------+  |
|  |           PERSISTENCE LAYER (PRISMA 5.22)      |  |           DURABLE JOB QUEUE (pg-boss)       |  |
|  |  - Session Pooler 5432 migrations (DIRECT_URL) |  |  - Runs on dedicated PostgreSQL schema      |  |
|  |  - Session Pooler 5432 queries (DATABASE_URL)  |  |  - Session Pooler 5432 (PGBOSS_DATABASE_URL)|  |
|  |  - Application outbox table (`ai_jobs`)        |  |  - pg-boss internal tables distinct from app|  |
|  +------------------------------------------------+  +----------------------+----------------------+  |
+-----------------------------------------------------------------------------|-------------------------+
                                                                              |
                                                                              v
+-------------------------------------------------------------------------------------------------------+
|                                    BACKGROUND AI WORKER SUBSYSTEM                                     |
|                                                                                                       |
|  +-------------------------------------------------------------------------------------------------+  |
|  | pg-boss Worker Loop: Claims `ANALYZE_REPORT_JOB` with lease timeout                             |  |
|  |  1. Verifies in `ai_analyses` that logical job has not completed                                |  |
|  |  2. Fetches private photo buffers via authenticated Supabase Storage client                     |  |
|  |  3. Builds defensive versioned prompt (delimiting untrusted user inputs)                        |  |
|  |  4. Invokes Abstract Multimodal AI Adapter (Gemini API with supported multimodal model)        |  |
|  |  5. Validates payload via Zod `AiAnalysisOutputSchema`                                          |  |
|  |  6. Saves validated output into `ai_analyses` table                                             |  |
|  |  7. Updates application `ai_jobs` status to `COMPLETED`                                         |  |
|  +-------------------------------------------------------------------------------------------------+  |
+-------------------------------------------------------------------------------------------------------+
                                  |                                       |
                                  v                                       v
         +----------------------------------+            +----------------------------------+
         |     MANAGED SUPABASE SERVICES    |            |     THIRD-PARTY AI SERVICE       |
         |  - PostgreSQL Database (Supabase)|            |  - Google Gemini API             |
         |  - Supabase Storage (Private)    |            |  - (Abstract Multimodal Adapter) |
         |  - Supabase Auth                 |            |  - Native JSON Schema Mode       |
         +----------------------------------+            +----------------------------------+
```

---

## 2. Infrastructure Connectivity & Compatibility Guardrails

Basic application-shell setup (**Stage 01**) may happen prior to connecting live infrastructure. However, **no database modeling, migrations, or queue feature code may be implemented or scaffolded** until active verification of the following connections succeeds (**Stage 02**):

### 2.1 Database Connection Configuration & Driver Separation
The system maintains **three separate connection environment variables** (`DATABASE_URL`, `DIRECT_URL`, `PGBOSS_DATABASE_URL`), which **must never be assumed interchangeable across roles**. Initially, all three target **Supabase Shared Session Pooler (port 5432)**:

- **Verified Supabase Dashboard Capacity (Nano Compute):**
  - **Shared Connection Pool Size (`pool_size`):** `15` backend database connections (shared across connection poolers).
  - **Maximum Client Connections:** `200` (separate from the `15` pooled backend database connections; in Session mode on port `5432`, each open session occupies one of the `15` backend connections rather than multiplexing up to `200`).
  - **Single-Instance Budget:** The provisional starting limits below (`5` + `3` = `8` persistent connections) are designed for **1 Render web instance + 1 Render worker instance**, leaving `7` connections of headroom for temporary CLI migrations (`DIRECT_URL`), admin/Dashboard queries, and platform overhead. **These limits must be recalculated if Render instances scale horizontally.**

1. **Prisma Runtime Query Connection (`DATABASE_URL`):**
   - Configured via `url = env("DATABASE_URL")` in `prisma/schema.prisma` (Prisma 5.22.x convention; `prisma.config.ts` is not supported in Prisma 5.22.x).
   - Uses **Shared Session Pooler (port 5432)** with a **provisional** starting limit of `?connection_limit=5` (for 1 Render web instance) rather than Transaction Pooler (port 6543). Because our Render Next.js app is a persistent Node.js server (not serverless), Session Pooler preserves Prisma's native prepared statement caching and avoids `?pgbouncer=true` protocol overhead.
2. **Prisma Migrations Connection (`DIRECT_URL`):**
   - Configured via `directUrl = env("DIRECT_URL")` in `prisma/schema.prisma`.
   - Uses **Shared Session Pooler (port 5432)** so Prisma CLI can acquire migration advisory locks and execute DDL over IPv4 using temporary headroom from the `15`-connection shared pool. (If Supabase Direct Connection `db.[REF].supabase.co:5432` were ever considered, Render outbound IPv6 support or a Supabase IPv4 add-on would have to be verified first.)
   - *Implementation note:* Prisma CLI loads `.env` by default rather than `.env.local`; CLI scripts must explicitly load `.env.local` during Stage 02 Part B implementation.
3. **`pg-boss` Queue Connection (`PGBOSS_DATABASE_URL`):**
   - Requires a **session-compatible connection (Shared Session Pooler port 5432)** with a **provisional** starting limit of `max: 3` (`max` is a documented `DatabaseOptions` pool limit in `pg-boss` v10.1.4; sized for 1 Render worker instance).
   - *Technical constraint:* `pg-boss` relies on PostgreSQL session-level advisory locks (`pg_advisory_lock`) and `LISTEN`/`NOTIFY` primitives for worker coordination and job locking. **Transaction Pooler (port 6543) breaks session advisory locks and pub/sub notifications and must never be used for `pg-boss`.**
   - Compatibility and live connectivity must be verified via a dedicated non-destructive probe script before schema or worker implementation begins.

---

## 3. Storage Upload Failure & Orphan Image Recovery (Stage 05)

In citizen incident reporting, file uploads to Supabase Storage precede the atomic database transaction committing the `Report` and `Evidence` records:
- **Failure Scenario:** If photographic uploads succeed in Supabase Storage, but the subsequent Prisma transaction fails (e.g. database constraint error, network timeout, process interruption), the uploaded files become orphaned in private object storage.
- **Recovery Mechanisms:**
  1. *Immediate Synchronous Compensation:* The route handler wraps the database call in a `try...catch` block. If the database commit aborts, the catch handler immediately triggers an asynchronous deletion of the uploaded storage keys using the Supabase Storage admin client.
  2. *Periodic Orphan Sweeper (Failsafe):* An automated maintenance sweeper checks for storage objects created $>24\text{ hours}$ ago that do not have corresponding `storage_path` references in the `Evidence` table and cleans them up, ensuring no storage leaks.

---

## 4. Reliable Job Enqueueing Design & At-Least-Once Delivery (Stage 05 & Stage 07)

### 4.1 Application-Level Outbox (`ai_jobs`) vs pg-boss Internal Tables
The architecture cleanly separates the application domain model from the job queue engine:
- **Application Outbox Record (`ai_jobs`):** A first-class Prisma model tracking the business lifecycle of an AI request (`id`, `report_id`, `status: PENDING_DISPATCH | ENQUEUED | PROCESSING | COMPLETED | FAILED`, `idempotency_key`, `attempts`, `error_message`, `created_at`, `updated_at`).
- **`pg-boss` Internal Tables (`pgboss.job`, `pgboss.version`, etc.):** System-level queue plumbing managed exclusively by the `pg-boss` library in its own schema.

### 4.2 At-Least-Once Delivery & Idempotency Safeguards
Absolute claims like "zero lost jobs" are technically inaccurate because physical system partitions, total infrastructure crashes, or terminal unrecoverable faults can occur. The system provides **at-least-once delivery and processing** under standard operational assumptions (database availability, running sweeper/worker process, and valid storage access):

1. **Atomic Ingestion Transaction (Stage 05):** Within a single Prisma transaction, the system creates the `Report`, its `Evidence` records, initial `ActivityLog` event, and the `ai_jobs` outbox entry with `status: PENDING_DISPATCH` and a stable logical idempotency key (`ai-report-${report.id}`).
2. **Immediate Inline Dispatch (Post-Commit):** Immediately after transaction commit, the handler dispatches `ANALYZE_REPORT_JOB` with the logical key. Deduplication behavior is verified against the installed `pg-boss` version in Stage 02; on success, `ai_jobs.status` updates to `ENQUEUED`.
3. **Outbox Recovery Sweeper (Stage 07):** A periodic background routine (running every 2 minutes) queries `ai_jobs` for any records in `PENDING_DISPATCH` older than 60 seconds. It re-dispatches them using the same logical key.
4. **Worker-Level Deduplication & Attempt Separation (Stage 08):** Within worker execution, logical job deduplication is separated from retry attempts:
   - *Logical deduplication:* The worker checks if `ai_analyses` already has a completed analysis for this `report_id`. If so, it updates `ai_jobs.status` to `COMPLETED` and safely exits without calling the AI provider.
   - *Retry attempts:* If an attempt fails, `ai_jobs.attempts` increments. Bounded retries are tracked up to a configured limit before marking `FAILED`.

```mermaid
sequenceDiagram
    autonumber
    actor Citizen
    participant Client as Frontend (Next.js)
    participant API as Next.js API Route
    participant Storage as Supabase Storage
    participant DB as PostgreSQL (Prisma)
    participant Queue as pg-boss Queue
    participant Sweeper as Outbox Recovery Sweeper

    Citizen->>Client: Submit Report (Text + Photos)
    Client->>API: POST /api/reports
    API->>Storage: Upload photos to private bucket
    
    alt Storage Upload Succeeds
        API->>DB: ATOMIC TX: Insert Report, Evidence, ActivityLog & AiJob (PENDING_DISPATCH, key: "ai-report-rep123")
        alt DB Insert Fails
            API->>Storage: Compensating Action: DELETE uploaded photo keys
            API-->>Client: 500 Submission Failed (Clean state)
        else DB Insert Succeeds
            API-->>Client: 201 Created (Tracking Reference returned immediately)
            API->>Queue: Dispatch 'ANALYZE_REPORT_JOB' (payload, logical key: "ai-report-rep123")
            alt Queue Dispatch OK
                API->>DB: UPDATE AiJob SET status = 'ENQUEUED'
            else Dispatch Fails / Web Process Terminated
                Note over DB,Sweeper: Sweeper re-dispatches with same logical key within 2m
            end
        end
    end

    loop Every 2 minutes
        Sweeper->>DB: SELECT * FROM AiJob WHERE status = 'PENDING_DISPATCH' AND created_at < NOW() - 60s
        Sweeper->>Queue: Dispatch 'ANALYZE_REPORT_JOB' (payload, logical key: record.idempotency_key)
        Sweeper->>DB: UPDATE AiJob SET status = 'ENQUEUED'
    end
```

---

## 5. Asynchronous Multimodal AI Worker Sequence (Stage 08)

```mermaid
sequenceDiagram
    autonumber
    participant Queue as pg-boss Job Queue (Postgres)
    participant Worker as Background AI Worker
    participant Storage as Supabase Storage (Private Bucket)
    participant DB as PostgreSQL (Supabase / Prisma)
    participant AI as Abstract AI Provider (Gemini API)

    Queue->>Worker: Dispatches `ANALYZE_REPORT_JOB`
    Worker->>DB: UPDATE `ai_jobs` SET status = 'PROCESSING', started_at = NOW()
    Worker->>DB: SELECT id FROM `ai_analyses` WHERE report_id = reportId
    alt Analysis Already Exists (Duplicate Job Run)
        Worker->>DB: UPDATE `ai_jobs` SET status = 'COMPLETED'
        Note over Worker: Idempotent exit; skipped redundant AI call
    else Needs Analysis
        Worker->>Storage: Download private photo buffers using service key
        Storage-->>Worker: Image binary buffers
        Worker->>AI: generateContent({ prompt, textDescription, inlineImageParts, responseSchema })
        AI-->>Worker: Structured JSON response string
        
        alt Parsing & Schema Validation Success
            Worker->>Worker: Parse with Zod `AiAnalysisOutputSchema`
            Worker->>DB: INSERT into `ai_analyses` (reportId, model, structuredOutput, latencyMs)
            Worker->>DB: UPDATE `ai_jobs` SET status = 'COMPLETED', completed_at = NOW()
            Worker->>DB: INSERT into `activity_logs` (action: AI_ANALYSIS_COMPLETED)
        else Error / Timeout / Schema Failure
            Worker->>DB: UPDATE `ai_jobs` SET status = 'FAILED' / 'RETRYING', error_message = safeError
            Note over Worker: Report remains 100% intact & available for Admin review
        end
    end
```

---

## 6. Operations Workflow: Triage, Work Order & Verification (Stage 09 to Stage 12)

```mermaid
sequenceDiagram
    autonumber
    actor Admin
    participant Console as Admin Triage UI
    participant Backend as Backend Services
    actor Officer as Field Officer

    Admin->>Console: Opens Report Review Cockpit
    Console->>Backend: Fetch Report, Evidence, Location & AI Suggestions
    Backend-->>Console: Returns unified review bundle
    
    Admin->>Console: Inspects AI suggestions (summary, category, observations)
    Admin->>Console: Clicks Accept / Edit / Reject on AI suggestions
    Console->>Backend: POST /api/ai-reviews (decision, editedValues, reviewerId)
    Backend->>Backend: Save record to `AiAnalysisReview`
    
    Admin->>Console: Associates Report with Asset ID (e.g., AST-LMP-0492)
    Admin->>Console: Creates formal Issue & dispatches Work Order to Field Officer
    Console->>Backend: POST /api/work-orders (issueId, officerId, priority, instructions)
    Backend->>Backend: Update Report -> TRIAGED, Issue -> ASSIGNED, WorkOrder -> DISPATCHED

    Officer->>Console: Views assigned Work Order on mobile
    Officer->>Console: Updates status -> IN_PROGRESS
    Officer->>Console: Uploads repair completion photo & operational notes
    Console->>Backend: POST /api/work-orders/{id}/complete (photos, notes)
    Backend->>Backend: Save completion Evidence, update WorkOrder -> PENDING_VERIFICATION

    Admin->>Console: Reviews Before (Citizen) vs After (Officer) Evidence
    alt Work Verified
        Admin->>Console: Approves repair
        Console->>Backend: PATCH /api/work-orders/{id}/verify (decision: APPROVED)
        Backend->>Backend: Update Issue & Report -> RESOLVED; update Asset maintenance ledger
    else Work Inadequate
        Admin->>Console: Requests rework with specific instructions
        Console->>Backend: PATCH /api/work-orders/{id}/verify (decision: REWORK_REQUIRED)
        Backend->>Backend: Update WorkOrder -> REWORK_REQUIRED
    end
```

---

## 7. Module Boundaries & Responsibilities

1. **Identity & Access Module (`/src/modules/auth` — Stage 03)**
   - Integrates with Supabase Auth.
   - Enforces role-based gates (`CITIZEN`, `ADMIN`, `FIELD_OFFICER`).
   - Protects routes and API handlers via server-side session checks.

2. **Asset Registry Module (`/src/modules/assets` — Stage 04)**
   - Maintains persistent infrastructure asset records, categories, spatial coordinates, and verification states.
   - Exposes cumulative lifecycle history and maintenance logs.

3. **Report & Evidence Module (`/src/modules/reports`, `/src/modules/evidence` — Stage 05 & Stage 06)**
   - Handles multi-step report intake, coordinate capture, and photo uploads.
   - Executes atomic transaction for Report, Evidence, ActivityLog, and `ai_jobs` outbox entry.
   - Implements storage upload compensation / orphan cleanup.
   - Communicates with Supabase Storage using private buckets.
   - Generates and exposes public tracking reference IDs (`REP-YYYY-XXXX`).

4. **Background AI Processing Module (`/src/modules/ai` — Stage 07 & Stage 08)**
   - Implements application Outbox (`ai_jobs`) and Outbox Recovery Sweeper.
   - Configures `pg-boss` queue on a session-compatible Supabase PostgreSQL connection (`PGBOSS_DATABASE_URL`, Shared Session Pooler port 5432).
   - Formulates versioned system prompts with defensive sanitization.
   - Abstract AI adapter invokes Gemini API using verified multimodal model endpoints and structured JSON schema output mode.
   - Validates responses via Zod schemas and saves to `ai_analyses`.
   - Enforces stable logical idempotency keys and worker-level deduplication.

5. **Issue & Work Order Management Module (`/src/modules/operations` — Stage 09 to Stage 12)**
   - Facilitates administrative report triage, duplicate linking, and asset mapping.
   - Generates formal Issues and dispatches Work Orders to Field Officers.
   - Handles Field Officer task status updates and completion proof submission.
   - Manages before-and-after photo verification and case closure.

6. **Activity & Audit Logging Module (`/src/modules/audit` — Cross-cutting)**
   - Append-only event sink logging entity changes, user identities, and timestamps.
