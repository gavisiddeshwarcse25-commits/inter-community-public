# Agent Operating Rules & Architecture Guardrails

## 1. Operating Identity & Context
- **Project:** Public Infrastructure Asset Monitoring System (Civic-Tech Asset-Centred Platform).
- **Architecture Style:** Modular Monolith.
- **Audience & Milestones:** Semester Project Demonstration & Homingo Hack Days (21 Nov – 06 Dec 2026).
- **Core Stance:** Assistive technology. Zero claims of official government endorsement or authorized integrations unless legally documented.

---

## 2. Non-Negotiable Engineering Rules

1. **Repository Inspection & Stage Discipline:**
   - Always inspect existing code, schemas, and dependencies before modifying or scaffolding. Never overwrite or re-scaffold competing implementations over working modules.
   - Basic frontend application shell setup (**Stage 01**) may precede infrastructure verification. However, **no database modeling, migrations, or pg-boss implementation/scaffolding may begin until Prisma, Supabase PostgreSQL, and pg-boss runtime compatibility and network connectivity are verified** (**Stage 02**).

2. **Database Connection String & Driver Separation:**
   - All three database roles retain **separate environment variables** (`DATABASE_URL`, `DIRECT_URL`, `PGBOSS_DATABASE_URL`) and initially target **Supabase Shared Session Pooler (port 5432, IPv4-compatible)**:
     - **Verified Supabase Nano Pool Capacity:** Compute size `Nano`, shared `pool_size = 15` backend database connections (shared across connection poolers), and `200` maximum client connections. The `200` client-connection limit is separate from the `15` pooled backend database connections; in Session mode (port 5432), each client holds one of the `15` backend slots for the session's duration.
     - `DATABASE_URL` — Prisma 5.22.x runtime queries from the persistent Next.js Render service, configured via `url` in `schema.prisma` with a **provisional** starting limit of `?connection_limit=5` (sized for **1 web instance + 1 worker instance**, leaving headroom for temporary migrations/admin connections within `pool_size = 15`). Transaction Pooler (port 6543) is not selected initially because persistent Render services preserve native prepared statements and session semantics on Session Pooler.
     - `DIRECT_URL` — Prisma 5.22.x CLI migrations and introspection, configured via `directUrl` in `schema.prisma` (Session Pooler port 5432; supports DDL and migration advisory locks using temporary headroom within the `15` shared pool). Note: Prisma CLI loads `.env` by default, so CLI scripts must explicitly handle `.env.local` loading during implementation.
     - `PGBOSS_DATABASE_URL` — `pg-boss` background worker, using a dedicated session-compatible connection (port 5432) with a **provisional** starting limit of `max: 3` to support PostgreSQL session-level advisory locks (`pg_advisory_lock`) and `LISTEN`/`NOTIFY`. **Transaction Pooler (port 6543) must never be used for `pg-boss`.**
   - **Scaling Rule:** The provisional `5 + 3 = 8` budget assumes **1 Render web instance + 1 Render worker instance** (leaving `7` slots for temporary migrations, admin/Dashboard usage, and headroom). Limits **must be recalculated** if Render instances scale horizontally or compute tier changes.
   - If Supabase Direct Connection (`db.[REF].supabase.co:5432`) is ever considered instead of Shared Session Pooler, network compatibility (such as IPv4 add-on availability or outbound IPv6 support on Render) must be explicitly verified first.
   - **Never** assume connection modes are interchangeable or that Transaction Pooler supports advisory locks. Actively verify live connectivity before implementation.

3. **Atomic Intake, Outbox Separation & At-Least-Once Delivery:**
   - Citizen report submission and tracking **must never block or fail** due to background job queues or external AI provider status.
   - **Atomic Ingestion Transaction (Stage 05):** Creating a `Report`, its `Evidence` records, initial `ActivityLog` event, and the application-level `ai_jobs` outbox record (`PENDING_DISPATCH`) must execute in **one single atomic database transaction**.
   - **Separation of Outbox & Queue:** The application-level outbox table (`ai_jobs`) is strictly distinct from `pg-boss` internal queue tables (e.g., `pgboss.job`).
   - **Two-Step Dispatch & Recovery (Stage 07):** Immediate queue dispatch to `pg-boss` happens *after* the intake transaction commits. If immediate dispatch fails or the process terminates, an Outbox Recovery Sweeper periodically recovers records remaining in `PENDING_DISPATCH` for at-least-once delivery under standard operational conditions.
   - **Idempotency Strategy:** Enforce a stable, deterministic logical job key (e.g., `ai-report-${reportId}`) for the logical analysis job to prevent duplicate queue jobs. Distinguish logical job deduplication from retry attempts: within a job run, retries increment an attempt counter, and worker executions check `ai_analyses` to guarantee an attempt is never executed twice. Do not assume specific `pg-boss` API options without verifying the installed library version in Stage 02.
   - **Never** use untracked, unawaited JavaScript promises (`someAsyncCall()`) in API route handlers for durable background work.

4. **Storage Upload Failure & Orphan Cleanup:**
   - If photographic uploads to Supabase Storage succeed but the subsequent atomic database transaction fails or aborts, the system must execute compensating cleanup (immediate deletion in error handler and a periodic orphan sweeper) to prevent leaked storage artifacts.

5. **Data Integrity & Immutability:**
   - Original citizen reports, uploaded photographs, and submitted completion evidence are canonical and immutable.
   - AI analysis outputs are stored in dedicated child records (`ai_analyses`), maintaining separate versions, attempts, and execution metadata. AI suggestions must **never** overwrite original citizen descriptions or photos.

6. **Human-in-the-Loop Authority (Zero Autonomous AI Actions):**
   - The AI subsystem is strictly advisory.
   - AI is prohibited from setting official severity, assigning staff or departments, changing report/issue/work-order statuses, creating work orders, verifying repairs, or closing cases.
   - Authorized human administrators retain sole authority over category confirmation, prioritization, deduplication, assignment, and closure.
   - AI suggestions must be reviewed, accepted, edited, or rejected by an administrator.

7. **Security & Zero Secrets Exposure:**
   - Provider API keys (Gemini API) and privileged service credentials (Supabase service role keys) must reside strictly on the server side (`process.env`).
   - Never leak keys, credentials, or private file URLs to client-side bundles or public endpoints.
   - Uploaded photographs must be protected in private storage (`Supabase Storage`), accessible only via authenticated, short-lived signed URLs.
   - User inputs (text and images) must be treated as untrusted content; prompt injection must be neutralized as data, not instructions.
   - Models must never be granted direct database access, tool execution privileges, or arbitrary execution capabilities.

8. **Strict Schema & Type Safety:**
   - All API boundaries, form inputs, and LLM structured outputs must be strictly enforced via `Zod` schemas.
   - Invalid AI responses must fail safely to an error state without corrupting the parent report.

9. **Auditability & Provenance:**
   - Every material status transition, assignment, verification, and AI review disposition must be immutably recorded in the activity audit log with actor ID, timestamp, and previous/new values.

10. **Preserve Current Stack & Stage Alignment:**
    - Preserve the agreed stack: **Next.js (App Router, TypeScript, Tailwind CSS), PostgreSQL (Supabase), Prisma ORM, Supabase Auth, Supabase Storage, Gemini API (abstract multimodal provider with model verified in Stage 08), pg-boss, Zod, and Leaflet + OpenStreetMap**.
    - Stage alignment:
      - **Stage 01:** Application shell only.
      - **Stage 02:** Infrastructure compatibility verification and database schema.
      - **Stage 05:** Report intake and atomic outbox persistence.
      - **Stage 07:** pg-boss and outbox recovery.
      - **Stage 08:** Multimodal AI integration and model verification.
    - Stop for review before proceeding to subsequent stages.
