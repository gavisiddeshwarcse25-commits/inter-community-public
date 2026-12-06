# Development Progress & Prompt Checklist
**Project:** Public Infrastructure Asset Monitoring System  
**Timeline:** Semester Prototype + Homingo Hack Days (21 Nov – 06 Dec 2026)  
**Current Stage:** Stage 01 — Project Foundation & Application Shell (Complete — Ready for Stage 02)

---

## 1. Stage-by-Stage Implementation Checklist (Dependency-Ordered)

The implementation sequence is organized strictly according to functional dependencies:
- **Stage 01** sets up the frontend application shell and environment contracts without touching databases.
- **Stage 02** performs active connectivity and driver verification across Prisma, Supabase PostgreSQL, and `pg-boss`, followed by database schema modeling and migrations.
- **Stages 03–06** establish authentication, asset registries, report submission with outbox entries, and tracking.
- **Stage 07** implements durable `pg-boss` background jobs and the Outbox Recovery Sweeper.
- **Stage 08** builds the abstract multimodal AI pipeline, followed by admin triage and field verification workflows.

- [x] **Stage 00 — Project Discovery & Architecture Planning**
  - [x] Analyze requirements and domain personas (Citizen, Administrator, Field Officer).
  - [x] Define modular monolithic architecture and layer responsibilities.
  - [x] Reconcile and finalize approved technology stack.
  - [x] Abstract AI provider integration and establish reliable outbox queue recovery design.
  - [x] Document connectivity verification requirement (Prisma, Supabase, pg-boss) and connection string separation.
  - [x] Author core documentation (`AGENTS.md`, `docs/PRD.md`, `docs/architecture.md`, `docs/DECISIONS.md`, `docs/PROGRESS.md`).

- [x] **Stage 01 — Project Foundation & Application Shell**
  - [x] Initialize Next.js project with TypeScript, Tailwind CSS, and Lucide icons.
  - [x] Establish strict module directory structure (`/src/modules/auth`, `assets`, `reports`, `operations`, `ai`, `audit`).
  - [x] Configure environment variables template (`.env.example`) defining `DATABASE_URL`, `DIRECT_URL`, and `PGBOSS_DATABASE_URL`.
  - [x] Build global navigation shell, role-aware navbars, and responsive layout foundations.
  - [x] Verify local development build and clean startup.
  - [x] *Gate:* No database models, migrations, or queue code are scaffolded in this stage.

- [ ] **Stage 02 — Infrastructure Connectivity Verification & Database Schema**
  - [ ] *Part A: Infrastructure Compatibility & Connectivity Verification*
    - [x] Architecture and documentation compatibility review (COMPLETED): finalized Supabase Shared Session Pooler (port 5432) for `DATABASE_URL`, `DIRECT_URL`, and `PGBOSS_DATABASE_URL`; verified Prisma 5.22.x `schema.prisma` (`url` + `directUrl`, `.env.local` CLI loading) and `pg-boss` v10.1.4 (`DatabaseOptions.max`, `singletonKey` + Queue Policies, and DB-level unique constraint requirement).
    - [x] Actual Supabase `pool_size` verification (COMPLETED): verified Dashboard settings — `Nano` compute, shared `pool_size = 15` backend database connections (shared across poolers), and `200` maximum client connections (separate from the `15`-connection backend pool). Provisional starting limits `connection_limit=5` (Prisma) and `max=3` (`pg-boss`) assume 1 Render web instance + 1 Render worker instance (leaving 7 slots for temporary migrations/admin headroom) and must be recalculated if instances scale.
    - [ ] Actual Supabase connectivity (PENDING): non-destructive connection tests for `DATABASE_URL`, `DIRECT_URL`, and `PGBOSS_DATABASE_URL` not yet executed.
    - [ ] Advisory-lock runtime test (PENDING): live `pg_advisory_lock` / `pg_advisory_unlock` verification on Shared Session Pooler (port 5432) not yet executed.
    - [ ] Package installation and runtime compatibility tests (PENDING): install `prisma@5.22.x`, `@prisma/client@5.22.x`, `pg-boss@10.1.4`, `pg`, and `@types/pg`, verify installed typings, and run non-destructive API checks.
  - [ ] *Part B: Database Schema Modeling & Baseline Migrations*
    - [ ] Model core entities: `User`, `Asset`, `Report`, `Evidence`, `Issue`, `WorkOrder`, `AiJob` (application outbox), `AiAnalysis`, `AiAnalysisReview`, and `ActivityLog`.
    - [ ] Generate and apply baseline database migrations to Supabase.
    - [ ] Seed initial asset categories and demo infrastructure assets.

- [ ] **Stage 03 — Authentication & Role Permissions Engine**
  - [ ] Set up Supabase Auth integration with server-side session cookies.
  - [ ] Create user profile management with role claims (`CITIZEN`, `ADMIN`, `FIELD_OFFICER`).
  - [ ] Implement server-side route protection and RBAC middleware.

- [ ] **Stage 04 — Asset Registry Module**
  - [ ] Implement Asset listing and detail views with search/filter.
  - [ ] Build Admin Asset creation/editing forms with geographic coordinate capture.
  - [ ] Implement Asset lifecycle maintenance history ledger view.

- [ ] **Stage 05 — Citizen Report Submission & Photo Storage**
  - [ ] Build multi-step citizen reporting form (description, category guess, location picker, photo uploader).
  - [ ] Implement client-side image compression and preview.
  - [ ] Set up Supabase Storage upload handler with private bucket policies.
  - [ ] Implement storage upload failure compensation (clean up uploaded photos if DB transaction fails).
  - [ ] Implement atomic report + evidence + activity log + `ai_jobs` outbox record persistence (`PENDING_DISPATCH`).
  - [ ] Generate unique, human-readable Reference Tracking IDs (`REP-YYYY-XXXX`).

- [ ] **Stage 06 — Public Report Tracking Portal**
  - [ ] Build public status lookup page by Reference ID.
  - [ ] Display visual timeline progression (`Submitted` $\rightarrow$ `Triaged` $\rightarrow$ `In Progress` $\rightarrow$ `Resolved`).
  - [ ] Implement citizen report history dashboard for authenticated citizens.

- [ ] **Stage 07 — Background Job Infrastructure (`pg-boss` & Outbox Sweeper)**
  - [ ] Initialize `pg-boss` on Supabase PostgreSQL session-compatible connection (`PGBOSS_DATABASE_URL`, Shared Session Pooler port 5432, dedicated schema).
  - [ ] Implement durable job publisher (`ANALYZE_REPORT_JOB`) using stable logical idempotency key (`ai-report-${reportId}`).
  - [ ] Implement Outbox Recovery Sweeper to recover and re-dispatch any orphaned or delayed report jobs.
  - [ ] Implement worker supervisor with heartbeat, lease management, and bounded retry mechanics.

- [ ] **Stage 08 — Multimodal AI Pipeline (Abstract Provider & Schema Validation)**
  - [ ] Verify and select active multimodal model endpoint with Google Gemini API.
  - [ ] Build abstract AI provider adapter.
  - [ ] Implement defensive system prompt builder with untrusted user input encapsulation.
  - [ ] Configure native structured JSON Schema output mode.
  - [ ] Implement runtime validation using Zod `AiAnalysisOutputSchema`.
  - [ ] Implement worker-level deduplication check against `ai_analyses` before invoking provider.
  - [ ] Persist results to `ai_analyses` and update application `ai_jobs` status.

- [ ] **Stage 09 — Admin Triage Cockpit & AI Review Interface**
  - [ ] Build split-screen Admin triage view: Citizen description & photos side-by-side with AI analysis.
  - [ ] Implement granular Admin review controls: Accept, Edit, or Reject AI suggestions.
  - [ ] Record admin review disposition in `ai_analysis_reviews`.

- [ ] **Stage 10 — Issue Management & Work Order Dispatch**
  - [ ] Build manual duplicate report linking tool.
  - [ ] Implement Issue creation from reports with confirmed category, severity, and Asset ID.
  - [ ] Build Work Order creation and officer dispatch interface.

- [ ] **Stage 11 — Field Officer Execution & Evidence Intake**
  - [ ] Build mobile-friendly Field Officer task backlog.
  - [ ] Implement task status transitions (`Acknowledged`, `In Route`, `Work Started`).
  - [ ] Build completion proof submission form (after-repair photos and notes).

- [ ] **Stage 12 — Admin Completion Verification & Case Closure**
  - [ ] Build before-and-after photographic evidence comparison view.
  - [ ] Implement one-click **Verify & Resolve** or **Return for Rework** actions.
  - [ ] Record verification outcomes in asset history and append-only activity log.

- [ ] **Stage 13 — Geospatial Map Visualization**
  - [ ] Integrate Leaflet.js with OpenStreetMap raster tiles.
  - [ ] Plot asset locations and active report pins with color-coded severity.
  - [ ] Add spatial proximity clustering.

- [ ] **Stage 14 — Security Hardening & End-to-End Testing**
  - [ ] Audit server endpoints for authorization checks and input sanitization.
  - [ ] Verify safe failure modes: report intake operates smoothly when AI is offline.
  - [ ] Verify storage compensation and outbox sweeper recovery behaviors.
  - [ ] Execute automated test suite for role permissions and schema validations.

- [ ] **Stage 15 — Demo Data Seeding & Hackathon Polish**
  - [ ] Seed realistic demo scenarios (pothole repair, streetlamp outage, drainage blockage).
  - [ ] Prepare presentation walk-through scripts and demo backup screenshots.

---

## 2. Stage Verification History

| Date | Stage | Verification Commands | Outcome / Summary |
| :--- | :--- | :--- | :--- |
| **2026-11-26** | **Stage 01: Project Foundation & Application Shell** | `npm run type-check`<br>`npm run lint`<br>`npm run format:check`<br>`npm run test`<br>`npm run build` | **PASS (All 5 commands clean).**<br>- TypeScript v5.6 strict check: 0 errors.<br>- Next.js 15 ESLint: 0 warnings/errors.<br>- Prettier: formatted and compliant.<br>- Vitest: 4/4 passing unit tests for app shell & navigation.<br>- Next.js build: successfully compiled static pages. Zero database or queue code scaffolded. |
| **2026-11-28** | **Stage 02 — Part A: Infrastructure Compatibility Verification** | Official docs & spec audit, env variable presence probe | **PASS on Architecture & Compatibility / BLOCKED on Live Credentials.**<br>- Prisma DIRECT_URL (port 5432) & DATABASE_URL (port 6543 + `?pgbouncer=true`) documented compatibility verified.<br>- pg-boss session connection requirement (port 5432, advisory locks) & `singletonKey` deduplication verified.<br>- Live connection probe blocked due to missing Supabase project credentials in `.env`. Zero DB models or migrations scaffolded. |
| **2026-12-02** | **Stage 02 — Part A: Session Pooler Architecture Alignment & Pool Size Verification** | Official docs check (`pg-boss@10.1.4` `DatabaseOptions.max`, Prisma 5.22.x `schema.prisma`, Render/Supabase network docs), `.env.example` URI template validation, Supabase Dashboard pool inspection | **DOCS & POOL SIZE VERIFIED / RUNTIME & CONNECTIVITY PENDING.**<br>- Architecture & documentation compatibility review: **COMPLETED**.<br>- Actual Supabase `pool_size` verification: **COMPLETED** (`Nano` compute, shared `pool_size = 15`, `200` max client connections separate from backend pool; provisional `connection_limit=5` and `max=3` for 1 web + 1 worker instance with migration/admin headroom, recalculate on scale).<br>- Actual Supabase connectivity: **PENDING**.<br>- Advisory-lock runtime test: **PENDING**.<br>- Package installation & runtime compatibility tests: **PENDING**. |

