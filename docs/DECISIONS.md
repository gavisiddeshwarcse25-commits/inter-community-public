# Architectural Decision Records (ADRs) & Decision Register
**Project:** Public Infrastructure Asset Monitoring System  
**Stage:** 00 — Discovery & Architecture Alignment  
**Date:** 26 November 2026

---

## 1. Confirmed Decisions (Approved Stack & Design)

The following decisions have been officially reviewed, aligned, and confirmed for implementation:

### DEC-001: Architecture Style — Modular Monolith
- **Decision:** Build the application as a single modular monolith within a Next.js full-stack repository.
- **Rationale:** Avoids the operational overhead, network latency, distributed transactions, and deployment complexity of microservices, while enforcing clean internal module boundaries (auth, assets, reports, evidence, operations, ai, audit) suitable for a semester project and hackathon demonstration.

### DEC-002: Technology Stack Finalization
- **Frontend & App Shell:** Next.js (App Router, React) + Tailwind CSS + Lucide Icons.
- **Language:** TypeScript across frontend, backend, and validation contracts.
- **Backend Runtime:** Next.js Server-Side Route Handlers & Server Actions.
- **Database:** PostgreSQL hosted on Supabase (exact major version verified during Stage 02).
- **ORM / Query Layer:** Prisma ORM for type-safe schema modeling, migrations, and database access.
- **Authentication:** Supabase Auth for session handling, registration, and role claims.
- **File & Image Storage:** Supabase Storage (private buckets with signed URLs).
- **Background Job Queue:** `pg-boss` (durable, transactional queue running on PostgreSQL in a dedicated schema).
- **Multimodal AI Integration:** Google Gemini API via official SDK with an abstract multimodal adapter layer (model selection verified against currently supported multimodal endpoints during Stage 08).
- **Validation Engine:** Zod for unified API input sanitization, form validation, and LLM structured output parsing.
- **Mapping & Spatial Visualization:** Leaflet.js with OpenStreetMap raster tiles (open-source, zero API cost).
- **Deployment Platform:** Render (Web application monolith) + Supabase (Database, Auth, Storage).

### DEC-003: Post-Submission Decoupled AI Pipeline
- **Decision:** AI analysis occurs strictly *after* successful persistence of the citizen's report and evidence.
- **Rationale:** Citizen report submission must never fail, timeout, or block due to third-party AI provider latency, quota limits, or outages.

### DEC-004: Multimodal Analysis Scope & Abstract Adapter
- **Decision:** The background worker sends both the citizen's written description and attached photographs to the AI provider through an abstract provider adapter in a single multimodal request. Specific model selection (within the Gemini multimodal family) is verified dynamically during Stage 08 against active supported endpoints.
- **Output:** Produces structured suggestions (summary, likely category, visible physical conditions, description-extracted details, text-photo consistency check, missing information flags, and uncertainty indicators).

### DEC-005: Separate Persistence & Data Immutability
- **Decision:** AI analysis outputs are persisted in a separate child table (`ai_analyses`), alongside model version, prompt version, latency, and token usage metadata.
- **Rationale:** Original citizen text and photographs are canonical public records and must never be overwritten, modified, or truncated by AI.

### DEC-006: Mandatory Human-in-the-Loop Review
- **Decision:** AI suggestions are purely advisory. An authorized administrator must review suggestions and explicitly accept, edit, or reject them. AI is strictly prohibited from making autonomous operational decisions (setting severity, assigning officers, creating work orders, or verifying repairs).

### DEC-007: Image Evidence Protection & Storage Compensation
- **Decision:** Supabase Storage buckets for citizen reports and officer completion evidence are private by default. Access is gated by authenticated, short-lived signed URLs. If storage upload succeeds but the subsequent database transaction fails, immediate compensating deletion and a background orphan sweeper clean up orphaned files.
- **Rationale:** Prevents unauthorized harvesting or exposure of citizen metadata and avoids leaky object storage.

### DEC-008: Dual Operating Mode Concept
- **Decision:** The platform explicitly supports two operating labels:
  1. *Independent/Community Mode:* For unverified citizen-reported data and demonstration scenarios.
  2. *Official Partner Mode:* Activated only when formal municipal authorization exists.
- **Rationale:** The application must never claim official government endorsement, partnership, or guaranteed repair delivery without authorized documentation.

### DEC-009: Database Connection Separation, Session Pooler Baseline & Pre-Implementation Verification
- **Decision:** Maintain three separate environment variables (`DATABASE_URL` for Prisma 5.22.x runtime queries via `schema.prisma` `url`, `DIRECT_URL` for Prisma 5.22.x CLI migrations via `schema.prisma` `directUrl`, and `PGBOSS_DATABASE_URL` for `pg-boss` workers), and configure **all three initially on Supabase Shared Session Pooler (port 5432)**. Based on verified Supabase Dashboard settings (**Nano compute**, shared `pool_size = 15` backend connections across connection poolers, `200` maximum client connections), adopt **provisional** starting limits of `connection_limit=5` (Prisma) and `max=3` (`pg-boss`) for **1 Render web instance + 1 Render worker instance** (`8` persistent slots, leaving `7` slots of headroom for temporary CLI migrations and admin/Dashboard queries). Limits must be recalculated if Render instances scale horizontally. Prisma 5.22.x CLI execution must explicitly handle `.env.local` loading during implementation (as Prisma CLI defaults to `.env`). Scaffolding of basic UI shell in Stage 01 may precede verification, but **no database schema, migration, or pg-boss code may begin until live connectivity verification succeeds in Stage 02**.
- **Rationale:**
  1. **Persistent Render Services:** Unlike serverless functions, our Next.js web app and worker run as persistent Node.js services. Selecting Shared Session Pooler (port 5432) for `DATABASE_URL` avoids Transaction Pooler (`?pgbouncer=true`) protocol overhead and preserves Prisma 5.22.x prepared statement caching.
  2. **Pool Budget vs. Client Limit Separation:** Supabase's `200` maximum client connections limit is separate from the `15` shared backend database connections (`pool_size`). Because Session mode (port 5432) binds one backend connection per active client session, total concurrent clients across the web service, worker, temporary migrations, and admin tools are constrained by `pool_size = 15` (not `200`).
  3. **Network Reachability Constraint:** Supabase Shared Session Pooler (`*.pooler.supabase.com:5432`) is IPv4-accessible without paid add-ons. If Supabase Direct Connection (`db.[REF].supabase.co:5432`) were ever considered, outbound IPv6 support on Render or a Supabase IPv4 add-on would need explicit verification first.
  4. **`pg-boss` Session Requirement:** `pg-boss` relies on session-level advisory locks (`pg_advisory_lock`) and `LISTEN`/`NOTIFY`; Transaction Pooler (port 6543) is incompatible and must never be used for `pg-boss`.
  5. **Independent Tuning & Future Flexibility:** Keeping all three environment variables separate allows tuning pool bounds per service and independently migrating `DATABASE_URL` to Transaction Pooler (`6543?pgbouncer=true`) later if scaling demands exceed Session Pooler `pool_size`.

### DEC-010: Atomic Ingestion, Application Outbox (`ai_jobs`) & Idempotency Strategy
- **Decision:** Use an explicit application outbox table (`ai_jobs`, distinct from `pg-boss` internal queue tables) populated atomically with Report and Evidence during Stage 05. Immediate queue dispatch occurs post-commit, with an Outbox Recovery Sweeper (Stage 07) guaranteeing at-least-once delivery under standard operational assumptions. Enforce a stable logical idempotency key (`ai-report-${reportId}`) for the job, separating logical deduplication from retry attempt increments.
- **Rationale:** Eliminates brittle dual-write failure windows without claiming absolute zero-loss guarantees, and prevents redundant provider executions when jobs are retried or reclaimed.

---

## 2. Open Decisions (Pending Team / Field Resolution)

The following operational and policy decisions remain open and require resolution as the project progresses through development:

| Decision ID | Domain | Open Question / Options | Next Action |
| :--- | :--- | :--- | :--- |
| **OPEN-001** | **Pilot Focus** | Specific town or urban neighborhood for demo context. | Select pilot area after local field review. |
| **OPEN-002** | **Initial Categories** | Which 2–3 infrastructure categories to prioritize for initial seed data (e.g., Streetlights, Potholes/Roads, Drainage). | Agree on top 2 categories with clear visual repair verifiability. |
| **OPEN-003** | **Upload Limits** | Exact photo upload count limit (recommended 1–5 photos) and file size cap (recommended 5 MB per image). | Validate against Supabase Storage free tier quotas and Gemini API payload limits. |
| **OPEN-004** | **Citizen Auth Policy** | Whether to support anonymous/guest report submissions with reference ID tracking only, or require email signup for all reporters. | Evaluate citizen friction vs. spam prevention for hackathon demo. |
| **OPEN-005** | **Priority Rubric** | Standardized human rubric for severity ratings (Low, Medium, High, Critical) to guide admin triage. | Establish a rubric so AI suggestions align with human definitions. |
| **OPEN-006** | **Multilingual Scope** | Timeline for adding Kannada / regional language prompt support. | Target English for initial MVP; evaluate Kannada support after initial testing. |
| **OPEN-007** | **Data Retention** | Data retention and privacy policy for citizen photographs and phone numbers prior to any real-world pilot. | Formulate basic privacy notice for hackathon evaluation. |
| **OPEN-008** | **AI Multimodal Model Selection** | Selection of the exact, currently active Gemini multimodal model endpoint (e.g., verifying active endpoint naming and quota limits). | Verify against official provider documentation in Stage 08. |
| **OPEN-009** | **pg-boss Deduplication API Verification** | Verification of exact `pg-boss` deduplication options (e.g. `key` or `singletonKey`) supported by the installed library version. | Verify against installed `pg-boss` package types and docs in Stage 02. |
